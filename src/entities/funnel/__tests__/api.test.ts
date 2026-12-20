import { PgDialect } from 'drizzle-orm/pg-core';
import { describe, expect, it, vi } from 'vitest';
import { DrizzleFunnelEventRepository } from '@/entities/funnel/api';
import type { SiglensDatabase } from '@/shared/db/types';

/** 정확히 한 번 불렸음을 단언한 뒤 그 호출의 인자를 꺼낸다. */
function onlyCall<T extends unknown[]>(mock: { mock: { calls: T[] } }): T {
    const [call] = mock.mock.calls;
    expect(mock.mock.calls).toHaveLength(1);
    if (call === undefined) throw new Error('mock was not called');
    return call;
}

function makeInsertDb() {
    const values = vi.fn().mockResolvedValue(undefined);
    const insert = vi.fn(() => ({ values }));
    return { db: { insert } as unknown as SiglensDatabase, values };
}

function makeDeleteDb() {
    const where = vi.fn().mockResolvedValue(undefined);
    const del = vi.fn(() => ({ where }));
    return { db: { delete: del } as unknown as SiglensDatabase, where };
}

describe('DrizzleFunnelEventRepository', () => {
    it('record는 받은 행을 그대로 삽입한다', async () => {
        const { db, values } = makeInsertDb();
        const event = {
            visitorHash: 'hash-1',
            userId: 'user-1',
            event: 'gate_clicked' as const,
            context: { gate: 'timeframe' as const },
        };
        await new DrizzleFunnelEventRepository(db).record(event);
        expect(values).toHaveBeenCalledWith(event);
    });

    it('pruneOlderThan은 기준일 KST 자정 이전 행을 지운다', async () => {
        const { db, where } = makeDeleteDb();
        await new DrizzleFunnelEventRepository(db).pruneOlderThan('2025-07-29');
        const [condition] = onlyCall(where);
        const query = new PgDialect().sqlToQuery(condition as never);
        expect(query.sql).toBe('"funnel_events"."occurred_at" < $1');
        // drizzle이 timestamp 파라미터를 ISO 문자열로 직렬화한다.
        expect(query.params).toEqual(['2025-07-28T15:00:00.000Z']);
    });
});

/**
 * `countByKeyAndEvent`·`signupBreakdown`은 select().from().where().groupBy()에서 끝난다 —
 * groupBy가 곧 thenable이어야 한다.
 */
function makeSelectDb(rows: unknown[]) {
    const groupBy = vi.fn().mockResolvedValue(rows);
    const where = vi.fn((_condition: unknown) => ({ groupBy }));
    const from = vi.fn(() => ({ where }));
    const select = vi.fn((_selection: unknown) => ({ from }));
    return {
        db: { select } as unknown as SiglensDatabase,
        select,
        where,
        groupBy,
    };
}

function makeExecuteDb(rows: unknown[]) {
    const execute = vi.fn().mockResolvedValue(rows);
    return { db: { execute } as unknown as SiglensDatabase, execute };
}

const FROM = new Date('2026-09-30T15:00:00.000Z');
const TO_EXCLUSIVE = new Date('2026-10-31T15:00:00.000Z');

