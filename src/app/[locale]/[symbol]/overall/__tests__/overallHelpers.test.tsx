vi.mock('@/shared/cache/staticSymbolCache', () => ({
    staticSymbolCache: vi.fn(
        (
            _key: readonly string[],
            _symbol: string,
            fetcher: () => Promise<unknown>
        ) => fetcher()
    ),
}));
vi.mock('@y0ngha/siglens-core', async importOriginal => ({
    ...(await importOriginal<typeof import('@y0ngha/siglens-core')>()),
    peekOverallAnalysisCache: vi.fn(),
}));
const { mockPeekOptions } = vi.hoisted(() => ({
    mockPeekOptions: vi.fn(async (..._args: unknown[]) => ({})),
}));
vi.mock('@/entities/market-expectations/api/resolvePeekMarketOptions', () => ({
    resolvePeekMarketOptions: mockPeekOptions,
}));
const { mockReadPlain } = vi.hoisted(() => ({
    mockReadPlain: vi.fn(async () => '저장된 쉬운 글'),
}));
vi.mock('@/entities/analysis-plain/server/readStoredPlainText', () => ({
    readStoredPlainText: mockReadPlain,
}));
vi.mock('@/widgets/overall/OverallFactsSummary', () => ({
    OverallFactsSummary: () => null,
}));
vi.mock('@/widgets/overall/OverallFactualFallback', () => ({
    OverallFactualFallback: () => null,
}));

