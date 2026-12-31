import 'server-only';
import { runMarketNewsDigest } from '@y0ngha/siglens-core';
import { PREWARM_PROVIDER_FALLBACK } from '@/shared/config/prewarm';
import type { Locale } from '@/shared/i18n/locales';
import {
    CATEGORY_CONFIG,
    type NewsFeedCategoryId,
} from '../lib/categoryConfig';
import { selectDigestNews, toCoreFeedCategory } from '../lib/digestInput';
import { hasDigestBody } from '../lib/hasDigestBody';
import {
    DEFAULT_DIGEST_MODEL_ID,
    DIGEST_REASONING,
} from '../lib/marketNewsConstants';
import {
    writeLatestMarketNewsDigest,
    type LatestMarketNewsDigest,
} from './marketNewsDigestCooldown';
import { getMarketNewsList } from './marketNewsRepository';

/**
 * 생성 슬롯(`marketNewsDigestCooldown`)과 core 캐시를 보지 않고 다이제스트를 **한 번** 새로 만들어 마지막 생성본으로 남긴다.
 *
 * 장 마감 글처럼 "이 시각 뒤에 만든 글"이 있어야 하는 크론만 부른다. 캐시도 우회하는 이유: 기사 구성이 같으면 마감 전에
 * 만든 글이 그대로 적중하고, 그 글이 언제 만들어졌는지는 알 수 없다. 슬롯은 잡지도 돌려주지도 않는다.
 *
 * 기사가 없거나 본문이 빈 결과면 `null`이고 저장하지 않는다. 생성 실패는 던진다.
 */
export async function regenerateMarketNewsDigest(
    category: NewsFeedCategoryId,
    locale: Locale,
    signal?: AbortSignal
): Promise<LatestMarketNewsDigest | null> {
    const { sentinel, koLabel } = CATEGORY_CONFIG[category];
    const news = selectDigestNews(await getMarketNewsList(sentinel));
    if (news.length === 0) return null;
    const generated = await runMarketNewsDigest({
        category: toCoreFeedCategory(category),
        locale,
        categoryLabel: koLabel,
        modelId: DEFAULT_DIGEST_MODEL_ID,
        news,
        reasoning: DIGEST_REASONING,
        force: true,
        providerFallback: PREWARM_PROVIDER_FALLBACK,
        signal,
    });
    if (generated.status !== 'done' || !hasDigestBody(generated.result)) {
        return null;
    }
    return writeLatestMarketNewsDigest(category, locale, generated.result);
}
