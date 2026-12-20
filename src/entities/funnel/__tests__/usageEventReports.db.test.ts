import { drizzle } from 'drizzle-orm/postgres-js';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { DrizzleSymbolViewRepository } from '@/entities/symbol-view/api';
import { MS_PER_DAY } from '@/shared/config/time';
import * as schema from '@/shared/db/schema';
import { kstDateKey, kstDateKeyDaysBefore } from '@/shared/lib/etTimeUtils';
import { describeTarget } from '../../../../db/scripts/lib/dbTarget';
import type { FunnelEventRecord } from '../api';
import { DrizzleFunnelEventRepository } from '../api';

vi.mock('server-only', () => ({}));

/**
 * 방침 v19 이용 행태 리포트(7절 분석 결과 노출, 8절 화면 이동 클릭)의 집계를 진짜 Postgres에서 본다(TESTING.md#TE-55).
 * `visitor_days`와의 기기 조인, `symbol_views_daily`의 KST 날짜 구간, `count(distinct visitor_hash)`는 렌더된 SQL로는
 * 보이지 않는다. `TEST_DATABASE_URL`이 없으면 건너뛴다. 실행 방법·안전장치는 `shareEventCounts.db.test.ts`와 같다.
 *
 * `funnel_events`·`symbol_views_daily`는 실제 마이그레이션을 적용하고 실제 쓰기 경로(`record`·`recordView`)로 채운다.
 * `users`와 `visitor_days`는 이 쿼리가 읽는 열만 둔 최소 테이블이다 — 방문 행은 쿼리의 결과가 아니라 입력이다.
 */
const URL = process.env.TEST_DATABASE_URL;
const SCHEMA = `usage_event_reports_test_${process.pid}`;

function migration(file: string): string[] {
    return readFileSync(path.join(process.cwd(), 'drizzle', file), 'utf8')
        .split('--> statement-breakpoint')
        .map(statement => statement.replace('"public"."users"', '"users"'))
        .filter(statement => !statement.includes('"visitor_days"'));
}

const DDL: string[] = [
    'CREATE TABLE "users" ("id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL)',
    'CREATE TABLE "visitor_days" ("visitor_hash" text NOT NULL, "date" date NOT NULL, "user_agent" text, PRIMARY KEY ("date", "visitor_hash"))',
    ...migration('0042_funnel_events.sql'),
    ...migration('0037_symbol_views_daily.sql'),
];

/** `shareEventCounts.db.test.ts`와 같은 이유로 기간은 실제 지금을 감싼다(`record`가 DB의 `now()`를 쓴다). */
const NOW = Date.now();
const FROM = new Date(NOW - MS_PER_DAY);
const TO_EXCLUSIVE = new Date(NOW + MS_PER_DAY);
const BEFORE_FROM = new Date(NOW - 2 * MS_PER_DAY);
const AFTER_TO = new Date(NOW + 2 * MS_PER_DAY);
/** 조회수 구간은 KST 날짜 `[FROM의 날짜, TO_EXCLUSIVE의 날짜)`다. */
const TODAY = kstDateKey(new Date(NOW));
const DAY_BEFORE_FROM = kstDateKeyDaysBefore(kstDateKey(FROM), 1);
const TO_DAY = kstDateKey(TO_EXCLUSIVE);

const IPHONE_UA =
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const MAC_UA =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';