import {
    DEEPSEEK_V4_1_FLASH_MODEL,
    peekOverallAnalysisCache,
} from '@y0ngha/siglens-core';
import { getTranslations } from 'next-intl/server';
import { isValidElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { overallServerFallback } from '@/app/[locale]/[symbol]/overall/_components/overallServerFallback';
import { buildOverallHeading } from '@/app/[locale]/[symbol]/overall/_lib/overallHeading';
import {
    loadOverallPeek,
    type OverallPeekResult,
} from '@/app/[locale]/[symbol]/overall/_lib/overallPeek';
import { staticSymbolCache } from '@/shared/cache/staticSymbolCache';
import { DEFAULT_TIMEFRAME } from '@/shared/config/market';
import { SECONDS_PER_HALF_DAY } from '@/shared/config/time';
import { OverallFactsSummary } from '@/widgets/overall/OverallFactsSummary';
import { OverallFactualFallback } from '@/widgets/overall/OverallFactualFallback';

const PEEK_OPTIONS = {
    marketContext: {
        events: [
            {
                label: 'FOMC 금리 결정',
                at: '2026-12-11T19:00:00.000Z',
                outcomes: [{ name: '동결', prob: 0.9 }],
                sourceKind: 'futures' as const,
            },
        ],
    },
    assetClass: 'equity' as const,
};
const STORED = { headlineKo: 'cached' };
const PEEK = {
    data: STORED,
    plain: '저장된 쉬운 글',
} as unknown as NonNullable<OverallPeekResult>;

describe('loadOverallPeek', () => {
    beforeEach(() => {
        vi.stubEnv('ANALYSIS_MARKET_CONTEXT_ENABLED', 'true');
        vi.clearAllMocks();
    });
    afterEach(() => vi.unstubAllEnvs());

    it('익명 기본 방문자의 캐시 키(기본 모델·reasoning off·기본 타임프레임)로 엿본다', async () => {
        vi.mocked(peekOverallAnalysisCache).mockResolvedValue(STORED as never);

        await expect(
            loadOverallPeek('AAPL', 'Apple Inc.', 'ko', 'stock')
        ).resolves.toEqual(PEEK);
        expect(mockReadPlain).toHaveBeenCalledWith(STORED, 'AAPL', 'ko');
        expect(staticSymbolCache).toHaveBeenCalledWith(
            ['peek:overall-v2', 'AAPL', DEEPSEEK_V4_1_FLASH_MODEL, 'ko', ''],
            'AAPL',
            expect.any(Function),
            ['overall-peek:AAPL'],
            SECONDS_PER_HALF_DAY
        );
        expect(peekOverallAnalysisCache).toHaveBeenCalledWith(
            'AAPL',
            'Apple Inc.',
            DEFAULT_TIMEFRAME,
            DEEPSEEK_V4_1_FLASH_MODEL,
            false,
            undefined,
            undefined,
            'ko',
            {}
        );
    });

    it('맥락이 있으면 writer와 같은 맥락·자산 종류를 core에 넘긴다', async () => {
        mockPeekOptions.mockResolvedValueOnce(PEEK_OPTIONS);
        vi.mocked(peekOverallAnalysisCache).mockResolvedValue(STORED as never);

        await loadOverallPeek('AAPL', 'Apple Inc.', 'ko', 'stock');

        expect(mockPeekOptions).toHaveBeenCalledWith('AAPL');
        expect(peekOverallAnalysisCache).toHaveBeenCalledWith(
            'AAPL',
            'Apple Inc.',
            DEFAULT_TIMEFRAME,
            DEEPSEEK_V4_1_FLASH_MODEL,
            false,
            undefined,
            undefined,
            'ko',
            PEEK_OPTIONS
        );
    });

    it('펀드면 펀더멘털 축을 뺀 키를 엿보고, 회사로 보고 읽은 항목과 다른 캐시 항목을 쓴다', async () => {
        mockPeekOptions.mockResolvedValueOnce(PEEK_OPTIONS);
        vi.mocked(peekOverallAnalysisCache).mockResolvedValue(STORED as never);

        await loadOverallPeek('SPY', 'SPDR S&P 500 ETF Trust', 'ko', 'etf');

        expect(
            vi.mocked(peekOverallAnalysisCache).mock.lastCall?.at(-1)
        ).toEqual({ ...PEEK_OPTIONS, skipFundamental: true });
        expect(vi.mocked(staticSymbolCache).mock.lastCall?.[0]).toEqual([
            'peek:overall-v2',
            'SPY',
            DEEPSEEK_V4_1_FLASH_MODEL,
            'ko',
            expect.any(String),
            'skip-fundamental',
        ]);
    });

    it.each(['stock', 'crypto', undefined] as const)(
        '종류가 %s면 옵션도 키 조각도 더하지 않는다',
        async kind => {
            vi.mocked(peekOverallAnalysisCache).mockResolvedValue(null);

            await loadOverallPeek('AAPL', 'Apple Inc.', 'ko', kind);

            expect(
                vi.mocked(peekOverallAnalysisCache).mock.lastCall?.at(-1)
            ).toEqual({});
            expect(vi.mocked(staticSymbolCache).mock.lastCall?.[0]).toEqual([
                'peek:overall-v2',
                'AAPL',
                DEEPSEEK_V4_1_FLASH_MODEL,
                'ko',
                '',
            ]);
        }
    );

    it('캐시 키에 맥락 지문을 넣고 맥락이 바뀌면 지문이 바뀐다', async () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2026-12-10T12:00:00.000Z'));
        vi.mocked(peekOverallAnalysisCache).mockResolvedValue(STORED as never);
        const digestOf = async (): Promise<unknown> => {
            vi.mocked(staticSymbolCache).mockClear();
            await loadOverallPeek('AAPL', 'Apple Inc.', 'ko', 'stock');
            return vi.mocked(staticSymbolCache).mock.lastCall?.[0].at(-1);
        };

        try {
            mockPeekOptions.mockResolvedValueOnce(PEEK_OPTIONS);
            const first = await digestOf();
            mockPeekOptions.mockResolvedValueOnce({
                ...PEEK_OPTIONS,
                marketContext: {
                    events: [
                        {
                            ...PEEK_OPTIONS.marketContext.events[0],
                            outcomes: [{ name: '인하', prob: 0.9 }],
                        },
                    ],
                },
            });
            const second = await digestOf();

            expect(first).toMatch(/^[0-9a-f]{12}$/);
            expect(second).toMatch(/^[0-9a-f]{12}$/);
            expect(second).not.toBe(first);
        } finally {
            vi.useRealTimers();
        }
    });

    it('저장된 분석이 없으면 null이고 쉬운 글도 찾지 않는다', async () => {
        vi.mocked(peekOverallAnalysisCache).mockResolvedValue(null);

        await expect(
            loadOverallPeek('AAPL', 'Apple Inc.', 'ko', 'stock')
        ).resolves.toBeNull();
        expect(mockReadPlain).not.toHaveBeenCalled();
    });

    it('엿보기가 실패하면 로그를 남기고 null이다', async () => {
        const error = new Error('redis down');
        vi.mocked(peekOverallAnalysisCache).mockRejectedValue(error);
        const logSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

        await expect(
            loadOverallPeek('AAPL', 'Apple Inc.', 'ko', 'stock')
        ).resolves.toBeNull();
        expect(logSpy).toHaveBeenCalledWith(
            '[OverallPage] peekOverallAnalysisCache failed:',
            error
        );
        logSpy.mockRestore();
    });
});