describe('DrizzleFunnelEventRepository 리포트 쿼리', () => {
    it('countByKeyAndEvent는 키를 gate·kind·lastGate 순으로 접어 (key, event)별로 센다', async () => {
        const rows = [
            { key: 'timeframe', event: 'gate_clicked', count: 12 },
            { key: 'anon_auto', event: 'nudge_shown', count: 40 },
        ];
        const { db, select, where, groupBy } = makeSelectDb(rows);
        await expect(
            new DrizzleFunnelEventRepository(db).countByKeyAndEvent(
                FROM,
                TO_EXCLUSIVE
            )
        ).resolves.toEqual(rows);
        const [selection] = onlyCall(select) as [{ key: unknown }];
        const rendered = new PgDialect().sqlToQuery(selection.key as never);
        expect(rendered.sql).toBe(
            `coalesce("funnel_events"."context" ->> 'gate', "funnel_events"."context" ->> 'kind', "funnel_events"."context" ->> 'lastGate')`
        );
        expect(groupBy).toHaveBeenCalledTimes(1);
        const [condition] = onlyCall(where);
        const query = new PgDialect().sqlToQuery(condition as never);
        expect(query.sql).toBe(
            '("funnel_events"."occurred_at" >= $1 and "funnel_events"."occurred_at" < $2)'
        );
        expect(query.params).toEqual([
            FROM.toISOString(),
            TO_EXCLUSIVE.toISOString(),
        ]);
    });

    it('signupBreakdown은 signup_completed만 method×lastGate로 센다', async () => {
        const rows = [{ method: 'email', lastGate: 'timeframe', count: 3 }];
        const { db, select, where } = makeSelectDb(rows);
        const repo = new DrizzleFunnelEventRepository(db);
        await expect(repo.signupBreakdown(FROM, TO_EXCLUSIVE)).resolves.toEqual(
            rows
        );
        const [selection] = onlyCall(select) as [{ method: unknown }];
        expect(new PgDialect().sqlToQuery(selection.method as never).sql).toBe(
            `"funnel_events"."context" ->> 'method'`
        );
        const [condition] = onlyCall(where);
        const query = new PgDialect().sqlToQuery(condition as never);
        expect(query.sql).toBe(
            '("funnel_events"."event" = $1 and "funnel_events"."occurred_at" >= $2 and "funnel_events"."occurred_at" < $3)'
        );
        expect(query.params).toEqual([
            'signup_completed',
            FROM.toISOString(),
            TO_EXCLUSIVE.toISOString(),
        ]);
    });

    it('signupCohortRetention은 가입일+7~+13, +30~+36일 창의 방문으로 재방문을 판정한다', async () => {
        const rows = [{ week: '2026-09-28', signups: 10, d7: 4, d30: 2 }];
        const { db, execute } = makeExecuteDb(rows);
        await expect(
            new DrizzleFunnelEventRepository(db).signupCohortRetention(
                FROM,
                TO_EXCLUSIVE
            )
        ).resolves.toEqual(rows);
        const [query] = onlyCall(execute);
        const rendered = new PgDialect().sqlToQuery(query as never);
        const sqlText = rendered.sql.replace(/\s+/g, ' ');
        expect(sqlText).toBe(
            ' with cohort as ( select u.id, (u.created_at at time zone \'Asia/Seoul\')::date as signup_date from "users" u where u.created_at >= $1::timestamptz and u.created_at < $2::timestamptz ) select to_char(date_trunc(\'week\', c.signup_date), \'YYYY-MM-DD\') as week, count(*)::int as signups, count(*) filter (where exists ( select 1 from "visitor_days" v where v.user_id = c.id and v."date" between c.signup_date + $3::int and c.signup_date + $4::int ))::int as d7, count(*) filter (where exists ( select 1 from "visitor_days" v where v.user_id = c.id and v."date" between c.signup_date + $5::int and c.signup_date + $6::int ))::int as d30 from cohort c group by 1 order by 1 '
        );
        expect(rendered.params).toEqual([
            FROM.toISOString(),
            TO_EXCLUSIVE.toISOString(),
            7,
            13,
            30,
            36,
        ]);
        // postgres-js는 raw sql 템플릿의 Date 파라미터를 Bind에서 거부한다.
        expect(rendered.params.some(param => param instanceof Date)).toBe(
            false
        );
    });

    it('meterCohort는 meter_shown 상태별 방문자와 노출 뒤 7일 안의 가입 방문자를 센다', async () => {
        const rows = [
            { state: 'exhausted', visitors: 20, signups: 3 },
            { state: 'revealed', visitors: 30, signups: 5 },
        ];
        const { db, execute } = makeExecuteDb(rows);
        await expect(
            new DrizzleFunnelEventRepository(db).meterCohort(FROM, TO_EXCLUSIVE)
        ).resolves.toEqual(rows);
        const [query] = onlyCall(execute);
        const rendered = new PgDialect().sqlToQuery(query as never);
        const sqlText = rendered.sql.replace(/\s+/g, ' ');
        expect(sqlText).toBe(
            " select s.context ->> 'state' as state, count(distinct s.visitor_hash)::int as visitors, count(distinct s.visitor_hash) filter (where exists ( select 1 from \"funnel_events\" c where c.event = 'signup_completed' and c.visitor_hash = s.visitor_hash and c.occurred_at >= s.occurred_at and c.occurred_at < s.occurred_at + make_interval(days => $1::int) ))::int as signups from \"funnel_events\" s where s.event = 'meter_shown' and s.occurred_at >= $2::timestamptz and s.occurred_at < $3::timestamptz group by 1 order by 1 "
        );
        expect(rendered.params).toEqual([
            7,
            FROM.toISOString(),
            TO_EXCLUSIVE.toISOString(),
        ]);
        expect(rendered.params.some(param => param instanceof Date)).toBe(
            false
        );
    });

    it('shareEventCounts는 공유 이벤트 두 종류만 이벤트×shareKind별 건수와 고유 방문자로 센다', async () => {
        const rows = [
            {
                event: 'share_created',
                shareKind: 'overall',
                count: 4,
                visitors: 3,
            },
        ];
        const { db, select, where, groupBy } = makeSelectDb(rows);
        await expect(
            new DrizzleFunnelEventRepository(db).shareEventCounts(
                FROM,
                TO_EXCLUSIVE
            )
        ).resolves.toEqual(rows);
        const [selection] = onlyCall(select) as [
            { shareKind: unknown; visitors: unknown },
        ];
        const dialect = new PgDialect();
        expect(dialect.sqlToQuery(selection.shareKind as never).sql).toBe(
            `"funnel_events"."context" ->> 'shareKind'`
        );
        expect(dialect.sqlToQuery(selection.visitors as never).sql).toBe(
            'count(distinct "funnel_events"."visitor_hash")'
        );
        expect(groupBy).toHaveBeenCalledTimes(1);
        const [condition] = onlyCall(where);
        const query = dialect.sqlToQuery(condition as never);
        expect(query.sql).toBe(
            '("funnel_events"."event" in ($1, $2) and "funnel_events"."occurred_at" >= $3 and "funnel_events"."occurred_at" < $4)'
        );
        expect(query.params).toEqual([
            'share_created',
            'share_opened',
            FROM.toISOString(),
            TO_EXCLUSIVE.toISOString(),
        ]);
    });
});

