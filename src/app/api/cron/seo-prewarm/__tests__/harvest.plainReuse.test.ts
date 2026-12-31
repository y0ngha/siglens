/**
 * 프리웜 수확은 이미 쉬운 글로 옮긴 분석을 다시 옮기지 않는다.
 *
 * `harvest.test.ts`는 `rewriteToPlainLanguage`를 통째로 목한다. 여기서는 그 함수를 실물로 두고 저장소만 메모리로
 * 바꿔, 같은 캐시 분석을 다른 날 다시 수확해도 모델 호출이 늘지 않는지를 본다.
 */
const { mockCallModel, mockGetQuote, stored } = vi.hoisted(() => ({
    mockCallModel: vi.fn(),
    mockGetQuote: vi.fn(),
    /** (프롬프트 버전, 로케일, 다이제스트) → 글. */
    stored: new Map<string, string>(),
}));

vi.mock('../lock', () => ({
    markSkipped: vi.fn(),
    clearInFlight: vi.fn(),
    markStructurallyUnavailable: vi.fn(),
    clearStructurallyUnavailable: vi.fn(),
    claimBasisForce: vi.fn(),
    addFmpBudget: vi.fn(),
    TRANSIENT_SKIP_TTL_SECONDS: 1800,
    NO_RECENT_NEWS_SKIP_TTL_SECONDS: 86400,
}));
vi.mock('@/entities/analysis/api', () => ({}));
vi.mock('@/entities/news-article/api', () => ({
    DrizzleNewsRepository: class {},
}));
vi.mock('@/entities/news-article/server/prewarmNews', () => ({
    prewarmNews: vi.fn(),
}));
vi.mock('@/entities/options-chain/api', () => ({ prewarmOptions: vi.fn() }));
vi.mock('../lastClose', () => ({ fetchPageLastClose: vi.fn() }));
vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: () => ({ db: {} }),
    tryGetDatabaseClient: () => ({ db: {} }),
}));
vi.mock('@/entities/analysis-plain/plainTextRepository', () => ({
    DrizzlePlainTextRepository: class {
        find = async (...key: string[]) => stored.get(key.join('|')) ?? null;
        insert = async (...args: string[]) => {
            stored.set(args.slice(0, 3).join('|'), args[3]);
        };
    },
}));
vi.mock(
    '@/entities/analysis-plain/plainGenerationCoordination',
    async importOriginal => ({
        ...(await importOriginal<
            typeof import('@/entities/analysis-plain/plainGenerationCoordination')
        >()),
        hasPlainGenerationFailedRecently: async () => false,
        markPlainGenerationFailed: async () => undefined,
        tryAcquirePlainGenerationLock: async () => ({
            status: 'acquired',
            release: async () => undefined,
        }),
    })
);
vi.mock('@/entities/analysis-plain/server/plainModel', () => ({
    tryReadPlainModelConfig: () => ({
        model: 'deepseek-v4.1-flash',
        serverApiKey: 'test-key',
    }),
}));
vi.mock('@/entities/llm-provider/api/router', () => ({
    callAiProviderRouter: mockCallModel,
}));
vi.mock('@/entities/ticker/lib/resolveMarketProfile', () => ({
    resolveMarketProfile: async () => 'us-equity',
}));
vi.mock('@/shared/api/market/getCachedMarketDataProvider', () => ({
    getCachedMarketDataProvider: () => ({ getQuote: mockGetQuote }),
}));

import { __resetPlainFlightsForTests } from '@/entities/analysis-plain/server/plainFlights';
import { resolveHarvest } from '../harvest';

const PLAIN = '12월 30일 종가 기준 애플 주가는 342.01달러입니다.';
const CACHED_NEWS = {
    status: 'cached',
    result: {
        currentDriverKo: '새 제품 발표가 주가를 움직이고 있어요.',
        keyEventsKo: ['신제품 행사'],
        overallSentiment: 'bullish',
    },
} as const;

describe('resolveHarvest — 저장된 쉬운 글 재사용', () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] });
        stored.clear();
        __resetPlainFlightsForTests();
        mockCallModel.mockReset().mockResolvedValue(PLAIN);
        mockGetQuote.mockReset();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('같은 뉴스 분석을 다음 날 장중에 다시 수확해도 모델을 한 번만 부르고 같은 글을 저장한다', async () => {
        const upsert = vi.fn();
        const harvestAt = async (iso: string, price: number) => {
            vi.setSystemTime(new Date(iso));
            mockGetQuote.mockResolvedValue({ price });
            return resolveHarvest(
                'AAPL',
                'news',
                CACHED_NEWS as never,
                { upsert } as never,
                { harvested: 0 } as never
            );
        };

        // 12월 30일 장 마감 뒤 → 12월 31일 정규장 중.
        await expect(
            harvestAt('2026-12-30T22:00:00.000Z', 342.01)
        ).resolves.toBe(true);
        await expect(
            harvestAt('2026-12-31T16:00:00.000Z', 345.5)
        ).resolves.toBe(true);

        expect(mockCallModel).toHaveBeenCalledTimes(1);
        expect(upsert.mock.calls.map(([row]) => row.plain)).toEqual([
            PLAIN,
            PLAIN,
        ]);
    });
});
