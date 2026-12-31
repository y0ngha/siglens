import 'server-only';
import type {
    NewsAnalysisResponse,
    RunMarketNewsDigestResult,
} from '@y0ngha/siglens-core';
import { createRedisSlot } from '@/shared/cache/createRedisSlot';
import { readHubSsrSeed, writeHubSsrSeed } from '@/shared/cache/hubSsrSeed';
import { SECONDS_PER_HOUR } from '@/shared/config/time';
import type { Locale } from '@/shared/i18n/locales';
import type { NewsFeedCategoryId } from '../lib/categoryConfig';

/**
 * 카테고리 다이제스트의 생성 간격(1시간, 카테고리 × 로케일별). 방문자 경로와 허브 프리웜 크론이 함께 쓴다.
 *
 * 다이제스트의 core 캐시 키는 기사 목록(`news`)에서 파생된다. 새 기사가 분석될 때마다
 * 집합이 바뀌어 키가 갈리고, 그때마다 첫 방문자가 LLM 호출을 일으켰다(2026-10).
 * 페이지 ISR이 12시간이라 그보다 자주 만들어도 정적 화면은 바뀌지 않는다 —
 * 1시간은 "새 기사가 화면에 늦게 반영되는 최대 지연"과 비용 사이의 절충이다.
 *
 * 크론(`hubs.ts`)도 색인 로케일(`ko`)의 같은 슬롯을 잡는다 — 5분마다 도는데 그사이 상위 기사가 바뀌면 매번 새 키라,
 * 슬롯이 없으면 tick마다 다시 만든다(시장 브리핑의 `marketBriefingCooldown`과 같은 방식). 어느 쪽이 만들든 마지막
 * 생성본을 남겨, 슬롯에 막힌 방문자와 SSR peek가 그 값을 받게 한다.
 */
const MARKET_NEWS_DIGEST_COOLDOWN_SECONDS = SECONDS_PER_HOUR;

interface DigestScope {
    readonly category: NewsFeedCategoryId;
    readonly locale: Locale;
}

const digestSlot = createRedisSlot(
    ({ category, locale }: DigestScope) =>
        `market-news:digest-cooldown:${category}:${locale}`,
    MARKET_NEWS_DIGEST_COOLDOWN_SECONDS,
    '[market-news-digest-cooldown]'
);

/** 마지막으로 **실제 생성된** 다이제스트와 그 생성 시각. */
export interface LatestMarketNewsDigest {
    readonly digest: NewsAnalysisResponse;
    /** ISO 문자열. */
    readonly generatedAt: string;
}

/**
 * 마지막 생성본 seed 키. 로케일별 본문이 다르므로 키에 로케일이 들어간다. `v2`는 본문만 저장하던 옛 형식과 가른다 —
 * 배포 중에는 옛 인스턴스와 새 인스턴스가 함께 돌아 같은 키를 쓰면 서로의 값을 잘못 읽는다.
 */
function latestDigestSurface({ category, locale }: DigestScope): string {
    return `market-news-digest-latest:v2:${category}:${locale}`;
}

/**
 * 이번 시간의 생성 슬롯을 잡는다. Redis를 쓸 수 없으면 fail-open(true)이다.
 *
 * @returns 슬롯을 잡았으면 true. 이번 시간에 누군가 이미 만들었으면 false.
 */
export function tryAcquireMarketNewsDigestSlot(
    category: NewsFeedCategoryId,
    locale: Locale
): Promise<boolean> {
    return digestSlot.tryAcquire({ category, locale });
}

/** 생성 실패 시 슬롯을 돌려줘 다음 방문자가 다시 시도하게 한다. */
export function releaseMarketNewsDigestSlot(
    category: NewsFeedCategoryId,
    locale: Locale
): Promise<void> {
    return digestSlot.release({ category, locale });
}

/**
 * 슬롯을 잡고 `runMarketNewsDigest`를 부른 쪽이 이 결과 뒤에 슬롯을 계속 쥐는가. 방문자 경로와 허브 프리웜이 같이 쓴다.
 *
 * core는 LLM을 부르지 않고도 던지지 않고 끝날 수 있다(`miss_no_trigger`·`no_news`). 그때 슬롯을 쥐고 있으면 비용 없이
 * 1시간 동안 생성이 막히므로 돌려준다. `cached`도 생성이 아니지만(peek 직후 다른 호출이 채운 경우) 그 본문이 곧 최신이라
 * 그대로 둔다 — 돌려주면 다음 키 miss가 곧바로 또 생성한다.
 */
export function keepsMarketNewsDigestSlot(
    status: RunMarketNewsDigestResult['status']
): boolean {
    return status === 'done' || status === 'cached';
}

/** 슬롯에 막힌 방문자와 SSR peek에 돌려줄 마지막 생성본. 없거나 Redis를 쓸 수 없으면 `null`. */
export function readLatestMarketNewsDigest(
    category: NewsFeedCategoryId,
    locale: Locale
): Promise<LatestMarketNewsDigest | null> {
    return readHubSsrSeed<LatestMarketNewsDigest>(
        latestDigestSurface({ category, locale })
    );
}

/**
 * 지금을 생성 시각으로 붙여 저장하고 저장한 값을 돌려준다. 실제로 생성(`done`)됐고 본문이 있을 때만(`hasDigestBody`)
 * 부른다. 저장 실패는 삼킨다(`writeHubSsrSeed`).
 */
export async function writeLatestMarketNewsDigest(
    category: NewsFeedCategoryId,
    locale: Locale,
    digest: NewsAnalysisResponse
): Promise<LatestMarketNewsDigest> {
    const latest = { digest, generatedAt: new Date().toISOString() };
    await writeHubSsrSeed(latestDigestSurface({ category, locale }), latest);
    return latest;
}
