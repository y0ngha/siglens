/**
 * 허브 프리웜의 계약.
 *
 * 이 단계가 조용히 실패하는 방식이 둘 있다: ① 대상 하나가 던져 나머지가 통째로
 * 멈추는 것, ② 키가 어긋나 아무도 읽지 않는 자리에 쓰고 성공이라 보고하는 것.
 * 둘 다 화면·빌드에는 아무 흔적이 없어서 테스트로만 잡힌다.
 */
const mocks = vi.hoisted(() => ({
    readLatestDigest: vi.fn(),
    writeLatestMarketBriefing: vi.fn(),
    writeLatestMarketNewsDigest: vi.fn(),
    runBriefing: vi.fn(),
    runMacroBriefing: vi.fn(),
    runMarketNewsDigest: vi.fn(),
    peekBriefingCache: vi.fn(),
    peekMacroBriefingCacheEntry: vi.fn(),
    peekMarketNewsDigestCache: vi.fn(),
    revalidateTag: vi.fn(),
    getCachedMarketSummary: vi.fn(),
    getEconomySnapshot: vi.fn(),
    getMarketNewsList: vi.fn(),
    selectAggregateNewsItems: vi.fn(),
    marketBriefingContextOf: vi.fn(),
    writeHubSsrSeed: vi.fn(),
    recordHubContentStamp: vi.fn(),
    ingestMarketNewsCategory: vi.fn(),
    isCronIngestedRecently: vi.fn(),
    markCronIngested: vi.fn(),
    consumeSsrMiss: vi.fn(),
    shouldCacheEconomySnapshot: vi.fn(),
    ingestEconomicCalendar: vi.fn(),
    analyzeEconomicEvents: vi.fn(),
    translateUnresolvedCalendarIndicators: vi.fn(),
    resolveBriefingMarketContext: vi.fn(),
}));

vi.mock('next/cache', () => ({ revalidateTag: mocks.revalidateTag }));
vi.mock(
    '@/entities/market-expectations/api/resolveBriefingMarketContext',
    () => ({
        resolveBriefingMarketContext: mocks.resolveBriefingMarketContext,
    })
);
vi.mock('@y0ngha/siglens-core', async importOriginal => ({
    ...(await importOriginal<typeof import('@y0ngha/siglens-core')>()),
    runBriefing: mocks.runBriefing,
    runMacroBriefing: mocks.runMacroBriefing,
    runMarketNewsDigest: mocks.runMarketNewsDigest,
    peekBriefingCache: mocks.peekBriefingCache,
    peekMacroBriefingCacheEntry: mocks.peekMacroBriefingCacheEntry,
    peekMarketNewsDigestCache: mocks.peekMarketNewsDigestCache,
}));
vi.mock('@/entities/market-summary/api/marketSummaryCache', () => ({
    getCachedMarketSummary: mocks.getCachedMarketSummary,
}));
vi.mock('@/entities/market-summary/lib/marketBriefingContext', () => ({
    marketBriefingContextOf: mocks.marketBriefingContextOf,
}));
vi.mock('@/entities/economy/api/economySnapshotCache', () => ({
    getEconomySnapshot: mocks.getEconomySnapshot,
}));
vi.mock(
    '@/entities/market-news/api/marketNewsRepository',
    async importOriginal => ({
        ...(await importOriginal<
            typeof import('@/entities/market-news/api/marketNewsRepository')
        >()),
        getMarketNewsList: mocks.getMarketNewsList,
    })
);
vi.mock(
    '@/entities/market-news/api/marketNewsRefreshFlags',
    async importOriginal => ({
        ...(await importOriginal<
            typeof import('@/entities/market-news/api/marketNewsRefreshFlags')
        >()),
        isCronIngestedRecently: mocks.isCronIngestedRecently,
        markCronIngested: mocks.markCronIngested,
    })
);
vi.mock('@/entities/market-news/api/ingestMarketNewsCategory', () => ({
    ingestMarketNewsCategory: mocks.ingestMarketNewsCategory,
}));
// 부분 목이다 — 전체 목이면 이 모듈에 export가 하나 생길 때마다 깨진다
// (`isEnrichedRow`가 실제로 그랬다). TESTING.md#TE-3.
// 부분 목이다 — 전체 목이면 이 배럴에 export가 하나 생길 때마다 깨진다
// (`isEnrichedRow`가 실제로 그랬다). TESTING.md#TE-3.
vi.mock(
    '@/entities/news-article/lib/newsAnalysisSelection',
    async importOriginal => ({
        ...(await importOriginal<
            typeof import('@/entities/news-article/lib/newsAnalysisSelection')
        >()),
        selectAggregateNewsItems: mocks.selectAggregateNewsItems,
    })
);
vi.mock('@/shared/cache/hubSsrSeed', () => ({
    writeHubSsrSeed: mocks.writeHubSsrSeed,
}));
vi.mock('@/shared/cache/hubContentStamp', () => ({
    recordHubContentStamp: mocks.recordHubContentStamp,
}));
vi.mock('@/shared/cache/ssrMissMarker', () => ({
    consumeSsrMiss: mocks.consumeSsrMiss,
}));
// 생성 자리는 실물을 만료가 있는 가짜 Redis 위에서 돌린다.
vi.mock('@/shared/cache/redisClient', async () => {
    const { slotRedis } = await import('@/shared/test-utils/fakeSlotRedis');
    return { getRedisClient: () => slotRedis.client };
});
vi.mock(
    '@/entities/market-news/api/marketNewsDigestCooldown',
    async importOriginal => ({
        ...(await importOriginal<
            typeof import('@/entities/market-news/api/marketNewsDigestCooldown')
        >()),
        writeLatestMarketNewsDigest: mocks.writeLatestMarketNewsDigest,
        readLatestMarketNewsDigest: mocks.readLatestDigest,
    })
);
vi.mock('@/entities/market-summary/api/latestMarketBriefing', () => ({
    writeLatestMarketBriefing: mocks.writeLatestMarketBriefing,
}));
vi.mock('@/entities/economy/lib/economyCompleteness', () => ({
    shouldCacheEconomySnapshot: mocks.shouldCacheEconomySnapshot,
}));
vi.mock('@/entities/economy/api/ingestEconomicCalendar', () => ({
    ingestEconomicCalendar: mocks.ingestEconomicCalendar,
}));
vi.mock('@/entities/economy/api/analyzeEconomicEvents', () => ({
    analyzeEconomicEvents: mocks.analyzeEconomicEvents,
}));
vi.mock('@/entities/economy/api/translateIndicators', () => ({
    translateUnresolvedCalendarIndicators:
        mocks.translateUnresolvedCalendarIndicators,
}));
// 부분 목 — 키 이름은 엔티티가 소유하므로 실제 구현을 그대로 쓴다(이름이 바뀌면
// 프리웜과 페이지가 같이 따라가야 하고, 그 일치를 여기서 검증한다).
vi.mock('@/shared/api/market/getMarketDataProvider', () => ({
    marketDataProviderFor: vi.fn(() => ({})),
}));

import {
    HUB_DEADLINE_MS,
    HUB_UNIT_TIMEOUT_MS,
    hubTargets,
    runHubPrewarm,
} from '@/app/api/cron/seo-prewarm/hubs';
import { rssSources } from '@/app/api/rss/sources';
import { ECONOMY_SNAPSHOT_CACHE_TAG } from '@/entities/economy/api/economySnapshotStaticCache';
import {
    MACRO_BRIEFING_CACHE_TAG,
    MACRO_BRIEFING_SEED_SURFACE,
} from '@/entities/economy/api/macroBriefingStaticCache';
import {
    CALENDAR_COUNTRY,
    CALENDAR_COUNTRY_KR,
    economyCalendarCacheTag,
} from '@/entities/economy/lib/economyCalendarConstants';
import { marketNewsDigestCacheTag } from '@/entities/market-news/api/marketNewsDigestStaticCache';
import { CATEGORY_CONFIG } from '@/entities/market-news/lib/categoryConfig';
import {
    marketBriefingCacheTag,
    marketBriefingSeedSurface,
} from '@/entities/market-summary/api/briefingStaticCache';
import {
    RSS_ECONOMY_SURFACE,
    rssMarketSurface,
    rssNewsSurface,
} from '@/entities/rss-feed/model';
import { DASHBOARD_SCOPES } from '@/shared/config/dashboardScope';
import { SITE_URL } from '@/shared/lib/seo';
import { defined } from '@/shared/test-utils/defined';
import { slotRedis } from '@/shared/test-utils/fakeSlotRedis';

const NEWS_ROW = { id: 'n1' };

const briefingSlotKey = (scopeId: string) =>
    `hub-prewarm:market-briefing-cooldown:${scopeId}`;
const digestSlotKey = (category: string) =>
    `market-news:digest-cooldown:${category}:ko`;
const MACRO_SLOT_KEY = 'hub-prewarm:macro-briefing-slot';

/** 모든 시장 브리핑(또는 다이제스트)의 자리를 쿨다운으로 채운다. */
const coolDown = (keys: readonly string[]): void => {
    for (const key of keys) slotRedis.seed(key, 'cooldown', 3600);
};

/**
 * 캐시의 **실제 계약**을 흉내 낸다 — 생성 전에는 비어 있고, 생성 뒤에 값이 보인다.
 *
 * peek가 처음부터 값을 주게 두면 프리웜이 전부 `alreadyFresh`로 빠져, 생성 경로를
 * 검증한다고 믿는 테스트가 실은 아무것도 굽지 않는 상태가 된다.
 */
function fillsAfterRun(run: { mock: { calls: unknown[] } }, value: unknown) {
    // 대상마다 `peek(사전) → run → peek(되읽기)` 순서다. 시장 브리핑처럼 대상 둘이
    // 같은 `run` 목을 공유하므로 "run이 한 번이라도 불렸나"로는 두 번째 대상의
    // 사전 peek이 값을 보게 된다 — 이미 준 횟수와 비교해 대상별로 갈라 준다.
    let given = 0;
    return async () => {
        if (run.mock.calls.length > given) {
            given += 1;
            return value;
        }
        return null;
    };
}

/** 캘린더 세 단계가 모두 "바뀐 것 없음"을 돌려주게 한다 → 대상이 `alreadyFresh`. */
function calendarUnchanged(): void {
    mocks.ingestEconomicCalendar.mockResolvedValue({
        status: 'ok',
        changed: 0,
    });
    mocks.analyzeEconomicEvents.mockResolvedValue({
        status: 'ok',
        persisted: 0,
        pending: 0,
    });
    mocks.translateUnresolvedCalendarIndicators.mockResolvedValue(0);
}

/**
 * core `peekMacroBriefingCacheEntry`가 돌려주는 봉투. seed에는 이 봉투째 실려
 * 화면이 "생성 시각"을 그릴 수 있고, RSS 스탬프는 `briefing`만 대조한다.
 */
const MACRO_GENERATED_AT = '2026-10-04T04:30:00.000Z';
const MACRO_ENTRY = {
    briefing: { summary: 'y' },
    generatedAt: MACRO_GENERATED_AT,
};

