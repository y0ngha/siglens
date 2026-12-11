/**
 * 시장 글 크론을 로컬 개발 DB에서 한 tick 돌리고 저장된 글을 찍는다(plan §6 로컬 검증용).
 *
 * 쓰는 법 (워크트리, `.env.local` 없이 필요한 키만 환경에 내보낸다):
 *
 *   yarn db:dev:up && yarn db:dev:migrate          # 로컬 Postgres 5435
 *   docker compose -p siglens-mw -f docker-compose.e2e.yml up -d redis srh
 *   export DATABASE_URL=postgres://...@localhost:5435/...   # localhost·127.0.0.1만 허용
 *   export DEEPSEEK_API_KEY=... FMP_API_KEY=...             # 값을 화면에 찍지 말 것
 *   export UPSTASH_REDIS_REST_URL=http://localhost:8079 UPSTASH_REDIS_REST_TOKEN=e2e-token
 *   export MARKET_REPORT_FAKE_NOW=2026-12-09T21:30:00Z      # 이 시각을 "지금"으로 본다(운영 NODE_ENV에선 무시)
 *   # 서술 없이 표만 보려면: export MARKET_REPORT_NARRATIVE_ENABLED=false
 *   NODE_OPTIONS=--conditions=react-server yarn tsx scripts/market-report/localRun.ts [--kind preopen]
 *
 * `--kind preopen`은 장 시작 전 글을 만든다(기본은 마감 글). 이 하네스 안에서만 `MARKET_PREOPEN_ENABLED`를 켜고,
 * 시계는 개장 90분 전 창 안이어야 한다(예: `MARKET_REPORT_FAKE_NOW=2026-12-10T13:00:00Z`, EST 8:00 ET).
 *
 * 하는 일: DB(localhost:5435/siglens_dev)나 Redis(비었거나 localhost)가 로컬이 아니면 거부 → `createMarketReportDeps()`로 의존성을 엮고, Next 요청 문맥이 필요한 세 곳(제목
 * 번역, 정적 캐시 무효화, 운영자 메일)만 하네스용으로 바꾼다 → `runMarketReport` 한 번 → 저장된 행을 JSON으로 출력.
 * `./stubNextCache`를 **가장 먼저** import한다(한국 판과 같다): 실적 장전·장후 구분 조회가 Next `unstable_cache`(incrementalCache)를 쓰는데
 * Next 밖에서는 없어 실패하므로, 캐시 없이 바로 조회하는 스텁을 다른 모듈보다 먼저 올린다.
 * 실패해도 `failed` 행은 DB에 남고 종료 코드는 1이다. 같은 세션을 다시 돌리려면 그 행을 지운다.
 */
import './stubNextCache';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createMarketReportDeps } from '@/app/api/cron/market-report/createDeps';
import { resolveReportNow } from '@/app/api/cron/market-report/reportNow';
import { runMarketReport } from '@/app/api/cron/market-report/runMarketReport';
import { sessionClockAt } from '@/app/api/cron/market-report/sessionGate';
import {
    buildArticleTitle,
    buildPreopenTitle,
    type ArticleTitleKey,
} from '@/entities/market-article/lib/buildArticleTitle';
import { US_PREOPEN_KO_SCOPE } from '@/entities/market-article/model';
import { MS_PER_MINUTE } from '@/shared/config/time';
import { endDatabaseClient } from '@/shared/db/client';
import {
    assertLocalDatabaseUrl,
    assertLocalRedisUrl,
    interpolate,
    parseReportKind,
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
    const kind = parseReportKind(process.argv.slice(2));
    // 장 시작 전 글 스위치는 기본 꺼짐이다. 하네스가 이 프로세스에서만 켠다(운영 값은 건드리지 않는다).
    if (kind === 'preopen') process.env.MARKET_PREOPEN_ENABLED = 'true';
    const messages = loadTitleMessages();
    const deps = createMarketReportDeps();
    const translate = (
        key: ArticleTitleKey,
        values?: Record<string, string | number>
    ): string => interpolate(messages[key], values);
    const harnessDeps: typeof deps = {
        ...deps,
        preopen:
            deps.preopen === undefined
                ? undefined
                : {
                      ...deps.preopen,
                      buildTitle: async snapshot =>
                          buildPreopenTitle(snapshot, translate),
                      revalidate: (): void => undefined,
                  },
        buildTitle: async (
            snapshot: Parameters<typeof deps.buildTitle>[0]
        ): Promise<string> => buildArticleTitle(snapshot, translate),
        revalidate: (): void => undefined,
        enqueueIndexNow: (): Promise<number> => Promise.resolve(0),
        notify: message => {
            console.log('[local-run] notify (not sent):', message.subject);
            return Promise.resolve(false);
        },
    };

    const now = resolveReportNow(new Date());
    const { sessionDate } = sessionClockAt(now.getTime());
    const startedAt = Date.now();
    let failed = false;
    try {
        const result = await runMarketReport(harnessDeps, {
            now,
            isDeadlineReached: () => Date.now() - startedAt >= DEADLINE_MS,
            deadlineSignal: AbortSignal.timeout(DEADLINE_MS),
        });
        console.log('[local-run] result:', JSON.stringify(result));
    } catch (error) {
        failed = true;
        console.error('[local-run] run failed:', error);
    }

    const stored =
        kind === 'preopen'
            ? await deps.preopen?.repository.findPreopenBySlug({
                  market: US_PREOPEN_KO_SCOPE.market,
                  slug: sessionDate,
                  locale: US_PREOPEN_KO_SCOPE.locale,
              })
            : await deps.repository.findBySlug({
                  kind: 'close',
                  market: 'us',
                  slug: sessionDate,
                  locale: 'ko',
              });
    console.log(JSON.stringify(stored, null, 2));
    await endDatabaseClient();
    if (failed) process.exitCode = 1;
}

void main();
