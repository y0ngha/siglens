vi.mock('server-only', () => ({}));

const { fmpGet, cache } = vi.hoisted(() => ({
    fmpGet: vi.fn(),
    cache: { calls: [] as { key: string; ttl: number }[] },
}));
vi.mock('@/shared/api/fmp/httpClient', () => ({ fmpGet }));
vi.mock('@/shared/cache/getOrSetCache', () => ({
    getOrSetCache: async (
        key: string,
        ttl: (value: unknown) => number,
        fetcher: () => Promise<unknown>
    ) => {
        const value = await fetcher();
        cache.calls = [...cache.calls, { key, ttl: ttl(value) }];
        return value;
    },
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    getFmpEtfProfile,
    normalizeCountryWeights,
    normalizeEtfInfo,
    normalizeSectorWeights,
} from '@/shared/api/fmp/etfProfileClient';
import {
    ETF_COUNTRIES_SPY,
    ETF_INFO_GLD,
    ETF_INFO_TQQQ,
    ETF_SECTORS_TQQQ,
} from './fixtures/etfProfile';

type Responses = Partial<
    Record<
        'etf/info' | 'etf/sector-weightings' | 'etf/country-weightings',
        unknown
    >
>;

/** 엔드포인트별 응답. `Error`를 주면 던진다. */
function respond(over: Responses = {}): void {
    const responses: Record<string, unknown> = {
        'etf/info': ETF_INFO_TQQQ,
        'etf/sector-weightings': ETF_SECTORS_TQQQ,
        'etf/country-weightings': ETF_COUNTRIES_SPY,
        ...over,
    };
    fmpGet.mockImplementation(async (path: string) => {
        const body = responses[path];
        if (body instanceof Error) throw body;
        return body;
    });
}

beforeEach(() => {
    fmpGet.mockReset();
    cache.calls = [];
    respond();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

const HOUR = 3600;

describe('getFmpEtfProfile', () => {
    it('세 응답을 한 프로필로 합치고 비중은 큰 순서로 둔다', async () => {
        await expect(getFmpEtfProfile('tqqq')).resolves.toEqual({
            name: 'ProShares UltraPro QQQ',
            issuer: 'ProShares',
            expenseRatioPct: 0.94,
            aum: 32_951_380_654,
            nav: 51.86,
            navCurrency: 'USD',
            inceptionDate: '2010-02-09',
            assetClass: 'Equity',
            domicile: 'US',
            holdingsCount: 123,
            description: ETF_INFO_TQQQ[0]?.description,
            updatedAt: '2026-12-31T03:25:40.088Z',
            sectorWeights: ETF_SECTORS_TQQQ.map(row => ({
                name: row.sector,
                weightPct: row.weightPercentage,
            })),
            countryWeights: [
                { name: 'United States', weightPct: 99.48 },
                { name: 'Switzerland', weightPct: 0.27 },
                { name: 'Ireland', weightPct: 0.03 },
            ],
        });
        expect(cache.calls).toEqual([
            { key: 'etf:profile:v1:TQQQ', ttl: 24 * HOUR },
        ]);
        expect(fmpGet.mock.calls.map(([path]) => path).toSorted()).toEqual([
            'etf/country-weightings',
            'etf/info',
            'etf/sector-weightings',
        ]);
    });

    it('빈 etf/info는 ETF가 아니라는 뜻이고 비중을 더 묻지 않는다', async () => {
        respond({ 'etf/info': [] });
        await expect(getFmpEtfProfile('AAPL')).resolves.toBeNull();
        expect(fmpGet).toHaveBeenCalledTimes(1);
        expect(cache.calls).toEqual([
            { key: 'etf:profile:v1:AAPL', ttl: HOUR },
        ]);
    });

    it('국가 비중만 실패하면 그 필드만 null이고 짧게 캐시한다', async () => {
        respond({ 'etf/country-weightings': new Error('FMP 500') });
        await expect(getFmpEtfProfile('TQQQ')).resolves.toMatchObject({
            issuer: 'ProShares',
            countryWeights: null,
        });
        expect(cache.calls.at(0)?.ttl).toBe(600);
        expect(console.error).toHaveBeenCalledTimes(1);
    });

    it.each([
        ['실패하면', new Error('FMP 500')],
        ['비었으면', []],
    ])('섹터 비중이 %s etf/info의 섹터 목록을 쓴다', async (_label, body) => {
        respond({
            'etf/info': [
                {
                    ...ETF_INFO_GLD[0],
                    sectorsList: [{ industry: 'Gold', exposure: 100 }],
                },
            ],
            'etf/sector-weightings': body,
        });
        await expect(getFmpEtfProfile('TQQQ')).resolves.toMatchObject({
            sectorWeights: [{ name: 'Gold', weightPct: 100 }],
        });
        expect(cache.calls.at(0)?.ttl).toBe(24 * HOUR);
    });

    it.each([
        ['없으면', undefined],
        ['비었으면', []],
        ['읽을 행이 없으면', [{ industry: '', exposure: 1 }]],
    ])(
        'info의 섹터 목록도 %s 실패(null)와 값 없음([])을 가른다',
        async (_label, sectorsList) => {
            const bare = [{ ...ETF_INFO_GLD[0], sectorsList }];
            respond({
                'etf/info': bare,
                'etf/sector-weightings': new Error('FMP 500'),
            });
            await expect(getFmpEtfProfile('GLD')).resolves.toMatchObject({
                sectorWeights: null,
            });
            expect(cache.calls.at(0)?.ttl).toBe(600);
            respond({ 'etf/info': bare, 'etf/sector-weightings': [] });
            await expect(getFmpEtfProfile('GLD')).resolves.toMatchObject({
                sectorWeights: [],
            });
        }
    );

    it('etf/info가 실패하면 던져서 캐시하지 않는다', async () => {
        respond({ 'etf/info': new Error('FMP 429') });
        await expect(getFmpEtfProfile('TQQQ')).rejects.toThrow('FMP 429');
        expect(cache.calls).toEqual([]);
    });
});

describe('normalizeEtfInfo', () => {
    it('심볼 말고는 전부 없어도 null로 채운다', () => {
        expect(normalizeEtfInfo([{ symbol: 'XYZ' }])).toEqual({
            name: null,
            issuer: null,
            expenseRatioPct: null,
            aum: null,
            nav: null,
            navCurrency: null,
            inceptionDate: null,
            assetClass: null,
            domicile: null,
            holdingsCount: null,
            description: null,
            updatedAt: null,
            sectorWeights: null,
        });
    });

    it('모양이 다른 값은 추측하지 않고 null이다', () => {
        expect(
            normalizeEtfInfo([
                {
                    symbol: 'XYZ',
                    expenseRatio: '0.75',
                    assetsUnderManagement: Number.NaN,
                    inceptionDate: '2010-03-11T00:00:00Z',
                    updatedAt: '2027-01-05 03:12:48',
                    sectorsList: 'n/a',
                },
            ])
        ).toMatchObject({
            expenseRatioPct: null,
            aum: null,
            inceptionDate: '2010-03-11',
            updatedAt: null,
            sectorWeights: null,
        });
        expect(
            normalizeEtfInfo([{ symbol: 'XYZ', inceptionDate: 'unknown' }])
                ?.inceptionDate
        ).toBeNull();
    });

    it.each([
        ['오류 본문', { 'Error Message': 'Limit Reach' }, 'not an array'],
        ['문자열 행', ['x'], 'row is malformed'],
        ['심볼 없는 행', [{ name: 'x' }], 'row is malformed'],
    ])('%s은 ETF 아님이 아니라 장애라 던진다', (_label, raw, message) => {
        expect(() => normalizeEtfInfo(raw)).toThrow(message);
    });
});

describe('비중 정규화', () => {
    it('숫자와 퍼센트 문자열을 모두 읽고 읽지 못한 행만 버린다', () => {
        expect(
            normalizeCountryWeights([
                { country: 'Japan', weightPercentage: 12.5 },
                { country: 'Korea', weightPercentage: ' 20.25 % ' },
                { country: 'Nowhere', weightPercentage: 'n/a' },
                { country: '', weightPercentage: '3%' },
                { country: 'Blank', weightPercentage: '%' },
                null,
            ])
        ).toEqual([
            { name: 'Korea', weightPct: 20.25 },
            { name: 'Japan', weightPct: 12.5 },
        ]);
    });

    it('빈 배열은 값 없음이고, 전부 0%인 목록도 빈 목록이다', () => {
        expect(normalizeSectorWeights([])).toEqual([]);
        expect(
            normalizeSectorWeights([{ sector: 'Energy', weightPercentage: 0 }])
        ).toEqual([]);
    });

    it('배열이 아니거나 한 행도 읽지 못하면 던진다', () => {
        expect(() => normalizeSectorWeights({})).toThrow('not an array');
        expect(() => normalizeSectorWeights([{ foo: 1 }])).toThrow(
            'every row is malformed'
        );
    });
});