function allSucceed(): void {
    slotRedis.reset();
    mocks.readLatestDigest.mockResolvedValue(null);
    mocks.getCachedMarketSummary.mockResolvedValue({ summary: true });
    mocks.marketBriefingContextOf.mockReturnValue({ ctx: true });
    mocks.getEconomySnapshot.mockResolvedValue({ snapshot: true });
    mocks.shouldCacheEconomySnapshot.mockReturnValue(true);
    mocks.consumeSsrMiss.mockResolvedValue(false);
    mocks.ingestEconomicCalendar.mockResolvedValue({
        status: 'ok',
        changed: 1,
    });
    mocks.analyzeEconomicEvents.mockResolvedValue({
        status: 'ok',
        persisted: 1,
        pending: 0,
    });
    mocks.translateUnresolvedCalendarIndicators.mockResolvedValue(1);
    mocks.getMarketNewsList.mockResolvedValue([NEWS_ROW]);
    mocks.selectAggregateNewsItems.mockReturnValue([NEWS_ROW]);
    mocks.isCronIngestedRecently.mockResolvedValue(false);
    mocks.markCronIngested.mockResolvedValue(undefined);
    // 기본은 `market-pulse`가 뉴스를 맡지 않는 구성이다(두 스위치 모두 미설정 = 꺼짐) — 전 카테고리 적재가 그대로 서야 한다.
    vi.stubEnv('MARKET_PULSE_ENABLED', undefined);
    vi.stubEnv('MARKET_PULSE_NEWS_ENABLED', undefined);
    mocks.ingestMarketNewsCategory.mockResolvedValue({
        status: 'ok',
        fetched: 1,
        changed: 1,
        analyzed: 1,
        pending: 0,
        enriched: 1,
    });
    mocks.resolveBriefingMarketContext.mockResolvedValue({});
    mocks.runBriefing.mockResolvedValue({ briefing: { summary: 'x' } });
    mocks.runMacroBriefing.mockResolvedValue({ briefing: { summary: 'y' } });
    mocks.runMarketNewsDigest.mockResolvedValue({
        status: 'done',
        result: { currentDriverKo: 'z', keyEventsKo: [] },
    });
    mocks.peekBriefingCache.mockImplementation(
        fillsAfterRun(mocks.runBriefing, { summary: 'x' })
    );
    mocks.peekMacroBriefingCacheEntry.mockImplementation(
        fillsAfterRun(mocks.runMacroBriefing, MACRO_ENTRY)
    );
    mocks.peekMarketNewsDigestCache.mockImplementation(
        fillsAfterRun(mocks.runMarketNewsDigest, { currentDriverKo: 'z' })
    );
}

/**
 * 브리핑 프리웜이 실제로 도는 대상. `DASHBOARD_SCOPES` 전체가 아니다 —
 * 화면 없는 scope(`crypto`)는 생성 비용만 내고 읽는 쪽이 없어 제외된다.
 */
const PAGE_SCOPES = Object.values(DASHBOARD_SCOPES).filter(s => s.hasHubPage);

const CALENDAR_COUNTRIES = [CALENDAR_COUNTRY, CALENDAR_COUNTRY_KR];

describe('hubTargets', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        allSucceed();
    });

    /**
     * 대상 목록을 손으로 적지 않는다 — 카테고리나 시장이 하나 늘 때마다 그 숫자만
     * 고치게 되고, 정작 "새로 생긴 표면이 프리웜에서 빠졌다"는 사실은 못 잡는다.
     */
    it('실제 설정에서 파생된다 — 허브 페이지가 있는 스코프 + 거시 1 + 경제 캘린더(국가별) + 뉴스 카테고리 전부', () => {
        const labels = hubTargets().map(t => t.label);
        for (const scope of PAGE_SCOPES) {
            expect(labels).toContain(`market-briefing:${scope.id}`);
        }
        expect(labels).toContain('macro-briefing');
        for (const country of CALENDAR_COUNTRIES) {
            expect(labels).toContain(`economy-calendar:${country}`);
        }
        for (const category of Object.keys(CATEGORY_CONFIG)) {
            expect(labels).toContain(`news-digest:${category}`);
        }
        expect(labels).toHaveLength(
            PAGE_SCOPES.length +
                1 +
                CALENDAR_COUNTRIES.length +
                Object.keys(CATEGORY_CONFIG).length
        );
    });

    /**
     * 이 순회는 브리핑을 **생성**한다(LLM 호출). 화면 없는 scope가 끼면 아무도 읽지
     * 않는 결과를 매일 밤 굽는데, 비용 말고는 아무 신호도 나지 않는다 —
     * `crypto`를 `DASHBOARD_SCOPES`에 넣었을 때 실제로 그랬다.
     */
    it('허브 페이지가 없는 스코프는 브리핑 프리웜에 들어가지 않는다', () => {
        const pageless = Object.values(DASHBOARD_SCOPES).filter(
            s => !s.hasHubPage
        );
        expect(pageless.length).toBeGreaterThan(0);
        const labels = hubTargets().map(t => t.label);
        for (const scope of pageless) {
            expect(labels).not.toContain(`market-briefing:${scope.id}`);
        }
    });

    it('대상마다 무효화 태그가 있다 — 안 털면 페이지가 옛 null을 계속 렌더한다', () => {
        for (const target of hubTargets()) {
            expect(target.tag).toMatch(
                /^(market:briefing:|economy:briefing$|economy:calendar|market-news:digest:)/
            );
        }
    });

    /**
     * 프리웜이 터는 태그는 `peek*Static`이 **다는** 태그와 글자 하나까지 같아야 한다.
     * 프리웜이 태그를 따로 철자하면, 한쪽만 바뀌는 순간 무효화가 빗나가 ISR이 옛
     * `null`(플레이스홀더)을 TTL 내내 서빙한다. 그래서 엔티티 소유 빌더와 대조한다.
     */
    it('무효화 태그는 엔티티가 캐시에 다는 태그와 같다', () => {
        const expected = new Set<string>([
            ...Object.values(DASHBOARD_SCOPES)
                .filter(scope => scope.hasHubPage)
                .map(scope => marketBriefingCacheTag(scope)),
            MACRO_BRIEFING_CACHE_TAG,
            ...CALENDAR_COUNTRIES.map(country =>
                economyCalendarCacheTag(country)
            ),
            ...(
                Object.keys(CATEGORY_CONFIG) as Array<
                    keyof typeof CATEGORY_CONFIG
                >
            ).map(category => marketNewsDigestCacheTag(category)),
        ]);
        expect(new Set(hubTargets().map(t => t.tag))).toEqual(expected);
    });
});

