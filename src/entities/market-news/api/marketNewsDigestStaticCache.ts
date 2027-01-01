import 'server-only';
import { peekMarketNewsDigestCache } from '@y0ngha/siglens-core';
import { isDeepStrictEqual } from 'node:util';
import { cacheNonNull } from '@/shared/cache/cacheNonNull';
import { markSsrMiss } from '@/shared/cache/ssrMissMarker';
import { SECONDS_PER_HALF_DAY } from '@/shared/config/time';
import { DEFAULT_LOCALE, type Locale } from '@/shared/i18n/locales';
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
import type { MarketNewsDigestSeed } from '../model';
import { readLatestMarketNewsDigest } from './marketNewsDigestCooldown';
import { getMarketNewsList } from './marketNewsRepository';

/**
 * `peekMarketNewsDigestStatic`의 카테고리별 캐시 태그. 무효화하는 쪽(허브 프리웜 등)은
 * 반드시 이 빌더를 써야 한다 — 따로 철자하면 한쪽만 바뀌는 순간 무효화가 빗나가 ISR이
 * stale하게 남는다.
 */
export function marketNewsDigestCacheTag(category: NewsFeedCategoryId): string {
    return `market-news:digest:${category}`;
}

/**
 * /news/[category] SSR seed — 카테고리 다이제스트를 읽기 전용으로 peek한다. LLM 비용 0, enqueue 0.
 *
 * "지금 기사 구성의 다이제스트, 없으면 마지막 생성본"을 **캐시 콜백 하나 안에서** 정한다(`computeDigestPeek`). 다시 만드는
 * 것은 한 시간에 한 번이라(`marketNewsDigestCooldown`) 그사이 렌더된 페이지가 비지 않게 하려는 것이다. 둘로 나누면 안
 * 된다: 첫 콜백이 miss로 던질 때 옛 항목이 남아 있으면 `unstable_cache`가 그 옛 항목을 돌려줘, 지난 글이 지금 글로
 * 보인다. 둘 다 없으면 `null`이고 SSR miss로 표시된다(읽기 오류도 옛 항목이 남아 있지 않을 때는 `null`이다).
 *
 * 만료된 옛 항목을 지금 글로 내보내지 않는 것은 **이 호출 안에서 콜백이 끝까지 돌아 아무것도 못 찾은 경우**에 한한다:
 * 페이지의 ISR 렌더처럼 Next가 재계산을 기다리는 호출이다. 요청 시점 호출(RSS, 에이전트 도구)에서 Next가 옛 항목을
 * 먼저 돌려주고 뒤에서 재계산하는 경우와, 조회가 오류로 던진 경우에는 옛 항목이 그대로 나간다(보통의
 * stale-while-revalidate다).
 *
 * `revalidate`는 이 페이지의 ISR 주기(`/news/[category]/page.tsx`의 `revalidate = 43200`)에 맞춘다. 더 짧으면 Next가
 * 이 값을 읽는 페이지(`/news/[category]`·`/news` 허브)의 주기를 여기에 맞춰 줄인다. 마지막 생성본도 그만큼 남아 있을 수
 * 있는데, 그것을 새로 고치는 길은 둘이다: 크론이 다이제스트를 만들거나 처음 보는 본문을 확인하면 이 태그를 털고, 화면은
 * `fallback`이면 새 글을 요청한다(`useMarketNewsDigest`).
 *
 * miss 표시는 기본 로케일에서만 남긴다. 프리웜은 그 로케일만 굽는데 태그에는 로케일이 없어, 다른 로케일의 빈 렌더가 표시를
 * 남기면 프리웜이 멀쩡한 기본 로케일 페이지를 tick마다 턴다.
 *
 * 키의 `v2`는 본문만 저장하던 옛 항목과 가른다 — 캐시는 배포를 넘어 남는다.
 */
export async function peekMarketNewsDigestStatic(
    category: NewsFeedCategoryId,
    locale: Locale
): Promise<MarketNewsDigestSeed | null> {
    const run = { foundNothing: false };
    const marksMiss = locale === DEFAULT_LOCALE;
    // `cacheNonNull` — miss(`null`)는 캐시하지 않고 SSR miss로 표시한다. 예전에는 그
    // `null`이 12h 굳어, 방문자가 곧 다이제스트를 생성해도 페이지는 반나절 비어 있었다.
    // 읽기 실패도 옛 항목이 없으면 `null`(플레이스홀더)로 degrade한다 — 예전 try/catch와 같다.
    const seed = await cacheNonNull(
        async () => {
            const computed = await computeDigestPeek(category, locale);
            run.foundNothing = computed === null;
            return computed;
        },
        ['market-news-digest-peek-static:v2', category, locale],
        {
            revalidate: SECONDS_PER_HALF_DAY,
            tags: [marketNewsDigestCacheTag(category)],
            markMiss: marksMiss,
        }
    );
    // 이 호출에서 콜백이 끝까지 돌아 아무것도 없었는데 값이 왔다면 만료된 옛 항목이다(콜백이 던지면 `unstable_cache`가
    // 돌려준다). 지금 글로 내보내지 않는다. 이때는 `cacheNonNull`이 miss를 모르므로 표시도 여기서 한다.
    if (seed !== null && run.foundNothing) {
        if (marksMiss) await markSsrMiss(marketNewsDigestCacheTag(category));
        return null;
    }
    return seed;
}

/**
 * `submitMarketNewsDigestAction`과 정확히 같은 `news`(같은 `getMarketNewsList` 쿼리 +
 * `selectDigestNews`)와 캐시 키에 참여하는 같은 옵션(`category`, `modelId`, `news`,
 * `reasoning`, `locale`)을 만든다 — `peekMarketNewsDigestCache`가 이 필드들에서 캐시 키를
 * 파생하므로 어긋나면 아무도 쓰지 않은 키를 읽어 영원히 miss다(core JSDoc도 경고한다).
 * `categoryLabel`/`skipEnqueueIfMiss`/`signal`은 런타임 전용이라 core의
 * `MarketNewsDigestCacheKeyOptions`가 키에서 제외하므로 여기서도 만들지 않는다.
 */
async function computeDigestPeek(
    category: NewsFeedCategoryId,
    locale: Locale
): Promise<MarketNewsDigestSeed | null> {
    const { sentinel } = CATEGORY_CONFIG[category];
    const rows = await getMarketNewsList(sentinel);
    const news = selectDigestNews(rows);

    const [current, latest] = await Promise.all([
        peekMarketNewsDigestCache({
            category: toCoreFeedCategory(category),
            locale,
            modelId: DEFAULT_DIGEST_MODEL_ID,
            news,
            reasoning: DIGEST_REASONING,
        }),
        readLatestMarketNewsDigest(category, locale),
    ]);
    // 본문이 빈 결과도 core 캐시에는 남는다 — 적중으로 치지 않는다.
    if (current !== null && hasDigestBody(current)) {
        return {
            digest: current,
            fallback: false,
            // core 캐시는 생성 시각을 주지 않는다. 같은 글이 마지막 생성본이면 그 시각을 쓰고, 아니면 모른다.
            generatedAt:
                latest !== null && isDeepStrictEqual(latest.digest, current)
                    ? latest.generatedAt
                    : null,
        };
    }
    return latest === null ? null : { ...latest, fallback: true };
}
