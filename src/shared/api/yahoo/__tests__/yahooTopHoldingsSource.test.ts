vi.mock('server-only', () => ({}));

const { quoteSummary, cache, e2e } = vi.hoisted(() => ({
    quoteSummary: vi.fn(),
    cache: { calls: [] as { key: string; ttl: number; stored: boolean }[] },
    e2e: { fake: false },
}));
vi.mock('@/shared/api/yahoo/createYahooClient', () => ({
    getYahooClient: () => ({ quoteSummary }),
}));
vi.mock('@/shared/api/e2eEnv', () => ({ isE2EFakeMode: () => e2e.fake }));
vi.mock('@/shared/cache/getOrSetCache', () => ({
    getOrSetCache: async (
        key: string,
        ttl: number,
        fetcher: () => Promise<unknown>,
        shouldCache: (value: unknown) => boolean
    ) => {
        const value = await fetcher();
        cache.calls = [
            ...cache.calls,
            { key, ttl, stored: shouldCache(value) },
        ];
        return value;
    },
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    getYahooTopHoldings,
    getYahooTopHoldingsOrThrow,
} from '../yahooTopHoldingsSource';
import {
    TOP_HOLDINGS_GLD,
    TOP_HOLDINGS_KOREAN,
    TOP_HOLDINGS_SQQQ,
    TOP_HOLDINGS_TLT,
    TOP_HOLDINGS_TQQQ,
} from './fixtures/topHoldings';

beforeEach(() => {
    quoteSummary.mockReset();
    cache.calls = [];
    e2e.fake = false;
    vi.spyOn(console, 'warn')
        .mockClear()
        .mockImplementation(() => undefined);
});

describe('getYahooTopHoldings', () => {
    it('보유 종목 비중과 자산 구성을 퍼센트로 바꾼다', async () => {
        quoteSummary.mockResolvedValue(TOP_HOLDINGS_TQQQ);
        await expect(getYahooTopHoldings('tqqq')).resolves.toEqual({
            holdings: [
                {
                    symbol: 'IQMM',
                    name: 'ProShares GENIUS Money Market ETF',
                    weightPct: 18.03,
                },
                { symbol: 'AAPL', name: 'Apple Inc', weightPct: 5.18 },
                { symbol: 'NVDA', name: 'NVIDIA Corp', weightPct: 3.68 },
            ],
            assetMix: {
                stockPct: 54.09,
                bondPct: 3.44,
                cashPct: 42.47,
                otherPct: 0,
            },
        });
        expect(quoteSummary).toHaveBeenCalledWith(
            'TQQQ',
            { modules: ['topHoldings'] },
            { validateResult: false }
        );
        expect(cache.calls).toEqual([
            { key: 'yahoo:top-holdings:v1:TQQQ', ttl: 86_400, stored: true },
        ]);
    });

    it.each([
        ['GLD', TOP_HOLDINGS_GLD, { bondPct: 0, cashPct: 0, otherPct: 100 }],
        [
            'TLT',
            TOP_HOLDINGS_TLT,
            { bondPct: 99.56, cashPct: 0.44, otherPct: 0 },
        ],
    ])(
        '주식을 담지 않는 %s의 빈 목록은 실패가 아니라 답이라 캐시한다',
        async (symbol, body, mix) => {
            quoteSummary.mockResolvedValue(body);
            await expect(getYahooTopHoldings(symbol)).resolves.toEqual({
                holdings: [],
                assetMix: { stockPct: 0, ...mix },
            });
            expect(cache.calls.at(0)?.stored).toBe(true);
        }
    );

    it('하락에 건 펀드의 주식 비중은 음수로 남는다', async () => {
        quoteSummary.mockResolvedValue(TOP_HOLDINGS_SQQQ);
        await expect(getYahooTopHoldings('SQQQ')).resolves.toMatchObject({
            assetMix: { stockPct: -36.41, cashPct: 136.41 },
        });
    });

    it('우선주와 전환사채는 그 밖의 몫에 더하고, 비중이 하나도 없으면 구성은 null이다', async () => {
        quoteSummary.mockResolvedValue({
            topHoldings: {
                holdings: [],
                otherPosition: 0.1,
                preferredPosition: 0.2,
                convertiblePosition: 0.05,
            },
        });
        await expect(getYahooTopHoldings('PFF')).resolves.toMatchObject({
            assetMix: { stockPct: 0, bondPct: 0, cashPct: 0, otherPct: 35 },
        });
        quoteSummary.mockResolvedValue({ topHoldings: { holdings: [] } });
        await expect(getYahooTopHoldings('PFF')).resolves.toEqual({
            holdings: [],
            assetMix: null,
        });
    });

    it('읽지 못한 행만 버리고 큰 순서로 두며, 티커 없는 보유분도 남긴다', async () => {
        quoteSummary.mockResolvedValue({
            topHoldings: {
                holdings: [
                    { symbol: 'AVGO', holdingPercent: 0.0698 },
                    { symbol: '', holdingName: 'Cash', holdingPercent: 0.11 },
                    { symbol: 'BAD', holdingName: 'No weight' },
                    { holdingPercent: 0.5 },
                    null,
                ],
            },
        });
        await expect(getYahooTopHoldings('X')).resolves.toMatchObject({
            holdings: [
                { symbol: null, name: 'Cash', weightPct: 11 },
                { symbol: 'AVGO', name: null, weightPct: 6.98 },
            ],
        });
    });

    it.each([
        ['한국 상장 펀드처럼 모듈이 없으면', TOP_HOLDINGS_KOREAN],
        ['목록이 없으면', { topHoldings: { maxAge: 1 } }],
        ['목록이 배열이 아니면', { topHoldings: { holdings: 'n/a' } }],
        ['응답이 없으면', undefined],
    ])('%s null이고 캐시하지 않는다', async (_label, body) => {
        quoteSummary.mockResolvedValue(body);
        await expect(getYahooTopHoldings('069500.KS')).resolves.toBeNull();
        expect(cache.calls.at(0)?.stored).toBe(false);
    });

    it('행이 전부 깨진 응답은 "없음"이 아니라 실패라 캐시하지 않는다', async () => {
        quoteSummary.mockResolvedValue({
            topHoldings: { holdings: [{ foo: 1 }] },
        });
        await expect(getYahooTopHoldings('SOXL')).resolves.toBeNull();
        await expect(getYahooTopHoldingsOrThrow('SOXL')).rejects.toThrow(
            'every row is malformed'
        );
        expect(cache.calls).toEqual([]);
    });

    it('던지는 변형은 없는 목록만 null로 두고 실패는 그대로 올린다', async () => {
        quoteSummary.mockResolvedValueOnce(TOP_HOLDINGS_KOREAN);
        await expect(getYahooTopHoldingsOrThrow('SOXL')).resolves.toBeNull();
        quoteSummary.mockRejectedValueOnce(new Error('429'));
        await expect(getYahooTopHoldingsOrThrow('SOXL')).rejects.toThrow('429');
    });

    it('실패는 던지지 않고 null, E2E fake 모드는 요청하지 않는다', async () => {
        quoteSummary.mockRejectedValue(new Error('429'));
        await expect(getYahooTopHoldings('SOXL')).resolves.toBeNull();
        expect(console.warn).toHaveBeenCalledTimes(1);
        e2e.fake = true;
        quoteSummary.mockClear();
        await expect(getYahooTopHoldings('SOXL')).resolves.toBeNull();
        expect(quoteSummary).not.toHaveBeenCalled();
    });
});