describe('runHubPrewarm', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        allSucceed();
    });
    afterEach(() => {
        vi.restoreAllMocks();
        vi.useRealTimers();
    });

    it('전부 성공하면 대상 수만큼 생성하고 태그를 턴다', async () => {
        const result = await runHubPrewarm();

        expect(result.generated).toBe(hubTargets().length);
        expect(result.failed).toBe(0);
        expect(result.keyMismatch).toBe(0);
        // 경제 캘린더는 스스로 턴다(`selfInvalidating`) — 러너는 나머지만 턴다.
        expect(mocks.revalidateTag).toHaveBeenCalledTimes(
            hubTargets().filter(t => t.selfInvalidating !== true).length
        );
    });

    it('하나가 던져도 나머지는 계속 굽는다', async () => {
        mocks.runMacroBriefing.mockRejectedValue(new Error('provider down'));
        vi.spyOn(console, 'error').mockImplementation(() => {});

        const result = await runHubPrewarm();

        expect(result.failed).toBe(1);
        expect(result.generated).toBe(hubTargets().length - 1);
    });

    /**
     * 되읽기가 끝내 비면 키가 어긋났다는 신호다. 생성은 성공했으므로 예외도 없고
     * 화면도 멀쩡하다 — 이 카운터와 로그가 유일한 단서다.
     *
     * 단 **태그는 턴다.** 무효화는 멱등이고, core가 캐시 쓰기를 await하지 않으므로
     * 값이 실제로는 들어가 있을 수 있다. 안 털면 그 경우 페이지가 TTL 내내
     * 플레이스홀더로 남는다 — 이 기능이 고치려던 증상 그대로다.
     */
    it('되읽기가 끝내 비면 불일치로 세되 태그는 턴다', async () => {
        mocks.peekMacroBriefingCacheEntry.mockResolvedValue(null);
        const errorSpy = vi
            .spyOn(console, 'error')
            .mockImplementation(() => {});

        const result = await runHubPrewarm();

        expect(result.keyMismatch).toBe(1);
        expect(result.generated).toBe(hubTargets().length - 1);
        expect(errorSpy).toHaveBeenCalledWith(
            expect.stringContaining('[hub-prewarm] key mismatch')
        );
        expect(mocks.revalidateTag).toHaveBeenCalledWith(
            'economy:briefing',
            'max'
        );
    });

    /**
     * core의 `run*`은 캐시 쓰기를 await하지 않는다. 생성 직후의 첫 읽기가 아직
     * 착지하지 않은 SET과 경합해 `null`을 줄 수 있어, 몇 번 더 읽어 그 창을 덮는다.
     * 재시도가 없으면 정상 동작이 "불일치"로 오보된다.
     */
    it('첫 되읽기가 비어도 뒤이어 값이 보이면 성공으로 센다', async () => {
        mocks.peekMacroBriefingCacheEntry
            // ① 사전 peek(캐시 미스) ② 첫 되읽기(아직 안 착지한 SET과 경합)
            .mockResolvedValueOnce(null)
            .mockResolvedValueOnce(null)
            .mockResolvedValue(MACRO_ENTRY);
        // 실제 타이머로 두면 재시도 간격만큼 진짜로 대기한다. 가짜 타이머로 넘긴다.
        vi.useFakeTimers();

        const pending = runHubPrewarm();
        // 재시도 간격 전부를 덮는 여유값(간격 상수는 모듈 내부라 넉넉히 준다).
        await vi.advanceTimersByTimeAsync(5_000);
        const result = await pending;

        expect(result.keyMismatch).toBe(0);
        expect(result.generated).toBe(hubTargets().length);
    });

    /**
     * 단계 마감은 대상 **사이**에서만 검사된다 — 한 건이 멎으면 그것만으로는 못 막고,
     * 그 정지가 심볼 배치 예산과 Redis 락 보유 시간을 그대로 먹는다. 심볼 프리웜이
     * `UNIT_TIMEOUT_MS`를 둔 이유와 같아서 여기도 개별 상한을 둔다.
     */
    it('한 대상이 멎으면 유닛 타임아웃으로 끊고 나머지를 계속 굽는다', async () => {
        vi.useFakeTimers();
        mocks.runMacroBriefing.mockImplementation(() => new Promise(() => {}));
        const errorSpy = vi
            .spyOn(console, 'error')
            .mockImplementation(() => {});

        const pending = runHubPrewarm();
        await vi.advanceTimersByTimeAsync(HUB_UNIT_TIMEOUT_MS + 1_000);
        const result = await pending;

        expect(result.failed).toBe(1);
        expect(result.generated).toBe(hubTargets().length - 1);
        expect(errorSpy).toHaveBeenCalledWith(
            expect.stringContaining('[hub-prewarm] failed: macro-briefing'),
            expect.objectContaining({
                message: expect.stringContaining('unit timeout'),
            })
        );
    });

    it('마감을 넘기면 남은 대상을 건너뛴다 — 심볼 배치 예산을 지킨다', async () => {
        let t = 0;
        // 첫 두 번(시작 시각 + 첫 대상 판정)은 예산 안, 그 뒤로는 초과.
        const now = vi.fn(() => {
            t += 1;
            return t <= 2 ? 0 : HUB_DEADLINE_MS + 1;
        });

        const result = await runHubPrewarm(now);

        expect(result.skippedByDeadline).toBe(hubTargets().length - 1);
        expect(result.generated).toBe(1);
    });

    /**
     * 기사가 없는 카테고리는 다이제스트를 만들 수 없다. 그건 고장이 아니라 할 일이
     * 없는 것이라, 생성도 경보도 하지 않는다.
     */
    it('뉴스가 없는 카테고리는 생성이 아니라 noData로 세고 태그도 안 턴다', async () => {
        mocks.selectAggregateNewsItems.mockReturnValue([]);

        const result = await runHubPrewarm();

        expect(mocks.runMarketNewsDigest).not.toHaveBeenCalled();
        expect(result.failed).toBe(0);
        expect(result.keyMismatch).toBe(0);
        // "할 일 없음"을 generated에 합치면, getMarketNewsList가 버그로 빈 배열을
        // 주는 진짜 장애도 로그에 100% 성공으로 찍힌다.
        expect(result.noData).toBe(Object.keys(CATEGORY_CONFIG).length);
        expect(result.generated).toBe(
            hubTargets().length - Object.keys(CATEGORY_CONFIG).length
        );
        for (const category of Object.keys(CATEGORY_CONFIG)) {
            expect(mocks.revalidateTag).not.toHaveBeenCalledWith(
                `market-news:digest:${category}`,
                'max'
            );
        }
    });

    /**
     * 이 크론은 하룻밤 126번 돈다. core 캐시가 살아 있으면 `run*`은 즉시 캐시값을
     * 돌려주므로, 그때도 태그를 털면 데이터가 하나도 안 변했는데 무효화만 9 × 126회
     * 나간다 — 이 레포가 이미 겪은 ISR 과금 패턴이다(src/app/CLAUDE.md#AP-2).
     */
    it('이미 캐시에 있으면 생성도 무효화도 하지 않는다', async () => {
        mocks.peekBriefingCache.mockResolvedValue({ summary: 'x' });
        mocks.peekMacroBriefingCacheEntry.mockResolvedValue(MACRO_ENTRY);
        mocks.peekMarketNewsDigestCache.mockResolvedValue({
            currentDriverKo: 'z',
        });
        calendarUnchanged();

        const result = await runHubPrewarm();

        expect(result.alreadyFresh).toBe(hubTargets().length);
        expect(result.generated).toBe(0);
        expect(mocks.runBriefing).not.toHaveBeenCalled();
        expect(mocks.runMacroBriefing).not.toHaveBeenCalled();
        expect(mocks.runMarketNewsDigest).not.toHaveBeenCalled();
        expect(mocks.revalidateTag).not.toHaveBeenCalled();
    });

    /**
     * 캐시 키는 입력에서 파생된다. 액션이 쓰는 값과 하나라도 다르면 아무도 읽지 않는
     * 자리에 쓰게 되므로, 키 성분(`reasoning`·`modelId`·`locale`)을 고정한다.
     */
    it('다이제스트 생성이 액션과 같은 키 성분을 넘긴다', async () => {
        await runHubPrewarm();

        expect(mocks.runMarketNewsDigest).toHaveBeenCalledWith(
            expect.objectContaining({ reasoning: false, locale: 'ko' })
        );
    });

    it('다이제스트를 실제로 생성(done)했으면 방문자 쿨다운 폴백용 마지막 생성본을 남긴다', async () => {
        const digest = { currentDriverKo: 'fresh' };
        mocks.runMarketNewsDigest.mockResolvedValue({
            status: 'done',
            result: digest,
        });

        await runHubPrewarm();

        for (const category of Object.keys(CATEGORY_CONFIG)) {
            expect(mocks.writeLatestMarketNewsDigest).toHaveBeenCalledWith(
                category,
                'ko',
                digest
            );
        }
    });

    /**
     * core 캐시 키가 시세에서 파생되는 탓에, 프리웜이 쓴 값을 페이지가 나중에 같은 키로
     * 읽지 못한다(2026-09-18 실측: 15분 뒤 miss). 그래서 확인한 본문을 표면 단위 고정
     * 키에 한 벌 더 둔다 — 이게 없으면 /market·/economy는 계속 빈 채로 색인된다.
     */
    it('브리핑은 새로 구웠을 때 SSR seed를 쓴다', async () => {
        await runHubPrewarm();

        for (const scope of PAGE_SCOPES) {
            expect(mocks.writeHubSsrSeed).toHaveBeenCalledWith(
                marketBriefingSeedSurface(scope),
                { summary: 'x' }
            );
        }
        expect(mocks.writeHubSsrSeed).toHaveBeenCalledWith(
            MACRO_BRIEFING_SEED_SURFACE,
            MACRO_ENTRY
        );
    });

    it('이미 캐시에 있어도 seed는 갱신한다 — 값이 이미 손에 있다', async () => {
        mocks.peekBriefingCache.mockResolvedValue({ summary: 'x' });
        mocks.peekMacroBriefingCacheEntry.mockResolvedValue(MACRO_ENTRY);
        mocks.peekMarketNewsDigestCache.mockResolvedValue({
            currentDriverKo: 'z',
        });
        calendarUnchanged();

        const result = await runHubPrewarm();

        expect(result.alreadyFresh).toBe(hubTargets().length);
        // 시장 브리핑도 같은 분기를 탄다 — macro만 단언하면 그쪽 회귀를 놓친다.
        for (const scope of PAGE_SCOPES) {
            expect(mocks.writeHubSsrSeed).toHaveBeenCalledWith(
                marketBriefingSeedSurface(scope),
                { summary: 'x' }
            );
        }
        expect(mocks.writeHubSsrSeed).toHaveBeenCalledWith(
            MACRO_BRIEFING_SEED_SURFACE,
            MACRO_ENTRY
        );
    });

    /**
     * 다이제스트는 입력이 DB 행 목록이라 정적 peek이 같은 입력을 다시 만들어 키가 맞는다.
     * seed까지 두면 색인된 본문의 출처가 둘이 되어 진단이 어려워진다.
     */
    it('다이제스트에는 seed를 쓰지 않는다', async () => {
        await runHubPrewarm();

        const surfaces = mocks.writeHubSsrSeed.mock.calls.map(c => c[0]);
        expect(surfaces.some(x => String(x).includes('news-digest'))).toBe(
            false
        );
        expect(surfaces).toHaveLength(PAGE_SCOPES.length + 1);
    });

    /**
     * 프로바이더 폴백은 캐시 키 성분이 **아니지만**, 이 레포의 모든 프리웜·백필
     * 호출부가 켜 두는 값이다(core JSDoc도 "SEO prewarm"을 대상으로 명시). 지켜보는
     * 사람이 없어 수동 재시도가 불가능한 경로라, 빠지면 DeepSeek가 한 번 흔들릴 때
     * 그 카테고리 다이제스트만 조용히 비어 버린다.
     */
    it('다이제스트 생성에 프로바이더 폴백을 켠다', async () => {
        await runHubPrewarm();

        expect(mocks.runMarketNewsDigest).toHaveBeenCalledWith(
            expect.objectContaining({ providerFallback: true })
        );
    });
});

/**
 * 다이제스트 전에 그 카테고리 기사를 적재한다(ingest-before-read).
 *
 * 예전엔 이 단계가 DB만 읽어, 방문이 없는 카테고리(`forex`·`articles`)는 몇 주씩
 * 비었고 "다이제스트는 있는데 목록은 비어 있는" 화면도 나왔다.
 */
