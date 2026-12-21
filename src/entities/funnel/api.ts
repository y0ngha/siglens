import 'server-only';
import {
    and,
    count,
    countDistinct,
    gte,
    inArray,
    lt,
    eq,
    sql,
} from 'drizzle-orm';
import { DB_TRANSIENT_RETRY } from '@/shared/db/isTransientDbError';
import {
    funnelEvents,
    symbolViewsDaily,
    users,
    visitorDays,
} from '@/shared/db/schema';
import type { SiglensDatabase } from '@/shared/db/types';
import type {
    FunnelEvent,
    FunnelEventContext,
} from '@/shared/lib/funnel/funnelEvents';
import { withRetry } from '@/shared/lib/withRetry';
import { RETENTION_WINDOWS } from './retentionWindows';
import type {
    AnalysisSeenSummary,
    FunnelKeyEventCount,
    MeterCohortRow,
    PathClickCount,
    ShareEventCount,
    SignupBreakdownRow,
    SignupCohortRow,
} from './types';

/** `record`가 남기는 한 행. `occurredAt`·`id`는 DB 기본값. */
export interface FunnelEventRecord {
    visitorHash: string;
    /** 로그인 회원이면 id, 아니면 null. */
    userId: string | null;
    event: FunnelEvent;
    context: FunnelEventContext;
}

/** `occurred_at`은 timestamptz라 KST 날짜 키를 그날 자정 시각으로 바꿔 비교한다. */
function kstMidnight(dateKey: string): Date {
    return new Date(`${dateKey}T00:00:00+09:00`);
}

/** 노출 뒤 가입을 같은 방문자의 전환으로 치는 기간(일). `meterCohort` SQL과 리포트 문구가 함께 쓴다. */
export const METER_CONVERSION_WINDOW_DAYS = 7;

/** 퍼널 이벤트 테이블 접근 계약 — 기록·보존 정리(수집 라우트)와 리포트 집계(스크립트)를 담는다. */
export interface FunnelEventRepository {
    record(event: FunnelEventRecord): Promise<void>;
    /** `cutoffDate`(KST) **이전** 행을 지운다. 개인정보처리방침 §4의 보존 기간 집행. */
    pruneOlderThan(cutoffDate: string): Promise<void>;
    /**
     * `[from, toExclusive)` 구간의 (키, 이벤트)별 건수. 키는 context의 gate·kind·lastGate
     * 중 있는 것 — 게이트 클릭, 넛지 노출·클릭, 그 게이트를 lastGate로 가진 가입이 한
     * 키에 모인다. 키가 없는 이벤트(관심종목 등)는 `key: null`.
     */
    countByKeyAndEvent(
        from: Date,
        toExclusive: Date
    ): Promise<FunnelKeyEventCount[]>;
    /** 가입 방식 × lastGate 분포. */
    signupBreakdown(
        from: Date,
        toExclusive: Date
    ): Promise<SignupBreakdownRow[]>;
    /**
     * 가입 주(KST, 월요일 시작)별 D7·D30 재방문. 가입일 +7·+30 **이후 7일 창** 안에
     * `visitor_days.user_id` 방문이 있으면 재방문.
     */
    signupCohortRetention(
        from: Date,
        toExclusive: Date
    ): Promise<SignupCohortRow[]>;
    /**
     * `meter_shown` 상태별 방문자 수와, 그중 노출 뒤 {@link METER_CONVERSION_WINDOW_DAYS}일 안에 같은 `visitor_hash`로
     * `signup_completed`가 기록된 방문자 수. 하루 무료 공개를 본 사람과 소진 잠금을 본
     * 사람의 가입 전환을 같은 기간 안에서 비교하는 용도다.
     */
    meterCohort(from: Date, toExclusive: Date): Promise<MeterCohortRow[]>;
    /**
     * `[from, toExclusive)` 구간의 공유 이벤트(`share_created`·`share_opened`)를 이벤트 × 공유한 분석
     * 종류별로 센다. `visitors`는 `visitor_hash` 고유 수다.
     */
    shareEventCounts(from: Date, toExclusive: Date): Promise<ShareEventCount[]>;
    /**
     * `[from, toExclusive)` 구간의 `analysis_seen` 건수·방문자 수와, 같은 KST 날짜 구간의 종목 조회수 합계, 휴대폰·
     * 데스크톱으로 나눈 방문자 수(`AnalysisSeenSummary`).
     */
    analysisSeenSummary(
        from: Date,
        toExclusive: Date
    ): Promise<AnalysisSeenSummary>;
    /** `[from, toExclusive)` 구간의 `path_clicked`를 이동 종류(`path`)별 건수와 고유 방문자로 센다. */
    pathClickCounts(from: Date, toExclusive: Date): Promise<PathClickCount[]>;
}