describe.skipIf(!URL)('이용 행태 리포트 집계가 진짜 Postgres에서 맞다', () => {
    let admin: postgres.Sql;
    let client: postgres.Sql;
    let repo: DrizzleFunnelEventRepository;
    let views: DrizzleSymbolViewRepository;

    const record = (
        visitorHash: string,
        event: FunnelEventRecord['event'],
        context: FunnelEventRecord['context']
    ) => repo.record({ visitorHash, userId: null, event, context });

    beforeAll(async () => {
        const target = describeTarget(URL as string);
        if (!target.isLocal || target.viaTunnel) {
            throw new Error(
                `refusing to run against a non-local database: ${target.host}`
            );
        }
        admin = postgres(URL as string, { max: 1 });
        await admin.unsafe(`CREATE SCHEMA "${SCHEMA}"`);
        client = postgres(URL as string, {
            max: 2,
            connection: { search_path: SCHEMA },
        });
        for (const statement of DDL) await client.unsafe(statement);
        const db = drizzle(client, { schema });
        repo = new DrizzleFunnelEventRepository(db);
        views = new DrizzleSymbolViewRepository(db);
    });

    afterAll(async () => {
        await admin?.unsafe(`DROP SCHEMA IF EXISTS "${SCHEMA}" CASCADE`);
        await client?.end();
        await admin?.end();
    });

    it('analysis_seen 건수·방문자, 같은 KST 날짜 구간의 조회수 합계, 기기별 방문자를 센다', async () => {
        // m: 휴대폰(두 종목을 봤다), d: 데스크톱, u: 그날 방문 행이 없다.
        await record('m', 'analysis_seen', {});
        await record('m', 'analysis_seen', {});
        await record('d', 'analysis_seen', {});
        await record('u', 'analysis_seen', {});
        // 다른 이벤트는 세지 않는다.
        await record('d', 'meter_shown', { state: 'revealed' });
        await client`
            INSERT INTO visitor_days (visitor_hash, "date", user_agent)
            VALUES
                ('m', (now() at time zone 'Asia/Seoul')::date, ${IPHONE_UA}),
                ('d', (now() at time zone 'Asia/Seoul')::date, ${MAC_UA})`;
        // 기간 밖
        await client`
            INSERT INTO funnel_events (visitor_hash, event, context, occurred_at)
            VALUES
                ('z', 'analysis_seen', '{}'::jsonb, ${BEFORE_FROM.toISOString()}),
                ('y', 'analysis_seen', '{}'::jsonb, ${AFTER_TO.toISOString()})`;
        await views.recordView(TODAY, 'AAPL');
        await views.recordView(TODAY, 'AAPL');
        await views.recordView(TODAY, 'AAPL');
        await views.recordView(TODAY, 'MSFT');
        // 구간 바로 밖의 날짜. 앞뒤 건수를 다르게 둬 경계가 한쪽으로 밀리면 합계가 달라진다.
        await views.recordView(DAY_BEFORE_FROM, 'AAPL');
        await views.recordView(DAY_BEFORE_FROM, 'AAPL');
        for (let i = 0; i < 5; i += 1) await views.recordView(TO_DAY, 'AAPL');

        await expect(
            repo.analysisSeenSummary(FROM, TO_EXCLUSIVE)
        ).resolves.toEqual({
            seen: 4,
            visitors: 3,
            symbolViews: 4,
            mobileVisitors: 1,
            desktopVisitors: 1,
            unknownVisitors: 1,
        });
    });

    it('path_clicked를 path별 건수와 고유 방문자로 세고 다른 이벤트와 기간 밖은 뺀다', async () => {
        await record('a', 'path_clicked', { path: 'tab_chart' });
        await record('a', 'path_clicked', { path: 'tab_chart' });
        await record('b', 'path_clicked', { path: 'tab_chart' });
        await record('a', 'path_clicked', { path: 'guide_symbol' });
        await record('c', 'gate_clicked', { gate: 'timeframe' });
        await client`
            INSERT INTO funnel_events (visitor_hash, event, context, occurred_at)
            VALUES
                ('z', 'path_clicked', '{"path":"tab_chart"}'::jsonb, ${BEFORE_FROM.toISOString()}),
                ('y', 'path_clicked', '{"path":"symbol_ai"}'::jsonb, ${AFTER_TO.toISOString()})`;

        const rows = await repo.pathClickCounts(FROM, TO_EXCLUSIVE);

        expect(
            [...rows].sort((x, y) => (x.path ?? '').localeCompare(y.path ?? ''))
        ).toEqual([
            { path: 'guide_symbol', count: 1, visitors: 1 },
            { path: 'tab_chart', count: 3, visitors: 2 },
        ]);
    });
});