describe('runHubPrewarm — 뉴스 카테고리 적재', () => {
    const categories = Object.keys(CATEGORY_CONFIG);

    beforeEach(() => {
        vi.clearAllMocks();
        allSucceed();
    });
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('카테고리마다 다이제스트를 읽기 전에 상한을 걸어 적재한다', async () => {
        const order: string[] = [];
        mocks.ingestMarketNewsCategory.mockImplementation(async () => {
            order.push('ingest');
            return {
                status: 'ok',
                fetched: 1,
                changed: 1,
                analyzed: 1,
                pending: 0,
                enriched: 1,
            };
        });
        mocks.getMarketNewsList.mockImplementation(async () => {
            order.push('read');
            return [NEWS_ROW];
        });

        await runHubPrewarm();

        expect(mocks.ingestMarketNewsCategory).toHaveBeenCalledTimes(
            categories.length
        );
        for (const category of categories) {
            expect(mocks.ingestMarketNewsCategory).toHaveBeenCalledWith(
                category,
                expect.objectContaining({ analyzeLimit: 8 })
            );
        }
        // 카테고리마다 ingest → read 순서다.
        expect(order).toEqual(categories.flatMap(() => ['ingest', 'read']));
    });

    describe('market-pulse가 뉴스를 맡을 때', () => {
        const PULSE_OWNED = ['general', 'stock', 'crypto', 'forex'];

        beforeEach(() => {
            vi.stubEnv('MARKET_PULSE_ENABLED', 'true');
            vi.stubEnv('MARKET_PULSE_NEWS_ENABLED', 'true');
        });

        afterEach(() => vi.unstubAllEnvs());

        it('general·stock·crypto·forex 적재는 건너뛰고 나머지 카테고리만 적재한다', async () => {
            await runHubPrewarm();

            const ingested = mocks.ingestMarketNewsCategory.mock.calls.map(
                ([category]) => category
            );
            expect(ingested).toEqual(
                categories.filter(c => !PULSE_OWNED.includes(c))
            );
            expect(ingested).not.toHaveLength(0);
        });

        it('건너뛴 카테고리도 DB 기사로 다이제스트는 굽는다', async () => {
            const result = await runHubPrewarm();

            expect(mocks.runMarketNewsDigest).toHaveBeenCalledTimes(
                categories.length
            );
            expect(result.failed).toBe(0);
        });

        it('한국 이슈 단계가 켜지면 kr도 펄스가 맡아 여기서는 적재하지 않는다(이중 적재 금지)', async () => {
            vi.stubEnv('MARKET_ISSUES_ENABLED', 'true');
            vi.stubEnv('MARKET_ISSUES_KR_ENABLED', 'true');

            await runHubPrewarm();

            const ingested = mocks.ingestMarketNewsCategory.mock.calls.map(
                ([category]) => category
            );
            expect(ingested).not.toContain('kr');
            expect(ingested).toEqual(
                categories.filter(c => ![...PULSE_OWNED, 'kr'].includes(c))
            );
        });

        it('한국 단계가 켜져도 펄스 뉴스 스위치가 꺼지면 kr을 여기서 적재한다', async () => {
            vi.stubEnv('MARKET_ISSUES_ENABLED', 'true');
            vi.stubEnv('MARKET_ISSUES_KR_ENABLED', 'true');
            vi.stubEnv('MARKET_PULSE_NEWS_ENABLED', 'false');

            await runHubPrewarm();

            expect(
                mocks.ingestMarketNewsCategory.mock.calls.map(
                    ([category]) => category
                )
            ).toContain('kr');
        });

        it('한국 이슈 스위치만 켜지고 미국 이슈 단계가 꺼져 있으면 kr은 계속 여기서 적재한다', async () => {
            vi.stubEnv('MARKET_ISSUES_KR_ENABLED', 'true');

            await runHubPrewarm();

            expect(
                mocks.ingestMarketNewsCategory.mock.calls.map(
                    ([category]) => category
                )
            ).toContain('kr');
        });

        it('아무 스위치도 설정하지 않으면(기본) 미국 뉴스 카테고리를 포함해 모두 여기서 적재한다', async () => {
            vi.unstubAllEnvs();

            await runHubPrewarm();

            const ingested = mocks.ingestMarketNewsCategory.mock.calls.map(
                ([category]) => category
            );
            expect(ingested).toEqual(categories);
            for (const category of PULSE_OWNED) {
                expect(ingested).toContain(category);
            }
        });

        it('본체만 켜고 뉴스 스위치는 설정하지 않으면 모든 카테고리를 여기서 적재한다', async () => {
            vi.stubEnv('MARKET_PULSE_NEWS_ENABLED', undefined);

            await runHubPrewarm();

            expect(mocks.ingestMarketNewsCategory).toHaveBeenCalledTimes(
                categories.length
            );
        });

        it('뉴스 스위치만 꺼지면 모든 카테고리를 여기서 적재한다', async () => {
            vi.stubEnv('MARKET_PULSE_NEWS_ENABLED', 'false');

            await runHubPrewarm();

            expect(mocks.ingestMarketNewsCategory).toHaveBeenCalledTimes(
                categories.length
            );
        });

        it('펄스 전체 스위치가 꺼지면 펄스가 안 돌므로 모든 카테고리를 여기서 적재한다', async () => {
            vi.stubEnv('MARKET_PULSE_ENABLED', 'false');

            await runHubPrewarm();

            expect(mocks.ingestMarketNewsCategory).toHaveBeenCalledTimes(
                categories.length
            );
        });
    });

    it('적재가 끝나고 백로그가 없으면(ok, pending 0) 3시간 간격 플래그를 세운다', async () => {
        await runHubPrewarm();

        expect(mocks.markCronIngested).toHaveBeenCalledTimes(categories.length);
        expect(mocks.markCronIngested).toHaveBeenCalledWith(
            CATEGORY_CONFIG.forex.sentinel
        );
    });

    it('보강 백로그가 남고 다이제스트에 쓸 만큼 보강되지도 않았으면 플래그를 세우지 않는다', async () => {
        mocks.ingestMarketNewsCategory.mockResolvedValue({
            status: 'ok',
            fetched: 50,
            changed: 50,
            analyzed: 8,
            pending: 42,
            enriched: 8,
        });

        await runHubPrewarm();

        expect(mocks.markCronIngested).not.toHaveBeenCalled();
    });

    /**
     * 2026-10-01 운영 실측: `stock`·`crypto`는 10분마다 새 기사가 10~50건 들어와 `pending`이
     * 0이 되는 순간이 없었다. `pending === 0`만 조건이면 3시간 간격이 영원히 안 걸려
     * 10분마다 재적재·다이제스트 재생성이 돈다.
     */
    it('백로그가 남아도 다이제스트에 쓸 만큼(25건) 보강됐으면 플래그를 세운다 — 빠른 피드', async () => {
        mocks.ingestMarketNewsCategory.mockResolvedValue({
            status: 'ok',
            fetched: 50,
            changed: 40,
            analyzed: 8,
            pending: 34,
            enriched: 25,
        });

        await runHubPrewarm();

        expect(mocks.markCronIngested).toHaveBeenCalledTimes(categories.length);
    });

    it('보강 수가 기준에 1건 모자라면(24건) 아직 세우지 않는다', async () => {
        mocks.ingestMarketNewsCategory.mockResolvedValue({
            status: 'ok',
            fetched: 50,
            changed: 40,
            analyzed: 8,
            pending: 10,
            enriched: 24,
        });

        await runHubPrewarm();

        expect(mocks.markCronIngested).not.toHaveBeenCalled();
    });

    it('간격 안에 이미 적재했으면 적재를 건너뛰고 다이제스트만 굽는다', async () => {
        mocks.isCronIngestedRecently.mockResolvedValue(true);

        const result = await runHubPrewarm();

        expect(mocks.ingestMarketNewsCategory).not.toHaveBeenCalled();
        expect(mocks.runMarketNewsDigest).toHaveBeenCalledTimes(
            categories.length
        );
        expect(result.failed).toBe(0);
    });

    it.each(['fetch-failed', 'write-failed', 'recently-fetched'] as const)(
        '%s면 간격 플래그를 세우지 않는다 — 실패 하나가 3시간 공백이 되지 않게',
        async status => {
            mocks.ingestMarketNewsCategory.mockResolvedValue({ status });

            await runHubPrewarm();

            expect(mocks.markCronIngested).not.toHaveBeenCalled();
        }
    );

    it('적재가 던져도 다이제스트는 DB 기사로 계속 굽는다(fail-open)', async () => {
        mocks.ingestMarketNewsCategory.mockRejectedValue(new Error('db down'));
        vi.spyOn(console, 'error').mockImplementation(() => undefined);

        const result = await runHubPrewarm();

        expect(mocks.runMarketNewsDigest).toHaveBeenCalledTimes(
            categories.length
        );
        expect(mocks.markCronIngested).not.toHaveBeenCalled();
        expect(result.failed).toBe(0);
    });
});

/**
 * 경제 캘린더(적재 → 분석 → 지표명 번역)는 예전에 방문자 브라우저만 돌렸다.
 * 크론이 대신 굽되, 각 단계는 앞 단계 실패와 무관하게 진행해야 한다(fail-open).
 */
describe('runHubPrewarm — 경제 캘린더', () => {
    const calendarLabels = CALENDAR_COUNTRIES.map(c => `economy-calendar:${c}`);

    beforeEach(() => {
        vi.clearAllMocks();
        allSucceed();
    });
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('거시 브리핑 뒤, 뉴스 다이제스트 앞에 국가별로 놓인다', () => {
        const labels = hubTargets().map(t => t.label);
        const macroIdx = labels.indexOf('macro-briefing');

        expect(labels.slice(macroIdx + 1, macroIdx + 3)).toEqual(
            calendarLabels
        );
        expect(labels[macroIdx + 3]).toMatch(/^news-digest:/);
    });

    it('국가별 태그는 엔티티 빌더와 같다', () => {
        const tags = hubTargets()
            .filter(t => t.label.startsWith('economy-calendar:'))
            .map(t => t.tag);

        expect(tags).toEqual(
            CALENDAR_COUNTRIES.map(c => economyCalendarCacheTag(c))
        );
    });

    it('적재 → 분석(상한 4) → 번역(상한 1) 순서로 국가마다 호출한다 — 유닛 45초 예산', async () => {
        const order: string[] = [];
        mocks.ingestEconomicCalendar.mockImplementation(async (c: string) => {
            order.push(`ingest:${c}`);
            return { status: 'ok', changed: 0 };
        });
        mocks.analyzeEconomicEvents.mockImplementation(async (c: string) => {
            order.push(`analyze:${c}`);
            return { status: 'ok', persisted: 0, pending: 0 };
        });
        mocks.translateUnresolvedCalendarIndicators.mockImplementation(
            async (c: string) => {
                order.push(`translate:${c}`);
                return 0;
            }
        );

        await runHubPrewarm();

        expect(order).toEqual(
            CALENDAR_COUNTRIES.flatMap(c => [
                `ingest:${c}`,
                `analyze:${c}`,
                `translate:${c}`,
            ])
        );
        for (const country of CALENDAR_COUNTRIES) {
            expect(mocks.ingestEconomicCalendar).toHaveBeenCalledWith(
                country,
                `hub-prewarm:economy-calendar:${country}`
            );
            expect(mocks.analyzeEconomicEvents).toHaveBeenCalledWith(country, {
                limit: 4,
                logLabel: `hub-prewarm:economy-calendar:${country}`,
            });
            expect(
                mocks.translateUnresolvedCalendarIndicators
            ).toHaveBeenCalledWith(country, {
                limit: 1,
                logLabel: `hub-prewarm:economy-calendar:${country}`,
            });
        }
    });

    it('아무것도 안 바뀌면 alreadyFresh이고 태그를 안 턴다', async () => {
        mocks.ingestEconomicCalendar.mockResolvedValue({
            status: 'ok',
            changed: 0,
        });
        mocks.analyzeEconomicEvents.mockResolvedValue({
            status: 'ok',
            persisted: 0,
            pending: 0,
        });
        mocks.translateUnresolvedCalendarIndicators.mockResolvedValue(0);
        const calendarTags = CALENDAR_COUNTRIES.map(c =>
            economyCalendarCacheTag(c)
        );

        const result = await runHubPrewarm();

        expect(result.alreadyFresh).toBe(CALENDAR_COUNTRIES.length);
        for (const tag of calendarTags) {
            expect(mocks.revalidateTag).not.toHaveBeenCalledWith(tag, 'max');
        }
    });

    it.each([
        [
            'ingest.changed > 0',
            { status: 'ok', changed: 2 },
            { status: 'ok', persisted: 0, pending: 0 },
            0,
        ],
        [
            'analyzed.persisted > 0',
            { status: 'recently-fetched' },
            { status: 'ok', persisted: 1, pending: 0 },
            0,
        ],
        [
            'translated > 0',
            { status: 'fetch-failed' },
            { status: 'recently-run' },
            2,
        ],
    ])(
        '%s면 generated로 세되 러너는 태그를 다시 털지 않는다(대상이 스스로 턴다)',
        async (_n, ingest, analyze, tr) => {
            mocks.ingestEconomicCalendar.mockResolvedValue(ingest);
            mocks.analyzeEconomicEvents.mockResolvedValue(analyze);
            mocks.translateUnresolvedCalendarIndicators.mockResolvedValue(tr);

            const result = await runHubPrewarm();

            expect(result.generated).toBe(hubTargets().length);
            for (const country of CALENDAR_COUNTRIES) {
                const tag = economyCalendarCacheTag(country);
                expect(mocks.revalidateTag).not.toHaveBeenCalledWith(
                    tag,
                    'max'
                );
                // 이 태그엔 SSR miss 표시가 없다 — getdel도 하지 않는다.
                expect(mocks.consumeSsrMiss).not.toHaveBeenCalledWith(tag);
            }
        }
    );

    it('적재가 던져도 분석·번역은 계속 돈다(fail-open)', async () => {
        mocks.ingestEconomicCalendar.mockRejectedValue(new Error('fmp down'));
        mocks.analyzeEconomicEvents.mockResolvedValue({
            status: 'ok',
            persisted: 0,
            pending: 0,
        });
        mocks.translateUnresolvedCalendarIndicators.mockResolvedValue(0);
        vi.spyOn(console, 'error').mockImplementation(() => undefined);

        const result = await runHubPrewarm();

        expect(mocks.analyzeEconomicEvents).toHaveBeenCalledTimes(
            CALENDAR_COUNTRIES.length
        );
        expect(
            mocks.translateUnresolvedCalendarIndicators
        ).toHaveBeenCalledTimes(CALENDAR_COUNTRIES.length);
        expect(result.failed).toBe(0);
        expect(result.alreadyFresh).toBe(CALENDAR_COUNTRIES.length);
    });

    it('분석·번역이 던져도 대상은 실패로 세지 않는다', async () => {
        mocks.analyzeEconomicEvents.mockRejectedValue(new Error('llm down'));
        mocks.translateUnresolvedCalendarIndicators.mockRejectedValue(
            new Error('llm down')
        );
        mocks.ingestEconomicCalendar.mockResolvedValue({
            status: 'ok',
            changed: 0,
        });
        vi.spyOn(console, 'error').mockImplementation(() => undefined);

        const result = await runHubPrewarm();

        expect(result.failed).toBe(0);
        expect(result.alreadyFresh).toBe(CALENDAR_COUNTRIES.length);
    });
});