/**
 * 퍼널 이벤트 저장소의 Drizzle 구현. 수집 라우트(기록·정리)와 `scripts/funnel-report.ts`
 * (리포트 쿼리)가 쓴다. server-only라 클라이언트에서 import하지 않는다.
 */
export class DrizzleFunnelEventRepository implements FunnelEventRepository {
    constructor(private readonly db: SiglensDatabase) {}

    async record(event: FunnelEventRecord): Promise<void> {
        await withRetry(
            () => this.db.insert(funnelEvents).values(event),
            DB_TRANSIENT_RETRY
        );
    }

    async pruneOlderThan(cutoffDate: string): Promise<void> {
        await withRetry(
            () =>
                this.db
                    .delete(funnelEvents)
                    .where(
                        lt(funnelEvents.occurredAt, kstMidnight(cutoffDate))
                    ),
            DB_TRANSIENT_RETRY
        );
    }

    async countByKeyAndEvent(
        from: Date,
        toExclusive: Date
    ): Promise<FunnelKeyEventCount[]> {
        const key = sql<
            string | null
        >`coalesce(${funnelEvents.context} ->> 'gate', ${funnelEvents.context} ->> 'kind', ${funnelEvents.context} ->> 'lastGate')`;
        return this.db
            .select({ key, event: funnelEvents.event, count: count() })
            .from(funnelEvents)
            .where(
                and(
                    gte(funnelEvents.occurredAt, from),
                    lt(funnelEvents.occurredAt, toExclusive)
                )
            )
            .groupBy(key, funnelEvents.event);
    }

    async signupBreakdown(
        from: Date,
        toExclusive: Date
    ): Promise<SignupBreakdownRow[]> {
        const method = sql<string>`${funnelEvents.context} ->> 'method'`;
        const lastGate = sql<
            string | null
        >`${funnelEvents.context} ->> 'lastGate'`;
        return this.db
            .select({ method, lastGate, count: count() })
            .from(funnelEvents)
            .where(
                and(
                    eq(funnelEvents.event, 'signup_completed'),
                    gte(funnelEvents.occurredAt, from),
                    lt(funnelEvents.occurredAt, toExclusive)
                )
            )
            .groupBy(method, lastGate);
    }

    async signupCohortRetention(
        from: Date,
        toExclusive: Date
    ): Promise<SignupCohortRow[]> {
        // `visitor_days.date`는 KST 날짜라 가입 시각도 KST 날짜로 내려 비교한다. 쿼리
        // 빌더로 쓰기엔 EXISTS 서브쿼리 두 개가 길어 raw SQL로 둔다.
        // - postgres-js는 raw `sql` 템플릿의 Date 바인딩을 거부한다(ERR_INVALID_ARG_TYPE).
        //   그래서 기간은 ISO 문자열 + `::timestamptz`로 넘긴다.
        // - `count(...)::int`는 postgres-js가 bigint를 문자열로 돌려주는 것을 막는다.
        const rows = await this.db.execute<
            SignupCohortRow & Record<string, unknown>
        >(sql`
            with cohort as (
                select u.id, (u.created_at at time zone 'Asia/Seoul')::date as signup_date
                from ${users} u
                where u.created_at >= ${from.toISOString()}::timestamptz and u.created_at < ${toExclusive.toISOString()}::timestamptz
            )
            select
                to_char(date_trunc('week', c.signup_date), 'YYYY-MM-DD') as week,
                count(*)::int as signups,
                count(*) filter (where exists (
                    select 1 from ${visitorDays} v
                    where v.user_id = c.id
                      and v."date" between c.signup_date + ${RETENTION_WINDOWS.d7.startDay}::int and c.signup_date + ${RETENTION_WINDOWS.d7.endDay}::int
                ))::int as d7,
                count(*) filter (where exists (
                    select 1 from ${visitorDays} v
                    where v.user_id = c.id
                      and v."date" between c.signup_date + ${RETENTION_WINDOWS.d30.startDay}::int and c.signup_date + ${RETENTION_WINDOWS.d30.endDay}::int
                ))::int as d30
            from cohort c
            group by 1
            order by 1
        `);
        return [...rows];
    }

