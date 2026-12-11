/**
 * 한국 시장 글 크론을 로컬 개발 DB에서 한 tick 돌리고 저장된 글을 찍는다(`localRun.ts`의 한국 판).
 *
 * 쓰는 법 (워크트리, `.env.local`을 읽되 DB·Redis는 **로컬로 덮어쓴다**):
 *
 *   yarn db:dev:up && yarn db:dev:migrate          # 로컬 Postgres 5435
 *   docker compose -p siglens-mw -f docker-compose.e2e.yml up -d redis srh
 *   MARKET_REPORT_FAKE_NOW=2026-12-11T06:55:00Z \
 *   DATABASE_URL=postgres://siglens:siglens@localhost:5435/siglens_dev \
 *   UPSTASH_REDIS_REST_URL=http://localhost:8079 UPSTASH_REDIS_REST_TOKEN=e2e-token \
 *   NODE_OPTIONS=--conditions=react-server \
 *   yarn tsx --env-file=<키가 든 파일> scripts/market-report/localRunKr.ts
 *
 * `MARKET_REPORT_FAKE_NOW`가 "지금"이다(운영 NODE_ENV에선 무시). 한국 장 마감 글은 마감 20분 뒤(예: 15:50 KST = 06:50Z)부터, 장 시작 전
 * 글은 08:00 KST(= 전날 23:00Z)부터 쓴다. 이 하네스는 `MARKET_REPORT_KR_ENABLED`를 이 프로세스에서만 켠다(운영 값은 건드리지 않는다).
 *
 * 하는 일: DB(localhost:5435/siglens_dev)나 Redis가 로컬이 아니면 거부 → `createKrMarketReportDeps()`로 의존성을 엮고, Next 요청 문맥이 필요한
 * 세 곳(제목 번역, 정적 캐시 무효화, 운영자 메일)만 하네스용으로 바꾼다 → `runKrMarketReport` 한 번 → 저장된 행을 JSON으로 출력. 실패해도
 * `failed` 행은 DB에 남고 종료 코드는 1이다. 같은 세션을 다시 돌리려면 그 행을 지운다.
 */
import './stubNextCache';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createKrMarketReportDeps } from '@/app/api/cron/market-report-kr/createDeps';
import { krTickAt } from '@/app/api/cron/market-report-kr/krSessionGate';
import { runKrMarketReport } from '@/app/api/cron/market-report-kr/runKrMarketReport';
import { resolveReportNow } from '@/app/api/cron/market-report/reportNow';
import {
    buildKrCloseTitle,
    buildKrPreopenTitle,
    type ArticleTitleKey,
} from '@/entities/market-article/lib/buildArticleTitle';
import { MS_PER_MINUTE } from '@/shared/config/time';
import { endDatabaseClient } from '@/shared/db/client';
import { historicalCloseOverrides } from './krHistorical';
import {
    assertLocalDatabaseUrl,
    assertLocalRedisUrl,
    interpolate,
} from './localGuard';

const DEADLINE_MS = 12 * MS_PER_MINUTE;

function loadTitleMessages(): Record<ArticleTitleKey, string> {
    const raw: unknown = JSON.parse(
        readFileSync(path.join(process.cwd(), 'messages/ko.json'), 'utf8')
    );
    const entities = (raw as { entities: Record<string, unknown> }).entities;
    const group = entities['market-article'] as {
        title: Record<ArticleTitleKey, string>;
    };
    return group.title;
}

async function main(): Promise<void> {
    assertLocalDatabaseUrl(process.env.DATABASE_URL);
    assertLocalRedisUrl(process.env.UPSTASH_REDIS_REST_URL);
    // 한국 글 스위치는 기본 꺼짐이다. 하네스가 이 프로세스에서만 켠다(운영 값은 건드리지 않는다).
    process.env.MARKET_REPORT_KR_ENABLED = 'true';
    const messages = loadTitleMessages();
    // 지난 세션 재현: `KR_HISTORICAL_NEWS_JSON`(운영 DB를 읽기 전용으로 덤프한 뉴스 파일)과 `KR_HISTORICAL_SESSION`(KST 날짜)을 주면
    // 마감 수집이 그 날짜의 일봉 종가·선물 종가·뉴스 파일을 쓴다. 투자자별 순매수는 기본 경로가 날짜를 지정해 가져온다.
    const historicalNews = process.env.KR_HISTORICAL_NEWS_JSON;
    const historicalSession = process.env.KR_HISTORICAL_SESSION;
    const deps = createKrMarketReportDeps(
        historicalNews !== undefined && historicalSession !== undefined
            ? historicalCloseOverrides(historicalSession, historicalNews)
            : {}
    );
    const translate = (
        key: ArticleTitleKey,
        values?: Record<string, string | number>
    ): string => interpolate(messages[key], values);
    const harnessDeps: typeof deps = {
        ...deps,
        buildCloseTitle: async snapshot =>
            buildKrCloseTitle(snapshot, translate),
        buildPreopenTitle: async snapshot =>
            buildKrPreopenTitle(snapshot, translate),
        revalidate: (): void => undefined,
        enqueueIndexNow: (): Promise<number> => Promise.resolve(0),
        notify: message => {
            console.log('[local-run-kr] notify (not sent):', message.subject);
            return Promise.resolve(false);
        },
    };

    const now = resolveReportNow(new Date());
    const tick = krTickAt(now);
    console.log('[local-run-kr] tick:', JSON.stringify(tick));
    const startedAt = Date.now();
    let failed = false;
    try {
        const result = await runKrMarketReport(harnessDeps, {
            now,
            isDeadlineReached: () => Date.now() - startedAt >= DEADLINE_MS,
            deadlineSignal: AbortSignal.timeout(DEADLINE_MS),
        });
        console.log('[local-run-kr] result:', JSON.stringify(result));
    } catch (error) {
        failed = true;
        console.error('[local-run-kr] run failed:', error);
    }

    if (tick.kind !== 'none') {
        const stored =
            tick.kind === 'preopen'
                ? await deps.repository.findKrPreopenBySlug(tick.sessionDate)
                : await deps.repository.findKrCloseBySlug(tick.sessionDate);
        console.log(JSON.stringify(stored, null, 2));
    }
    await endDatabaseClient();
    if (failed) process.exitCode = 1;
}

void main();