/**
 * SSR이 빈 값으로 렌더됐다는 표시(`markSsrMiss`)를 크론이 소비한다. 표시가 있을
 * 때만 한 번 털어야 한다 — 무조건 털면 ISR 쓰기가 tick마다 나간다.
 */
describe('runHubPrewarm — SSR miss 표시', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        allSucceed();
    });

    function alreadyFreshAll(): void {
        mocks.peekBriefingCache.mockResolvedValue({ summary: 'x' });
        mocks.peekMacroBriefingCacheEntry.mockResolvedValue(MACRO_ENTRY);
        mocks.peekMarketNewsDigestCache.mockResolvedValue({
            currentDriverKo: 'z',
        });
        mocks.ingestEconomicCalendar.mockResolvedValue({
            status: 'ok',
            changed: 0,
        });
        mocks.analyzeEconomicEvents.mockResolvedValue({
            status: 'ok',
            persisted: 0,
            pending: 0,
        });
        mocks.translateUnresolvedCalendarIndicators.mockResolvedValue(0);
    }

    it('alreadyFresh + 표시 있음이면 그 태그를 턴다', async () => {
        alreadyFreshAll();
        mocks.consumeSsrMiss.mockImplementation(
            async (tag: string) => tag === MACRO_BRIEFING_CACHE_TAG
        );

        await runHubPrewarm();

        expect(mocks.revalidateTag).toHaveBeenCalledTimes(1);
        expect(mocks.revalidateTag).toHaveBeenCalledWith(
            MACRO_BRIEFING_CACHE_TAG,
            'max'
        );
    });

    it('alreadyFresh + 표시 없음이면 털지 않는다', async () => {
        alreadyFreshAll();

        await runHubPrewarm();

        expect(mocks.consumeSsrMiss).toHaveBeenCalledWith(
            MACRO_BRIEFING_CACHE_TAG
        );
        expect(mocks.revalidateTag).not.toHaveBeenCalled();
    });

    it('generated면 털고 나서 표시를 소비해 다음 tick의 중복 무효화를 막는다', async () => {
        await runHubPrewarm();

        for (const target of hubTargets().filter(
            t => t.selfInvalidating !== true
        )) {
            expect(mocks.consumeSsrMiss).toHaveBeenCalledWith(target.tag);
        }
    });

    it('거시 대상은 스냅샷이 완전하고 표시가 있을 때만 economy:snapshot을 턴다', async () => {
        alreadyFreshAll();
        mocks.consumeSsrMiss.mockImplementation(
            async (tag: string) => tag === ECONOMY_SNAPSHOT_CACHE_TAG
        );

        await runHubPrewarm();

        expect(mocks.revalidateTag).toHaveBeenCalledWith(
            ECONOMY_SNAPSHOT_CACHE_TAG,
            'max'
        );
    });

    it('스냅샷이 미달이면 표시를 소비하지도 털지도 않는다', async () => {
        alreadyFreshAll();
        mocks.shouldCacheEconomySnapshot.mockReturnValue(false);
        mocks.consumeSsrMiss.mockResolvedValue(true);

        await runHubPrewarm();

        expect(mocks.consumeSsrMiss).not.toHaveBeenCalledWith(
            ECONOMY_SNAPSHOT_CACHE_TAG
        );
        expect(mocks.revalidateTag).not.toHaveBeenCalledWith(
            ECONOMY_SNAPSHOT_CACHE_TAG,
            'max'
        );
    });

    it('스냅샷이 완전해도 표시가 없으면 economy:snapshot을 털지 않는다', async () => {
        alreadyFreshAll();

        await runHubPrewarm();

        expect(mocks.consumeSsrMiss).toHaveBeenCalledWith(
            ECONOMY_SNAPSHOT_CACHE_TAG
        );
        expect(mocks.revalidateTag).not.toHaveBeenCalledWith(
            ECONOMY_SNAPSHOT_CACHE_TAG,
            'max'
        );
    });
});

/**
 * 시장 기대 맥락(`ANALYSIS_MARKET_CONTEXT_ENABLED`)은 core 캐시 키에 접힌다. run과 peek가 다른 값을 받으면 프리웜이 쓴 키를
 * 아무도 읽지 못한다 — 화면은 정상이고 LLM 호출량으로만 드러나서 같은 객체를 받는지를 고정한다.
 */
describe('runHubPrewarm — 브리핑 시장 기대 맥락 run/peek 일치', () => {
    const OPTION = { marketContext: { events: [] } };

    beforeEach(() => {
        vi.clearAllMocks();
        allSucceed();
        mocks.resolveBriefingMarketContext.mockResolvedValue(OPTION);
    });

    it('시장 브리핑의 peek와 run이 같은 맥락 객체를 받는다', async () => {
        await runHubPrewarm();

        expect(mocks.runBriefing).toHaveBeenCalled();
        for (const call of mocks.runBriefing.mock.calls) {
            expect(call[2]).toBe(OPTION);
        }
        for (const call of mocks.peekBriefingCache.mock.calls) {
            expect(call[3]).toBe(OPTION);
        }
    });

    it('거시 브리핑의 peek와 run이 같은 맥락 객체를 받는다', async () => {
        await runHubPrewarm();

        expect(mocks.runMacroBriefing).toHaveBeenCalled();
        expect(mocks.runMacroBriefing.mock.lastCall?.[1]).toBe(OPTION);
        for (const call of mocks.peekMacroBriefingCacheEntry.mock.calls) {
            expect(call[2]).toBe(OPTION);
        }
    });
});

/**
 * 시장 브리핑 쿨다운 — 크론 생성은 시장별 시간당 한 번.
 *
 * 브리핑 캐시 키가 시세에서 파생돼 장중엔 tick마다 갈리고, 예전엔 5분마다 새로 구웠다.
 */
describe('runHubPrewarm — 시장 브리핑 쿨다운', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        allSucceed();
    });
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('굽는 동안 시장별 자리가 생성 중이고, 끝나면 1시간 쿨다운이다 — 방문자와 같은 키', async () => {
        const during: unknown[] = [];
        mocks.runBriefing.mockImplementation(async () => {
            during.push(
                slotRedis.stateOf(
                    briefingSlotKey(defined(PAGE_SCOPES[during.length]).id)
                )
            );
            return { briefing: { summary: 'x' } };
        });

        await runHubPrewarm();

        expect(during).toEqual(PAGE_SCOPES.map(() => 'generating'));
        for (const scope of PAGE_SCOPES) {
            expect(slotRedis.stateOf(briefingSlotKey(scope.id))).toBe(
                'cooldown'
            );
        }
    });

    it('생성(runBriefing)이 실패하면 슬롯을 대기로 바꾼다', async () => {
        mocks.runBriefing.mockRejectedValue(new Error('llm down'));
        // 실패한 run도 `fillsAfterRun`이 "채워짐"으로 세므로, peek를 늘 비워
        // 시장마다 생성 경로를 타게 한다.
        mocks.peekBriefingCache.mockResolvedValue(null);
        vi.spyOn(console, 'error').mockImplementation(() => undefined);

        await runHubPrewarm();

        for (const scope of PAGE_SCOPES) {
            expect(slotRedis.stateOf(briefingSlotKey(scope.id))).toBe(
                'backoff'
            );
        }
    });

    it('실제로 생성(done)했으면 방문자 쿨다운 폴백용 마지막 생성본을 시장별로 남긴다', async () => {
        const done = {
            status: 'done',
            briefing: { summary: 'fresh' },
            generatedAt: '2026-10-06T14:00:00Z',
        };
        mocks.runBriefing.mockResolvedValue(done);
        mocks.peekBriefingCache.mockImplementation(
            fillsAfterRun(mocks.runBriefing, done.briefing)
        );

        await runHubPrewarm();

        for (const scope of PAGE_SCOPES) {
            expect(mocks.writeLatestMarketBriefing).toHaveBeenCalledWith(
                scope,
                { briefing: done.briefing, generatedAt: done.generatedAt }
            );
        }
    });

    it('runBriefing이 cached를 돌려주면(생성 아님) 마지막 생성본을 덮어쓰지 않는다', async () => {
        mocks.runBriefing.mockResolvedValue({
            status: 'cached',
            briefing: { summary: 'old' },
            generatedAt: '2026-10-06T13:00:00Z',
        });

        await runHubPrewarm();

        expect(mocks.writeLatestMarketBriefing).not.toHaveBeenCalled();
    });

    it('쿨다운 중이면 굽지 않고 cooldown으로 센다 — 표시도 태그도 건드리지 않는다', async () => {
        coolDown(PAGE_SCOPES.map(scope => briefingSlotKey(scope.id)));

        mocks.consumeSsrMiss.mockResolvedValue(true);

        const result = await runHubPrewarm();

        expect(result.skippedByCooldown).toBe(PAGE_SCOPES.length);
        expect(mocks.runBriefing).not.toHaveBeenCalled();
        // 값이 있는지 모르므로 SSR miss 표시를 소비하거나 태그를 털지 않는다 —
        // 털면 페이지가 다시 null로 렌더되며 tick당 쓰기 루프가 된다.
        for (const scope of PAGE_SCOPES) {
            const tag = marketBriefingCacheTag(scope);
            expect(mocks.consumeSsrMiss).not.toHaveBeenCalledWith(tag);
            expect(mocks.revalidateTag).not.toHaveBeenCalledWith(tag, 'max');
        }
        // 거시 브리핑은 쿨다운과 무관하게 그대로 굽는다.
        expect(mocks.runMacroBriefing).toHaveBeenCalledTimes(1);
    });

    it('캐시 HIT이면 슬롯을 잡지 않는다 — seed만 갱신한다', async () => {
        mocks.peekBriefingCache.mockResolvedValue({ summary: 'x' });

        await runHubPrewarm();

        expect(mocks.runBriefing).not.toHaveBeenCalled();
        expect(slotRedis.stateOf(briefingSlotKey('us'))).toBeNull();
    });

    it('되읽기에 실패해도(keyMismatch) 슬롯은 돌려주지 않는다 — LLM 비용은 이미 나갔다', async () => {
        mocks.peekBriefingCache.mockResolvedValue(null);
        vi.spyOn(console, 'error').mockImplementation(() => undefined);

        await runHubPrewarm();

        expect(slotRedis.stateOf(briefingSlotKey('us'))).toBe('cooldown');
    });
});

/**
 * 뉴스 다이제스트 쿨다운 — 방문자 경로와 같은 카테고리 × 로케일 슬롯.
 *
 * 다이제스트 캐시 키는 상위 기사 구성에서 파생돼, 5분 tick 사이에 기사가 바뀌면 새 키가 된다.
 */