    async meterCohort(
        from: Date,
        toExclusive: Date
    ): Promise<MeterCohortRow[]> {
        // postgres-js는 raw `sql`의 Date 바인딩을 거부하므로 ISO 문자열로 넘긴다
        // (`signupCohortRetention`과 같은 이유). 노출 이후의 가입만 전환으로 센다.
        const rows = await this.db.execute<
            MeterCohortRow & Record<string, unknown>
        >(sql`
            select
                s.context ->> 'state' as state,
                count(distinct s.visitor_hash)::int as visitors,
                count(distinct s.visitor_hash) filter (where exists (
                    select 1 from ${funnelEvents} c
                    where c.event = 'signup_completed'
                      and c.visitor_hash = s.visitor_hash
                      and c.occurred_at >= s.occurred_at
                      and c.occurred_at < s.occurred_at + make_interval(days => ${METER_CONVERSION_WINDOW_DAYS}::int)
                ))::int as signups
            from ${funnelEvents} s
            where s.event = 'meter_shown'
              and s.occurred_at >= ${from.toISOString()}::timestamptz
              and s.occurred_at < ${toExclusive.toISOString()}::timestamptz
            group by 1
            order by 1
        `);
        return [...rows];
    }

    async shareEventCounts(
        from: Date,
        toExclusive: Date
    ): Promise<ShareEventCount[]> {
        // 키 이름이 `kind`가 아니라 `shareKind`인 이유: `countByKeyAndEvent`가 `kind`를 게이트 표로 모은다.
        const shareKind = sql<
            string | null
        >`${funnelEvents.context} ->> 'shareKind'`;
        return this.db
            .select({
                event: funnelEvents.event,
                shareKind,
                count: count(),
                visitors: countDistinct(funnelEvents.visitorHash),
            })
            .from(funnelEvents)
            .where(
                and(
                    inArray(funnelEvents.event, [
                        'share_created',
                        'share_opened',
                    ]),
                    gte(funnelEvents.occurredAt, from),
                    lt(funnelEvents.occurredAt, toExclusive)
                )
            )
            .groupBy(funnelEvents.event, shareKind);
    }

    async analysisSeenSummary(
        from: Date,
        toExclusive: Date
    ): Promise<AnalysisSeenSummary> {
        // postgres-js는 raw `sql`의 Date 바인딩을 거부하므로 ISO 문자열로 넘긴다(`signupCohortRetention`과 같은 이유).
        // `symbol_views_daily.date`와 `visitor_days.date`는 KST 날짜라 구간 끝과 이벤트 시각을 KST 날짜로 내려 맞춘다.
        // 기기는 이벤트가 난 날의 방문 행 UA로 가른다. 해시가 UA를 담으므로 한 방문자는 대개 한 기기다.
        const fromIso = from.toISOString();
        const toIso = toExclusive.toISOString();
        const [row] = await this.db.execute<
            AnalysisSeenSummary & Record<string, unknown>
        >(sql`
            with seen as (
                select s.visitor_hash, (s.occurred_at at time zone 'Asia/Seoul')::date as day
                from ${funnelEvents} s
                where s.event = 'analysis_seen'
                  and s.occurred_at >= ${fromIso}::timestamptz
                  and s.occurred_at < ${toIso}::timestamptz
            ),
            classified as (
                select seen.visitor_hash,
                    case
                        when v.user_agent is null then 'unknown'
                        when v.user_agent ~* 'mobi' then 'mobile'
                        else 'desktop'
                    end as device
                from seen
                left join ${visitorDays} v on v.visitor_hash = seen.visitor_hash and v."date" = seen.day
            )
            select
                (select count(*)::int from seen) as "seen",
                (select count(distinct visitor_hash)::int from seen) as "visitors",
                (select coalesce(sum(sv.views), 0)::int from ${symbolViewsDaily} sv
                    where sv."date" >= (${fromIso}::timestamptz at time zone 'Asia/Seoul')::date
                      and sv."date" < (${toIso}::timestamptz at time zone 'Asia/Seoul')::date) as "symbolViews",
                (select count(distinct visitor_hash)::int from classified where device = 'mobile') as "mobileVisitors",
                (select count(distinct visitor_hash)::int from classified where device = 'desktop') as "desktopVisitors",
                (select count(distinct visitor_hash)::int from classified where device = 'unknown') as "unknownVisitors"
        `);
        if (row === undefined) {
            throw new Error('analysisSeenSummary returned no row');
        }
        return row;
    }

    async pathClickCounts(
        from: Date,
        toExclusive: Date
    ): Promise<PathClickCount[]> {
        const path = sql<string | null>`${funnelEvents.context} ->> 'path'`;
        return this.db
            .select({
                path,
                count: count(),
                visitors: countDistinct(funnelEvents.visitorHash),
            })
            .from(funnelEvents)
            .where(
                and(
                    eq(funnelEvents.event, 'path_clicked'),
                    gte(funnelEvents.occurredAt, from),
                    lt(funnelEvents.occurredAt, toExclusive)
                )
            )
            .groupBy(path);
    }
}
