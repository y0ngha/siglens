import 'server-only';
import { and, eq, gte, sql } from 'drizzle-orm';
import { DB_TRANSIENT_RETRY } from '@/shared/db/isTransientDbError';
import { mailAlertTopics, mailUnsubscribeEvents } from '@/shared/db/schema';
import type { SiglensDatabase } from '@/shared/db/types';
import { withRetry } from '@/shared/lib/withRetry';

/** 아침 미국 증시 마감 요약 메일(`market_wrap`)의 구독 현황. */
export interface MarketWrapSubscriptionStats {
    /** 지금 이 항목을 받는 구독자 수. */
    readonly subscribers: number;
    /** 기간 안에 이 항목을 새로 담은 수. */
    readonly addedSince: number;
    /** 기간 안에 이 항목을 거부한 수(항목만 뺀 것과 구독자 전체를 지운 것을 합친다). */
    readonly unsubscribedSince: number;
}

/**
 * 주간 운영 메일(spec §14-6)이 읽는 `market_wrap` 구독 현황. 수신 거부는 구독자 행을 지우므로 거부 건수는
 * 개인정보 없는 집계 표(`mail_unsubscribe_events`: 항목 종류·방식·시각뿐)에서 직접 센다.
 */
export class DrizzleMarketWrapStatsRepository {
    constructor(private readonly db: SiglensDatabase) {}

    async subscriptionStats(since: Date): Promise<MarketWrapSubscriptionStats> {
        const [[row], [unsubscribed]] = await Promise.all([
            withRetry(
                () =>
                    this.db
                        .select({
                            subscribers: sql<number>`count(*)::int`,
                            addedSince: sql<number>`(count(*) filter (where ${mailAlertTopics.createdAt} >= ${since.toISOString()}::timestamptz))::int`,
                        })
                        .from(mailAlertTopics)
                        .where(eq(mailAlertTopics.kind, 'market_wrap')),
                DB_TRANSIENT_RETRY
            ),
            withRetry(
                () =>
                    this.db
                        .select({ count: sql<number>`count(*)::int` })
                        .from(mailUnsubscribeEvents)
                        .where(
                            and(
                                eq(mailUnsubscribeEvents.topic, 'market_wrap'),
                                gte(mailUnsubscribeEvents.createdAt, since)
                            )
                        ),
                DB_TRANSIENT_RETRY
            ),
        ]);
        return {
            subscribers: row?.subscribers ?? 0,
            addedSince: row?.addedSince ?? 0,
            unsubscribedSince: unsubscribed?.count ?? 0,
        };
    }
}