describe('runHubPrewarm — 뉴스 다이제스트 쿨다운', () => {
    const CATEGORIES = Object.keys(CATEGORY_CONFIG);

    beforeEach(() => {
        vi.clearAllMocks();
        allSucceed();
    });

    afterEach(() => {
        vi.restoreAllMocks();
        vi.useRealTimers();
    });

    it('같은 시간 안에 두 번 돌면 기사 구성이 바뀌어도 카테고리마다 한 번만 만든다', async () => {
        await runHubPrewarm();
        // 상위 기사가 바뀌어 두 번째 tick의 캐시 키는 모두 miss다(`fillsAfterRun`은 생성마다 한 번만 채운다).
        mocks.selectAggregateNewsItems.mockReturnValue([{ id: 'n2' }]);
        const second = await runHubPrewarm();

        expect(mocks.runMarketNewsDigest).toHaveBeenCalledTimes(
            CATEGORIES.length
        );
        // 같은 시간의 시장 브리핑도 함께 쿨다운이다.
        expect(second.skippedByCooldown).toBe(
            CATEGORIES.length + PAGE_SCOPES.length
        );
    });

    it.each([
        ['miss_no_trigger', null],
        ['no_news', null],
        ['cached', 'cooldown'],
        ['done', 'cooldown'],
    ])(
        '되읽기가 비어도, 결과가 %s면 카테고리마다 슬롯은 %s다',
        async (status, slot) => {
            vi.spyOn(console, 'error').mockImplementation(() => undefined);
            mocks.peekMarketNewsDigestCache.mockResolvedValue(null);
            mocks.runMarketNewsDigest.mockResolvedValue({
                status,
                result: { currentDriverKo: 'z', keyEventsKo: [] },
            });

            // 되읽기 재시도의 대기를 실제로 기다리지 않는다(유닛 상한 45초보다는 짧게 감는다).
            vi.useFakeTimers();
            const running = runHubPrewarm();
            await vi.advanceTimersByTimeAsync(10_000);
            vi.useRealTimers();
            const result = await running;

            expect(result.keyMismatch).toBe(CATEGORIES.length);
            expect(
                CATEGORIES.map(c => slotRedis.stateOf(digestSlotKey(c)))
            ).toEqual(CATEGORIES.map(() => slot));
        }
    );

    it('쿨다운 중이고 저장된 글도 없으면 SSR miss 표시도 태그도 건드리지 않는다', async () => {
        coolDown(CATEGORIES.map(digestSlotKey));
        mocks.consumeSsrMiss.mockResolvedValue(true);

        await runHubPrewarm();

        expect(mocks.runMarketNewsDigest).not.toHaveBeenCalled();
        for (const category of Object.keys(CATEGORY_CONFIG)) {
            const tag = `market-news:digest:${category}`;
            expect(mocks.consumeSsrMiss).not.toHaveBeenCalledWith(tag);
            expect(mocks.revalidateTag).not.toHaveBeenCalledWith(tag, 'max');
        }
    });

    describe('쿨다운 중이고 저장된 글이 있으면', () => {
        const SAVED = { currentDriverKo: '방문자가 만든 글', keyEventsKo: [] };
        const purgedDigestTags = () =>
            mocks.revalidateTag.mock.calls
                .map(([tag]) => String(tag))
                .filter(tag => tag.startsWith('market-news:digest:'));
        const ALL_TAGS = CATEGORIES.map(
            category => `market-news:digest:${category}`
        );

        beforeEach(() => {
            coolDown(CATEGORIES.map(digestSlotKey));
            mocks.readLatestDigest.mockResolvedValue({
                digest: SAVED,
                generatedAt: '2026-12-09T21:05:00.000Z',
            });
        });

        it('그 본문으로 RSS 스탬프를 남기고, 처음 보는 본문이면 태그를 털고 바뀐 URL로 알린다', async () => {
            mocks.recordHubContentStamp.mockResolvedValue(true);

            const result = await runHubPrewarm();

            expect(result.skippedByCooldown).toBe(CATEGORIES.length);
            expect(mocks.recordHubContentStamp).toHaveBeenCalledWith(
                rssNewsSurface('kr'),
                SAVED,
                expect.any(Date)
            );
            expect(purgedDigestTags()).toEqual(ALL_TAGS);
            expect(result.changedUrls).toContain(`${SITE_URL}/news/kr`);
        });

        it.each([
            ['있으면 태그를 턴다', true],
            ['없으면 털지 않는다', false],
        ])(
            '이미 본 본문이면, 비어 있는 채로 렌더된 표시가 %s',
            async (_label, marked) => {
                mocks.recordHubContentStamp.mockResolvedValue(false);
                mocks.consumeSsrMiss.mockResolvedValue(marked);

                const result = await runHubPrewarm();

                expect(purgedDigestTags()).toEqual(marked ? ALL_TAGS : []);
                expect(result.changedUrls).not.toContain(`${SITE_URL}/news/kr`);
            }
        );
    });

    it('본문이 빈 결과는 실패로 세고, 마지막 생성본으로 남기지 않고 대기로 정리한다', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        mocks.runMarketNewsDigest.mockResolvedValue({
            status: 'done',
            result: { currentDriverKo: '', keyEventsKo: [] },
        });
        mocks.peekMarketNewsDigestCache.mockResolvedValue(null);

        const result = await runHubPrewarm();

        expect(result.failed).toBe(CATEGORIES.length);
        expect(mocks.writeLatestMarketNewsDigest).not.toHaveBeenCalled();
        expect(
            CATEGORIES.map(c => slotRedis.stateOf(digestSlotKey(c)))
        ).toEqual(CATEGORIES.map(() => 'backoff'));
    });

    it('대기 중에 캐시에 남은 빈 결과는 쿨다운과 따로 세고 로그를 남기며, 다시 만들지 않는다', async () => {
        const errorSpy = vi
            .spyOn(console, 'error')
            .mockImplementation(() => undefined);
        for (const category of CATEGORIES) {
            slotRedis.seed(digestSlotKey(category), 'backoff', 720);
        }
        mocks.peekMarketNewsDigestCache.mockResolvedValue({
            currentDriverKo: '',
            keyEventsKo: [],
        });

        const result = await runHubPrewarm();

        expect(result).toMatchObject({
            emptyBody: CATEGORIES.length,
            skippedByCooldown: 0,
            failed: 0,
        });
        expect(errorSpy.mock.calls).toEqual(
            CATEGORIES.map(category => [
                `[hub-prewarm] cached digest has no body: news-digest:${category}`,
            ])
        );
        expect(mocks.runMarketNewsDigest).not.toHaveBeenCalled();
    });

    it('캐시 HIT이면 슬롯을 잡지 않는다', async () => {
        mocks.peekMarketNewsDigestCache.mockResolvedValue({
            currentDriverKo: 'z',
        });

        await runHubPrewarm();

        expect(slotRedis.stateOf(digestSlotKey('general'))).toBeNull();
    });

    it('생성이 실패하면 슬롯을 대기로 바꾸고 실패로 센다', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        mocks.runMarketNewsDigest.mockRejectedValue(new Error('llm down'));
        mocks.peekMarketNewsDigestCache.mockResolvedValue(null);

        const result = await runHubPrewarm();

        expect(result.failed).toBe(CATEGORIES.length);
        for (const category of CATEGORIES) {
            expect(slotRedis.stateOf(digestSlotKey(category))).toBe('backoff');
        }
    });
});

/**
 * 모델의 답을 쓸 수 없을 때 — 시계를 옮기며 5분 tick을 이어 부른다.
 * core의 캐시는 대상별 맵으로 흉내 낸다(빈 결과도 저장하고, `force`가 없으면 그 값을 돌려준다).
 */