describe('DrizzleFunnelEventRepository 이용 행태 리포트(방침 v19)', () => {
    it('analysisSeenSummary는 analysis_seen 건수·방문자, 같은 KST 날짜 구간의 조회수 합계, 기기별 방문자를 한 줄로 낸다', async () => {
        const summary = {
            seen: 12,
            visitors: 9,
            symbolViews: 40,
            mobileVisitors: 5,
            desktopVisitors: 3,
            unknownVisitors: 1,
        };
        const { db, execute } = makeExecuteDb([summary]);
        await expect(
            new DrizzleFunnelEventRepository(db).analysisSeenSummary(
                FROM,
                TO_EXCLUSIVE
            )
        ).resolves.toEqual(summary);
        const [query] = onlyCall(execute);
        const rendered = new PgDialect().sqlToQuery(query as never);
        const sqlText = rendered.sql.replace(/\s+/g, ' ');
        expect(sqlText).toBe(
            ` with seen as ( select s.visitor_hash, (s.occurred_at at time zone 'Asia/Seoul')::date as day from "funnel_events" s where s.event = 'analysis_seen' and s.occurred_at >= $1::timestamptz and s.occurred_at < $2::timestamptz ), classified as ( select seen.visitor_hash, case when v.user_agent is null then 'unknown' when v.user_agent ~* 'mobi' then 'mobile' else 'desktop' end as device from seen left join "visitor_days" v on v.visitor_hash = seen.visitor_hash and v."date" = seen.day ) select (select count(*)::int from seen) as "seen", (select count(distinct visitor_hash)::int from seen) as "visitors", (select coalesce(sum(sv.views), 0)::int from "symbol_views_daily" sv where sv."date" >= ($3::timestamptz at time zone 'Asia/Seoul')::date and sv."date" < ($4::timestamptz at time zone 'Asia/Seoul')::date) as "symbolViews", (select count(distinct visitor_hash)::int from classified where device = 'mobile') as "mobileVisitors", (select count(distinct visitor_hash)::int from classified where device = 'desktop') as "desktopVisitors", (select count(distinct visitor_hash)::int from classified where device = 'unknown') as "unknownVisitors" `
        );
        expect(rendered.params).toEqual([
            FROM.toISOString(),
            TO_EXCLUSIVE.toISOString(),
            FROM.toISOString(),
            TO_EXCLUSIVE.toISOString(),
        ]);
        expect(rendered.params.some(param => param instanceof Date)).toBe(
            false
        );
    });

    it('analysisSeenSummary는 줄이 오지 않으면 0으로 꾸미지 않고 던진다', async () => {
        const { db } = makeExecuteDb([]);
        await expect(
            new DrizzleFunnelEventRepository(db).analysisSeenSummary(
                FROM,
                TO_EXCLUSIVE
            )
        ).rejects.toThrow('analysisSeenSummary returned no row');
    });

    it('pathClickCounts는 path_clicked만 path별 건수와 고유 방문자로 센다', async () => {
        const rows = [{ path: 'tab_chart', count: 7, visitors: 5 }];
        const { db, select, where, groupBy } = makeSelectDb(rows);
        await expect(
            new DrizzleFunnelEventRepository(db).pathClickCounts(
                FROM,
                TO_EXCLUSIVE
            )
        ).resolves.toEqual(rows);
        const [selection] = onlyCall(select) as [
            { path: unknown; visitors: unknown },
        ];
        const dialect = new PgDialect();
        expect(dialect.sqlToQuery(selection.path as never).sql).toBe(
            `"funnel_events"."context" ->> 'path'`
        );
        expect(dialect.sqlToQuery(selection.visitors as never).sql).toBe(
            'count(distinct "funnel_events"."visitor_hash")'
        );
        const [grouping] = onlyCall(groupBy);
        expect(dialect.sqlToQuery(grouping as never).sql).toBe(
            `"funnel_events"."context" ->> 'path'`
        );
        const [condition] = onlyCall(where);
        const query = dialect.sqlToQuery(condition as never);
        expect(query.sql).toBe(
            '("funnel_events"."event" = $1 and "funnel_events"."occurred_at" >= $2 and "funnel_events"."occurred_at" < $3)'
        );
        expect(query.params).toEqual([
            'path_clicked',
            FROM.toISOString(),
            TO_EXCLUSIVE.toISOString(),
        ]);
    });
});