describe('buildOverallHeading', () => {
    it.each([
        ['us-equity', 'stock', 'page.overallHeadingUsEquity'],
        ['us-equity', undefined, 'page.overallHeadingUsEquity'],
        ['us-equity', 'etf', 'page.overallHeadingUsFund'],
        ['kr-equity', 'stock', 'page.overallHeadingKrEquity'],
        ['kr-equity', 'etn', 'page.overallHeadingKrFund'],
        ['crypto', 'crypto', 'page.overallHeadingCrypto'],
    ] as const)('%s의 %s는 %s 문구다', async (profile, kind, key) => {
        const t = await getTranslations({
            locale: 'ko',
            namespace: 'app.symbol',
        });

        expect(buildOverallHeading(profile, kind, '애플', t)).toBe(
            t(key, { v0: '애플' })
        );
    });

    it.each([
        ['ko', '실적'],
        ['en', 'Earnings'],
        ['ja', '決算'],
        ['zh', '财报'],
    ] as const)('%s 펀드 제목에는 %s이 없다', async (locale, earnings) => {
        const t = await getTranslations({ locale, namespace: 'app.symbol' });
        for (const profile of ['us-equity', 'kr-equity'] as const) {
            const headingOf = (kind: 'stock' | 'etf') =>
                buildOverallHeading(profile, kind, 'SPY', t);
            expect(headingOf('stock')).toContain(earnings);
            expect(headingOf('etf')).not.toContain(earnings);
            expect(headingOf('etf')).toContain('SPY');
        }
    });
});

describe('overallServerFallback', () => {
    const base = {
        symbol: 'AAPL',
        displayName: '애플',
        marketProfile: 'us-equity' as const,
        newsItems: [],
        instrumentKind: 'etf' as const,
    };

    it('스냅샷 산문이 있으면 비운다', () => {
        expect(
            overallServerFallback({
                ...base,
                showSnapshotProse: true,
                cachedOverall: PEEK,
            })
        ).toBeNull();
    });

    it('엿본 분석이 있으면 사실 요약을 그린다', () => {
        const node = overallServerFallback({
            ...base,
            showSnapshotProse: false,
            cachedOverall: PEEK,
        });
        expect(isValidElement(node) && node.type).toBe(OverallFactsSummary);
    });

    it('엿본 분석도 없으면 사실 placeholder를 그린다', () => {
        const node = overallServerFallback({
            ...base,
            showSnapshotProse: false,
            cachedOverall: null,
        });
        expect(isValidElement(node) && node.type).toBe(OverallFactualFallback);
        expect(isValidElement(node) && node.props).toMatchObject({
            instrumentKind: 'etf',
        });
    });
});