describe('runHubPrewarm — 쓸 수 없는 답 뒤의 대기', () => {
    const CATEGORIES = Object.keys(CATEGORY_CONFIG);
    const EMPTY_DIGEST = { currentDriverKo: '', keyEventsKo: [] };
    const GOOD_DIGEST = { currentDriverKo: '새 글', keyEventsKo: [] };
    const GENERATED_AT = '2026-12-15T02:00:00.000Z';
    const START = Date.parse(GENERATED_AT);

    const digestKey = ({ news }: { news: unknown }) => JSON.stringify(news);

    /** `minute`분에 tick을 한 번 돌린다. 되읽기 재시도의 대기는 시각을 바꾸지 않고 넘긴다. */
    const tickAt = async (minute: number) => {
        vi.setSystemTime(START + minute * 60_000);
        return runHubPrewarm();
    };

    beforeEach(() => {
        vi.clearAllMocks();
        allSucceed();
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    describe('뉴스 다이제스트', () => {
        /** 모델의 답. 테스트가 바꾼다. */
        let answer: unknown = EMPTY_DIGEST;
        const cache = new Map<string, unknown>();

        beforeEach(() => {
            answer = EMPTY_DIGEST;
            cache.clear();
            const keyOf = (o: { category: string; news: unknown }) =>
                `${o.category}:${digestKey(o)}`;
            mocks.peekMarketNewsDigestCache.mockImplementation(
                async o => cache.get(keyOf(o)) ?? null
            );
            mocks.runMarketNewsDigest.mockImplementation(async o => {
                const hit = cache.get(keyOf(o));
                if (hit !== undefined && o.force !== true)
                    return { status: 'cached', result: hit };
                cache.set(keyOf(o), answer);
                return { status: 'done', result: answer };
            });
        });

        it('기사 묶음이 같으면 대기 동안 그대로 두고, 끝나면 같은 키를 강제로 다시 만든다', async () => {
            const first = await tickAt(0);
            const waiting = [await tickAt(5), await tickAt(10)];
            answer = GOOD_DIGEST;
            const retried = await tickAt(15);

            expect(first.failed).toBe(CATEGORIES.length);
            expect(waiting.map(r => r.emptyBody)).toEqual([
                CATEGORIES.length,
                CATEGORIES.length,
            ]);
            expect(mocks.runMarketNewsDigest).toHaveBeenCalledTimes(
                CATEGORIES.length * 2
            );
            expect(
                mocks.runMarketNewsDigest.mock.calls.map(([o]) => o.force)
            ).toEqual([
                ...CATEGORIES.map(() => undefined),
                ...CATEGORIES.map(() => true),
            ]);
            expect(retried).toMatchObject({ failed: 0, emptyBody: 0 });
            expect(mocks.writeLatestMarketNewsDigest).toHaveBeenCalledWith(
                'general',
                'ko',
                GOOD_DIGEST
            );
        });

        it('기사 묶음이 바뀌어도 대기 동안은 만들지 않는다', async () => {
            await tickAt(0);
            mocks.selectAggregateNewsItems.mockReturnValue([{ id: 'n2' }]);
            const waiting = await tickAt(10);

            // 첫 tick에 성공한 시장 브리핑도 1시간 쿨다운 중이다.
            expect(waiting.skippedByCooldown).toBe(
                CATEGORIES.length + PAGE_SCOPES.length
            );
            expect(mocks.runMarketNewsDigest).toHaveBeenCalledTimes(
                CATEGORIES.length
            );

            await tickAt(15);
            // 새 키에는 빈 캐시가 없어 강제하지 않는다.
            expect(
                mocks.runMarketNewsDigest.mock.lastCall?.[0]
            ).not.toHaveProperty('force');
        });

        it('대기 뒤 좋은 결과가 나오면 대기가 사라지고 보통의 1시간 쿨다운이 선다', async () => {
            await tickAt(0);
            answer = GOOD_DIGEST;
            await tickAt(15);

            expect(slotRedis.stateOf(digestSlotKey('general'))).toBe(
                'cooldown'
            );
            expect(slotRedis.secondsLeft(digestSlotKey('general'))).toBe(3600);
            expect((await tickAt(20)).emptyBody).toBe(0);
        });

        it('강제로 다시 만든 직후 되읽기가 아직 옛 빈 값이면 생성으로 세지 않는다', async () => {
            await tickAt(0);
            mocks.peekMarketNewsDigestCache.mockResolvedValue(EMPTY_DIGEST);
            mocks.runMarketNewsDigest.mockResolvedValue({
                status: 'done',
                result: GOOD_DIGEST,
            });
            vi.useRealTimers();
            vi.useFakeTimers();
            vi.setSystemTime(START + 15 * 60_000);
            const running = runHubPrewarm();
            await vi.advanceTimersByTimeAsync(20_000);

            expect((await running).keyMismatch).toBe(CATEGORIES.length);
        });
    });

    describe.each([
        ['해석 실패', () => Promise.reject(new SyntaxError('bad json'))],
        [
            '빈 요약',
            () =>
                Promise.resolve({
                    status: 'done',
                    briefing: { summary: '' },
                    generatedAt: GENERATED_AT,
                }),
        ],
    ])('브리핑: %s', (_label, unusable) => {
        const good = (summary: string) => ({
            status: 'done',
            briefing: { summary },
            generatedAt: GENERATED_AT,
        });

        it('시장 브리핑은 12분 대기 뒤에만 다시 만들고, 성공하면 1시간 쿨다운이 선다', async () => {
            mocks.peekBriefingCache.mockResolvedValue(null);
            mocks.runBriefing.mockImplementation(unusable);

            const first = await tickAt(0);
            await tickAt(5);
            await tickAt(10);

            expect(first.failed).toBe(PAGE_SCOPES.length);
            expect(mocks.runBriefing).toHaveBeenCalledTimes(PAGE_SCOPES.length);
            expect(mocks.writeLatestMarketBriefing).not.toHaveBeenCalled();
            expect(mocks.writeHubSsrSeed).not.toHaveBeenCalledWith(
                marketBriefingSeedSurface(DASHBOARD_SCOPES.us),
                expect.anything()
            );

            mocks.runBriefing.mockClear();
            mocks.runBriefing.mockResolvedValue(good('회복'));
            mocks.peekBriefingCache.mockImplementation(
                fillsAfterRun(mocks.runBriefing, { summary: '회복' })
            );
            await tickAt(15);

            expect(mocks.runBriefing).toHaveBeenCalledTimes(PAGE_SCOPES.length);
            expect(slotRedis.stateOf(briefingSlotKey('us'))).toBe('cooldown');
            expect(slotRedis.secondsLeft(briefingSlotKey('us'))).toBe(3600);
        });

        it('거시 브리핑은 12분 대기 뒤에만 다시 만들고, 성공하면 자리를 돌려준다', async () => {
            mocks.peekMacroBriefingCacheEntry.mockResolvedValue(null);
            mocks.runMacroBriefing.mockImplementation(unusable);

            const first = await tickAt(0);
            const waiting = await tickAt(5);
            await tickAt(10);

            expect(first.failed).toBe(1);
            expect(waiting.failed).toBe(0);
            expect(mocks.runMacroBriefing).toHaveBeenCalledTimes(1);
            expect(slotRedis.stateOf(MACRO_SLOT_KEY)).toBe('backoff');

            mocks.runMacroBriefing.mockClear();
            mocks.runMacroBriefing.mockResolvedValue(good('회복'));
            mocks.peekMacroBriefingCacheEntry.mockImplementation(
                fillsAfterRun(mocks.runMacroBriefing, MACRO_ENTRY)
            );
            await tickAt(15);

            expect(mocks.runMacroBriefing).toHaveBeenCalledTimes(1);
            expect(slotRedis.stateOf(MACRO_SLOT_KEY)).toBeNull();
        });
    });

    it('거시 브리핑의 되읽기가 비면 다음 tick에 다시 부르지 않게 대기를 세운다', async () => {
        mocks.peekMacroBriefingCacheEntry.mockResolvedValue(null);

        const first = await tickAt(0);
        await tickAt(5);

        expect(first.keyMismatch).toBe(1);
        expect(mocks.runMacroBriefing).toHaveBeenCalledTimes(1);
    });

    it('이미 캐시된 빈 브리핑은 있는 것으로 치지 않고 다시 만든다', async () => {
        mocks.peekBriefingCache.mockImplementation(async () =>
            mocks.runBriefing.mock.calls.length === 0
                ? { summary: '' }
                : { summary: 'x' }
        );
        mocks.peekMacroBriefingCacheEntry.mockImplementation(async () =>
            mocks.runMacroBriefing.mock.calls.length === 0
                ? { briefing: { summary: ' ' }, generatedAt: GENERATED_AT }
                : MACRO_ENTRY
        );

        await tickAt(0);

        expect(mocks.runBriefing).toHaveBeenCalled();
        expect(mocks.runMacroBriefing).toHaveBeenCalledTimes(1);
        expect(mocks.writeHubSsrSeed.mock.calls).not.toContainEqual([
            expect.anything(),
            { summary: '' },
        ]);
    });
});

describe('runHubPrewarm — 경제 캘린더 실패 집계', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        allSucceed();
    });
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('적재와 분석이 둘 다 실패하면 failed로 센다 — 장애가 "캐시 신선"으로 묻히지 않게', async () => {
        mocks.ingestEconomicCalendar.mockResolvedValue({
            status: 'fetch-failed',
        });
        mocks.analyzeEconomicEvents.mockRejectedValue(new Error('db down'));
        mocks.translateUnresolvedCalendarIndicators.mockResolvedValue(0);
        vi.spyOn(console, 'error').mockImplementation(() => undefined);

        const result = await runHubPrewarm();

        expect(result.failed).toBe(CALENDAR_COUNTRIES.length);
    });

    it('적재만 실패하고 분석이 정상이면 fail-open으로 계속 간다', async () => {
        mocks.ingestEconomicCalendar.mockResolvedValue({
            status: 'write-failed',
        });
        mocks.analyzeEconomicEvents.mockResolvedValue({
            status: 'ok',
            persisted: 0,
            pending: 0,
        });
        mocks.translateUnresolvedCalendarIndicators.mockResolvedValue(0);

        const result = await runHubPrewarm();

        expect(result.failed).toBe(0);
    });
});

describe('runHubPrewarm — 새로 구운 허브 URL (IndexNow 제출용)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        allSucceed();
        // 기본은 "본문 변경 없음" — 개별 테스트가 true로 바꾸므로 구현이 새지 않게 되돌린다.
        mocks.recordHubContentStamp.mockResolvedValue(false);
    });
    afterEach(() => {
        vi.restoreAllMocks();
    });

    const NEWS_URLS = Object.values(CATEGORY_CONFIG).map(
        config => `${SITE_URL}/news/${config.slug}`
    );

    it('대상별 경로가 실제 허브 페이지와 일치한다 — 시장·경제·뉴스', () => {
        const pathByLabel = Object.fromEntries(
            hubTargets().map(target => [target.label, target.path])
        );

        expect(pathByLabel['market-briefing:us']).toBe('/market');
        expect(pathByLabel['market-briefing:kr']).toBe('/market/kr');
        expect(pathByLabel['macro-briefing']).toBe('/economy');
        expect(pathByLabel['economy-calendar:US']).toBe('/economy');
        expect(pathByLabel['economy-calendar:KR']).toBe('/economy/kr');
        for (const config of Object.values(CATEGORY_CONFIG)) {
            expect(pathByLabel[`news-digest:${config.slug}`]).toBe(
                `/news/${config.slug}`
            );
        }
    });

    it('전부 새로 구우면 모든 허브의 공개 URL을 돌려준다', async () => {
        const result = await runHubPrewarm();

        // 거시 브리핑과 미국 캘린더가 같은 `/economy`를 가리키지만 한 번만 담긴다.
        expect(result.generatedUrls).toHaveLength(
            new Set(result.generatedUrls).size
        );

        expect(new Set(result.generatedUrls)).toEqual(
            new Set([
                `${SITE_URL}/market`,
                `${SITE_URL}/market/kr`,
                `${SITE_URL}/economy`,
                `${SITE_URL}/economy/kr`,
                ...NEWS_URLS,
            ])
        );
    });

    it('이미 캐시에 있어 굽지 않은 허브는 싣지 않는다', async () => {
        mocks.peekBriefingCache.mockResolvedValue({ summary: 'x' });
        mocks.peekMacroBriefingCacheEntry.mockResolvedValue(MACRO_ENTRY);
        mocks.peekMarketNewsDigestCache.mockResolvedValue({
            currentDriverKo: 'z',
        });
        calendarUnchanged();

        const result = await runHubPrewarm();

        expect(result.alreadyFresh).toBe(hubTargets().length);
        expect(result.generatedUrls).toEqual([]);
    });

    it('이미 캐시에 있지만 본문 스탬프가 바뀐 허브는 changedUrls에 싣는다 — generatedUrls와 겹치지 않는다', async () => {
        mocks.peekBriefingCache.mockResolvedValue({ summary: 'x' });
        mocks.peekMacroBriefingCacheEntry.mockResolvedValue(MACRO_ENTRY);
        mocks.peekMarketNewsDigestCache.mockResolvedValue({
            currentDriverKo: 'z',
        });
        calendarUnchanged();
        // 처음 보는 본문(새 해시를 썼다).
        mocks.recordHubContentStamp.mockResolvedValue(true);

        const result = await runHubPrewarm();

        expect(result.generatedUrls).toEqual([]);
        expect(result.changedUrls).toEqual(
            expect.arrayContaining([
                `${SITE_URL}/market`,
                `${SITE_URL}/market/kr`,
                `${SITE_URL}/economy`,
                ...NEWS_URLS,
            ])
        );
        // 경제 허브처럼 두 대상이 같은 페이지를 가리켜도 한 번만 나온다.
        expect(new Set(result.changedUrls).size).toBe(
            result.changedUrls.length
        );
    });

    it('이미 캐시에 있지만 스탬프가 바뀐 허브는 태그를 턴다 — ISR HTML이 옛 본문을 들고 있지 않게', async () => {
        mocks.peekBriefingCache.mockResolvedValue({ summary: 'x' });
        mocks.peekMacroBriefingCacheEntry.mockResolvedValue(MACRO_ENTRY);
        mocks.peekMarketNewsDigestCache.mockResolvedValue({
            currentDriverKo: 'z',
        });
        calendarUnchanged();
        mocks.recordHubContentStamp.mockResolvedValue(true);

        await runHubPrewarm();

        for (const config of Object.values(CATEGORY_CONFIG)) {
            expect(mocks.revalidateTag).toHaveBeenCalledWith(
                expect.stringContaining(config.slug),
                'max'
            );
        }
        expect(mocks.revalidateTag).toHaveBeenCalledWith(
            MACRO_BRIEFING_CACHE_TAG,
            'max'
        );
        // 시장 브리핑 두 개, 거시, 뉴스 카테고리 전부 — 태그를 턴 뒤 SSR miss 표시도 소비한다.
        const stamped = hubTargets().filter(t => t.selfInvalidating !== true);
        for (const target of stamped) {
            expect(mocks.revalidateTag).toHaveBeenCalledWith(target.tag, 'max');
            expect(mocks.consumeSsrMiss).toHaveBeenCalledWith(target.tag);
        }
        expect(
            stamped.filter(t => t.label.startsWith('market-briefing')).length
        ).toBe(2);
    });

    it('스탬프가 그대로면 alreadyFresh 허브의 태그를 털지 않는다', async () => {
        mocks.peekBriefingCache.mockResolvedValue({ summary: 'x' });
        mocks.peekMacroBriefingCacheEntry.mockResolvedValue(MACRO_ENTRY);
        mocks.peekMarketNewsDigestCache.mockResolvedValue({
            currentDriverKo: 'z',
        });
        calendarUnchanged();
        mocks.recordHubContentStamp.mockResolvedValue(false);

        await runHubPrewarm();

        expect(mocks.revalidateTag).not.toHaveBeenCalled();
    });

    it('스탬프가 그대로(같은 본문)면 changedUrls는 비어 있다', async () => {
        mocks.peekBriefingCache.mockResolvedValue({ summary: 'x' });
        mocks.peekMacroBriefingCacheEntry.mockResolvedValue(MACRO_ENTRY);
        mocks.peekMarketNewsDigestCache.mockResolvedValue({
            currentDriverKo: 'z',
        });
        calendarUnchanged();
        mocks.recordHubContentStamp.mockResolvedValue(false);

        const result = await runHubPrewarm();

        expect(result.changedUrls).toEqual([]);
    });

    it('새로 구운 허브는 스탬프가 바뀌어도 generatedUrls에만 싣는다', async () => {
        mocks.recordHubContentStamp.mockResolvedValue(true);

        const result = await runHubPrewarm();

        expect(result.generatedUrls).toContain(`${SITE_URL}/market`);
        expect(result.changedUrls).not.toContain(`${SITE_URL}/market`);
    });

    it('기사가 없어 만들 게 없던 뉴스 카테고리는 싣지 않는다', async () => {
        mocks.getMarketNewsList.mockResolvedValue([]);
        mocks.selectAggregateNewsItems.mockReturnValue([]);

        const result = await runHubPrewarm();

        expect(result.noData).toBe(NEWS_URLS.length);
        for (const url of NEWS_URLS) {
            expect(result.generatedUrls).not.toContain(url);
        }
        expect(result.generatedUrls).toContain(`${SITE_URL}/market`);
    });

    it('되읽기에 실패한(keyMismatch) 허브는 싣지 않는다 — 값이 있다는 확인이 없다', async () => {
        mocks.peekBriefingCache.mockResolvedValue(null);
        vi.spyOn(console, 'error').mockImplementation(() => undefined);

        const result = await runHubPrewarm();

        expect(result.keyMismatch).toBe(PAGE_SCOPES.length);
        expect(result.generatedUrls).not.toContain(`${SITE_URL}/market`);
        expect(result.generatedUrls).not.toContain(`${SITE_URL}/market/kr`);
        // 나머지 허브는 정상으로 구워졌다 — 불일치가 다른 대상의 기록을 막지 않는다.
        expect(result.generatedUrls).toContain(`${SITE_URL}/economy/kr`);
    });

    it('실패한 허브는 싣지 않는다', async () => {
        mocks.runMarketNewsDigest.mockRejectedValue(new Error('provider down'));
        // `fillsAfterRun`은 run 호출 횟수로 값을 내주므로, 던지는 run 뒤의 다음
        // 카테고리가 "이미 캐시에 있음"으로 빠진다 — 항상 비어 있게 고정한다.
        mocks.peekMarketNewsDigestCache.mockResolvedValue(null);
        vi.spyOn(console, 'error').mockImplementation(() => undefined);

        const result = await runHubPrewarm();

        expect(result.failed).toBe(NEWS_URLS.length);
        for (const url of NEWS_URLS) {
            expect(result.generatedUrls).not.toContain(url);
        }
    });

    it('쿨다운 중인 시장 브리핑은 싣지 않는다', async () => {
        coolDown(PAGE_SCOPES.map(scope => briefingSlotKey(scope.id)));

        const result = await runHubPrewarm();

        expect(result.skippedByCooldown).toBe(PAGE_SCOPES.length);
        expect(result.generatedUrls).not.toContain(`${SITE_URL}/market`);
        expect(result.generatedUrls).not.toContain(`${SITE_URL}/market/kr`);
    });

    it('캘린더가 바뀌지 않은 국가는 싣지 않는다 — 경제 캘린더는 스스로 무효화하는 대상이다', async () => {
        calendarUnchanged();
        // 거시 브리핑이 이미 캐시에 있어 `/economy`가 다른 경로로 실리지 않게 한다.
        mocks.peekMacroBriefingCacheEntry.mockResolvedValue(MACRO_ENTRY);

        const result = await runHubPrewarm();

        expect(result.generatedUrls).not.toContain(`${SITE_URL}/economy`);
        expect(result.generatedUrls).not.toContain(`${SITE_URL}/economy/kr`);
    });

    it('캘린더가 바뀐 국가는 selfInvalidating 경로로도 싣는다', async () => {
        mocks.peekMacroBriefingCacheEntry.mockResolvedValue(MACRO_ENTRY);

        const result = await runHubPrewarm();

        expect(result.generatedUrls).toContain(`${SITE_URL}/economy`);
        expect(result.generatedUrls).toContain(`${SITE_URL}/economy/kr`);
    });
});

