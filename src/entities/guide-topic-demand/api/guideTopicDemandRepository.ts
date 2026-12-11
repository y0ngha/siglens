import 'server-only';
import { count, desc, gte, lt } from 'drizzle-orm';
import { GUIDE_TOPIC_DEMAND_COUNT_ROWS_MAX } from '@/shared/config/guideTopicDemand';
import { DB_TRANSIENT_RETRY } from '@/shared/db/isTransientDbError';
import { guideTopicDemand } from '@/shared/db/schema';
import type { SiglensDatabase } from '@/shared/db/types';
import { withRetry } from '@/shared/lib/withRetry';

/** 주제 하나와 그 주제가 `since` 이후 찾아졌지만 가이드에 없었던 횟수. */
export interface GuideTopicDemandCount {
    readonly topicKey: string;
    readonly count: number;
}

/**
 * 가이드 용어 수요(`guide_topic_demand`) 저장소. 주제 키만 다루고 질의 글자·사용자 정보는 받지도 않는다.
 */
export class DrizzleGuideTopicDemandRepository {
    constructor(private readonly db: SiglensDatabase) {}

    /** 주제 키마다 한 행씩 쓴다. 키가 없으면 아무것도 쓰지 않는다. */
    async record(topicKeys: readonly string[]): Promise<void> {
        if (topicKeys.length === 0) return;
        await withRetry(
            () =>
                this.db
                    .insert(guideTopicDemand)
                    .values(topicKeys.map(topicKey => ({ topicKey }))),
            DB_TRANSIENT_RETRY
        );
    }

    /** `since` 이후의 행을 주제 키별로 센다(많은 순, 같으면 키 순). 상한 개수까지만 읽는다. */
    async countSince(since: Date): Promise<GuideTopicDemandCount[]> {
        const total = count();
        const rows = await withRetry(
            () =>
                this.db
                    .select({ topicKey: guideTopicDemand.topicKey, total })
                    .from(guideTopicDemand)
                    .where(gte(guideTopicDemand.createdAt, since))
                    .groupBy(guideTopicDemand.topicKey)
                    .orderBy(desc(total), guideTopicDemand.topicKey)
                    .limit(GUIDE_TOPIC_DEMAND_COUNT_ROWS_MAX),
            DB_TRANSIENT_RETRY
        );
        return rows.map(row => ({ topicKey: row.topicKey, count: row.total }));
    }

    /** `date`보다 앞선 행을 지운다. 지운 행 수를 돌려준다. */
    async pruneBefore(date: Date): Promise<number> {
        const deleted = await withRetry(
            () =>
                this.db
                    .delete(guideTopicDemand)
                    .where(lt(guideTopicDemand.createdAt, date))
                    .returning({ id: guideTopicDemand.id }),
            DB_TRANSIENT_RETRY
        );
        return deleted.length;
    }
}
