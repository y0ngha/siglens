import 'server-only';
import { eq } from 'drizzle-orm';
import { DB_TRANSIENT_RETRY } from '@/shared/db/isTransientDbError';
import { marketNews } from '@/shared/db/schema';
import type { SiglensDatabase } from '@/shared/db/types';
import { withRetry } from '@/shared/lib/withRetry';
import { normalizeClassification } from '../lib/normalizeClassification';
import type { MarketNewsClassification } from '../model';

export interface MarketNewsClassificationRepository {
    /**
     * 뉴스 카드 분석이 정한 `scope`·`topic`·`event_key`를 한 행에 쓴다(`normalizeClassification` 거친 값). 같은 값을
     * 다시 써도 같은 결과다(멱등). 행이 없으면 `false`다.
     */
    updateNewsClassification(
        id: string,
        classification: MarketNewsClassification
    ): Promise<boolean>;
}

export class DrizzleMarketNewsClassificationRepository implements MarketNewsClassificationRepository {
    constructor(private readonly db: SiglensDatabase) {}

    async updateNewsClassification(
        id: string,
        classification: MarketNewsClassification
    ): Promise<boolean> {
        const { scope, topic, eventKey } =
            normalizeClassification(classification);
        const updated = await withRetry(
            () =>
                this.db
                    .update(marketNews)
                    .set({ scope, topic, eventKey })
                    .where(eq(marketNews.id, id))
                    .returning({ id: marketNews.id }),
            DB_TRANSIENT_RETRY
        );
        return updated.length > 0;
    }
}