describe('runHubPrewarm — 본문 스탬프(RSS pubDate 근거)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        allSucceed();
    });
    afterEach(() => {
        vi.restoreAllMocks();
    });

    const FIXED_MS = Date.parse('2026-10-04T05:00:00.000Z');
    const CATEGORIES = Object.keys(CATEGORY_CONFIG);

    /** 표면별 호출을 표면 이름으로 찾는다 — 호출 순서에 기대지 않는다. */
    function stampCallsFor(surface: string) {
        return mocks.recordHubContentStamp.mock.calls.filter(
            ([s]) => s === surface
        );
    }

    it('새로 구운 허브는 되읽기로 확인한 본문과 주입된 시계의 시각으로 스탬프를 남긴다', async () => {
        await runHubPrewarm(() => FIXED_MS);

        for (const scope of PAGE_SCOPES) {
            expect(stampCallsFor(rssMarketSurface(scope.id))).toEqual([
                [
                    rssMarketSurface(scope.id),
                    { summary: 'x' },
                    new Date(FIXED_MS),
                ],
            ]);
        }
        expect(stampCallsFor(RSS_ECONOMY_SURFACE)).toEqual([
            [RSS_ECONOMY_SURFACE, { summary: 'y' }, new Date(FIXED_MS)],
        ]);
        for (const category of CATEGORIES) {
            expect(stampCallsFor(rssNewsSurface(category))).toEqual([
                [
                    rssNewsSurface(category),
                    { currentDriverKo: 'z' },
                    new Date(FIXED_MS),
                ],
            ]);
        }
    });

    it('이미 캐시에 있던 본문도 스탬프를 남긴다 — 같은 해시면 시각이 유지되므로 매 tick 불러도 안전하다', async () => {
        mocks.peekBriefingCache.mockResolvedValue({ summary: 'cached-m' });
        mocks.peekMacroBriefingCacheEntry.mockResolvedValue({
            briefing: { summary: 'cached-e' },
            generatedAt: MACRO_GENERATED_AT,
        });
        mocks.peekMarketNewsDigestCache.mockResolvedValue({
            currentDriverKo: 'cached-n',
        });
        calendarUnchanged();

        const result = await runHubPrewarm(() => FIXED_MS);

        expect(result.alreadyFresh).toBe(hubTargets().length);
        for (const scope of PAGE_SCOPES) {
            expect(stampCallsFor(rssMarketSurface(scope.id))[0]?.[1]).toEqual({
                summary: 'cached-m',
            });
        }
        expect(stampCallsFor(RSS_ECONOMY_SURFACE)[0]?.[1]).toEqual({
            summary: 'cached-e',
        });
        for (const category of CATEGORIES) {
            expect(stampCallsFor(rssNewsSurface(category))[0]?.[1]).toEqual({
                currentDriverKo: 'cached-n',
            });
        }
    });

    it('쿨다운 중인 시장 브리핑은 확인한 본문이 없으므로 스탬프를 남기지 않는다', async () => {
        coolDown(PAGE_SCOPES.map(scope => briefingSlotKey(scope.id)));

        await runHubPrewarm();

        for (const scope of PAGE_SCOPES) {
            expect(stampCallsFor(rssMarketSurface(scope.id))).toEqual([]);
        }
    });

    it('기사가 없어 만들 게 없던 뉴스 카테고리는 스탬프를 남기지 않는다', async () => {
        mocks.getMarketNewsList.mockResolvedValue([]);
        mocks.selectAggregateNewsItems.mockReturnValue([]);

        await runHubPrewarm();

        for (const category of CATEGORIES) {
            expect(stampCallsFor(rssNewsSurface(category))).toEqual([]);
        }
        expect(stampCallsFor(rssMarketSurface('us'))).toHaveLength(1);
    });

    it('되읽기에 실패한 허브는 스탬프를 남기지 않는다 — 확인된 본문이 없다', async () => {
        mocks.peekBriefingCache.mockResolvedValue(null);
        vi.spyOn(console, 'error').mockImplementation(() => undefined);

        await runHubPrewarm();

        for (const scope of PAGE_SCOPES) {
            expect(stampCallsFor(rssMarketSurface(scope.id))).toEqual([]);
        }
    });

    it('생성이 실패한 허브는 스탬프를 남기지 않는다', async () => {
        mocks.runMacroBriefing.mockRejectedValue(new Error('provider down'));
        vi.spyOn(console, 'error').mockImplementation(() => undefined);

        await runHubPrewarm();

        expect(stampCallsFor(RSS_ECONOMY_SURFACE)).toEqual([]);
    });
});

/**
 * IndexNow가 알리는 URL(크론의 허브 대상 경로)과 RSS 항목의 링크는 같은 허브를 가리켜야
 * 한다. 둘이 경로를 따로 도출하던 시절에는 한쪽만 바뀌어도 아무것도 깨지지 않았다 —
 * 표면 이름으로 두 쪽을 짝지어 경로를 대조한다.
 */
describe('허브 경로 — 크론 대상과 RSS 소스의 일치', () => {
    /** 크론 대상 라벨 → RSS 표면 이름. */
    function surfaceOfTarget(label: string): string | null {
        const [kind, id] = label.split(':');
        if (kind === 'market-briefing' && id !== undefined)
            return rssMarketSurface(id);
        if (kind === 'macro-briefing') return RSS_ECONOMY_SURFACE;
        if (kind === 'news-digest' && id !== undefined)
            return rssNewsSurface(id);
        return null; // economy-calendar는 본문 스탬프가 없다.
    }

    const sourcePathBySurface = new Map(
        rssSources().map(source => [source.surface, source.path])
    );

    it('RSS 표면마다 같은 표면의 크론 대상이 있고 경로가 같다', () => {
        const targetPathBySurface = new Map(
            hubTargets().flatMap(target => {
                const surface = surfaceOfTarget(target.label);
                return surface === null ? [] : [[surface, target.path]];
            })
        );

        expect(sourcePathBySurface.size).toBeGreaterThan(0);
        for (const [surface, path] of sourcePathBySurface) {
            expect(path, surface).not.toBeNull();
            expect(targetPathBySurface.get(surface), surface).toBe(path);
        }
    });

    it('스탬프를 남기는 크론 대상마다 RSS 소스가 있다 — 항목이 되지 못하는 표면이 없다', () => {
        for (const target of hubTargets()) {
            const surface = surfaceOfTarget(target.label);
            if (surface === null) continue;
            expect(sourcePathBySurface.has(surface), target.label).toBe(true);
        }
    });

    it('경제 캘린더 대상의 경로는 경제 허브(`/economy`·`/economy/kr`)다', () => {
        const calendarPaths = hubTargets()
            .filter(target => target.label.startsWith('economy-calendar:'))
            .map(target => target.path);

        expect(calendarPaths).toEqual(['/economy', '/economy/kr']);
    });
});
