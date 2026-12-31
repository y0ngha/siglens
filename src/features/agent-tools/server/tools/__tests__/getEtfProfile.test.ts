vi.mock('server-only', () => ({}));

const mocks = vi.hoisted(() => ({
    getAssetInfo: vi.fn(),
    getAssetInfoStatic: vi.fn(),
    resolveKrxTickTable: vi.fn(),
    getFmpEtfProfile: vi.fn(),
    getYahooTopHoldings: vi.fn(),
}));
vi.mock('@/entities/ticker/server/getAssetInfo', () => ({
    getAssetInfo: mocks.getAssetInfo,
}));
vi.mock('@/entities/ticker/server/getAssetInfoStatic', () => ({
    getAssetInfoStatic: mocks.getAssetInfoStatic,
}));
vi.mock('@/entities/ticker/server/resolveKrxTickTable', () => ({
    resolveKrxTickTable: mocks.resolveKrxTickTable,
    peekKrxTickTable: vi.fn(),
}));
vi.mock('@/shared/api/fmp/etfProfileClient', () => ({
    getFmpEtfProfile: mocks.getFmpEtfProfile,
}));
vi.mock('@/shared/api/yahoo/yahooTopHoldingsSource', () => ({
    getYahooTopHoldings: mocks.getYahooTopHoldings,
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AGGREGATE_RESULT_MAX_CHARS } from '@/features/agent-tools/lib/truncate';
import { getEtfProfileTool } from '@/features/agent-tools/server/tools/getEtfProfile';
import { ETF_PROFILE_NOTES as NOTES } from '@/features/agent-tools/spec/getEtfProfile';
import type { FmpEtfProfile } from '@/shared/api/fmp/etfProfileClient';
import type { YahooFundHoldings } from '@/shared/api/yahoo/yahooTopHoldingsSource';
import type { AssetInfo } from '@/shared/lib/types';
import { makeToolRuntime, toolContext } from './fixtures/toolRuntime';

const PROFILE: FmpEtfProfile = {
    name: 'Direxion Daily Semiconductor Bull 3X Shares',
    issuer: 'Direxion',
    expenseRatioPct: 0.7512,
    aum: 12_841_663_210,
    nav: 41.27816,
    navCurrency: 'USD',
    inceptionDate: '2010-03-11',
    assetClass: 'Equity',
    domicile: 'US',
    holdingsCount: 42,
    description: 'Seeks 300% of the daily performance of the index.',
    updatedAt: '2027-01-05T03:12:48.873Z',
    sectorWeights: [{ name: 'Technology', weightPct: 99.1188 }],
    countryWeights: [{ name: 'United States', weightPct: 88.41 }],
};
const MIX = { stockPct: 54.09, bondPct: 3.44, cashPct: 42.47, otherPct: 0 };
const HOLDINGS: YahooFundHoldings = {
    holdings: [{ symbol: 'NVDA', name: 'NVIDIA Corp', weightPct: 7.21 }],
    assetMix: MIX,
};

const asset = (
    symbol: string,
    name: string,
    over: Partial<AssetInfo> = {}
): AssetInfo => ({ symbol, name, ...over }) as AssetInfo;

/** 이름 조회 두 길(도구와 상품 종류 로더)이 같은 자산을 본다. */
function list(info: AssetInfo | null): void {
    mocks.getAssetInfo.mockResolvedValue(info);
    mocks.getAssetInfoStatic.mockResolvedValue(info);
}

const run = (symbol: string, runtime = makeToolRuntime()) =>
    getEtfProfileTool({ symbol }, toolContext(), runtime) as Promise<
        Record<string, unknown>
    >;

beforeEach(() => {
    vi.resetAllMocks();
    mocks.getFmpEtfProfile.mockResolvedValue(PROFILE);
    mocks.getYahooTopHoldings.mockResolvedValue(HOLDINGS);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('getEtfProfileTool: 미국 상장', () => {
    it('프로필, 보유 종목, 배수를 한 결과로 싣고 일일 재조정을 알린다', async () => {
        list(asset('SOXL', 'Direxion Daily Semiconductor Bull 3X Shares'));
        const result = await run('soxl');
        expect(result).toEqual({
            asOf: expect.any(String),
            source: 'market data provider and Yahoo Finance fund data',
            symbol: 'SOXL',
            name: 'Direxion Daily Semiconductor Bull 3X Shares',
            kind: 'leveraged_etf',
            issuer: 'Direxion',
            expenseRatioPct: 0.7512,
            aum: 12_841_663_210,
            nav: 41.27816,
            navCurrency: 'USD',
            inceptionDate: '2010-03-11',
            assetClass: 'Equity',
            holdingsCount: 42,
            leverage: 3,
            inverse: false,
            tracks: null,
            description: PROFILE.description,
            assetMix: MIX,
            sectorWeights: [{ name: 'Technology', weightPct: 99.12 }],
            countryWeights: [{ name: 'United States', weightPct: 88.41 }],
            topHoldings: HOLDINGS.holdings,
            profileUpdatedAt: '2027-01-05T03:12:48.873Z',
            notes: [NOTES.dailyReset, NOTES.directHoldings],
        });
        expect(mocks.getFmpEtfProfile).toHaveBeenCalledWith('SOXL');
    });

    it('역방향 상품은 음수 배수와 inverse를 준다', async () => {
        list(asset('SQQQ', 'ProShares UltraPro Short QQQ -3x Shares'));
        await expect(run('SQQQ')).resolves.toMatchObject({
            kind: 'inverse_etf',
            leverage: -3,
            inverse: true,
        });
    });

    it('이름에 배수가 없는 레버리지 상품은 배수를 지어내지 않는다', async () => {
        list(asset('TQQQ', 'ProShares UltraPro QQQ'));
        const result = await run('TQQQ');
        expect(result).toMatchObject({ kind: 'leveraged_etf', leverage: null });
        expect(result.notes).toEqual([
            NOTES.dailyReset,
            NOTES.multipleUnknown,
            NOTES.directHoldings,
        ]);
    });

    it('평범한 ETF에는 재조정 안내가 없고 추종 대상은 이름이 말할 때만 싣는다', async () => {
        list(asset('IVV', 'iShares S&P 500 ETF'));
        await expect(run('IVV')).resolves.toMatchObject({
            kind: 'etf',
            leverage: null,
            inverse: false,
            tracks: 'S&P 500',
            notes: [],
        });
    });

    it('이름으로는 회사 같아도 공급자가 ETF라고 하면 ETF다', async () => {
        list(asset('GBTC', 'Grayscale Bitcoin Trust'));
        await expect(run('GBTC')).resolves.toMatchObject({
            kind: 'etf',
            leverage: null,
            inverse: null,
            issuer: 'Direxion',
            notes: [NOTES.structureUnknown],
        });
    });

    it('공급자가 ETF로 모르는 회사는 not_etf이고 보유 종목을 묻지 않는다', async () => {
        list(asset('AAPL', 'Apple Inc.'));
        mocks.getFmpEtfProfile.mockResolvedValue(null);
        await expect(run('AAPL')).resolves.toEqual({
            symbol: 'AAPL',
            available: false,
            reason: 'not_etf',
        });
        expect(mocks.getYahooTopHoldings).not.toHaveBeenCalled();
    });

    it('공급자에 없지만 이름이 펀드면 not_etf라고 하지 않는다', async () => {
        list(asset('NEWX', 'iShares Brand New ETF'));
        mocks.getFmpEtfProfile.mockResolvedValue(null);
        await expect(run('NEWX')).resolves.toMatchObject({
            name: 'iShares Brand New ETF',
            kind: 'etf',
            issuer: null,
            sectorWeights: null,
            notes: [NOTES.profileMissing],
        });
    });

    it('모르는 심볼과, 이름 조회 장애 중의 빈 프로필을 가른다', async () => {
        mocks.getFmpEtfProfile.mockResolvedValue(null);
        list(null);
        await expect(run('ZZZZ')).resolves.toMatchObject({
            reason: 'unknown_symbol',
        });
        mocks.getAssetInfo.mockRejectedValue(new Error('db'));
        await expect(run('ZZZZ')).resolves.toMatchObject({ reason: 'not_etf' });
    });

    it('상품 종류를 못 읽어도 프로필은 내고 배수를 모른다고 알린다', async () => {
        list(null);
        await expect(run('SOXL')).resolves.toMatchObject({
            issuer: 'Direxion',
            kind: 'etf',
            leverage: null,
            inverse: null,
            notes: [NOTES.structureUnknown],
        });
    });

    it('프로필을 못 읽으면 ETF가 아니라고 하지 않고 실패로 답한다', async () => {
        list(asset('SOXL', 'Direxion Daily Semiconductor Bull 3X Shares'));
        mocks.getFmpEtfProfile.mockRejectedValue(new Error('FMP 429'));
        await expect(run('SOXL')).resolves.toEqual({
            symbol: 'SOXL',
            available: false,
            reason: 'provider_failed',
        });
    });

    it('늦은 프로필은 실패로, 늦은 보유 종목은 null로 답한다', async () => {
        vi.useFakeTimers();
        try {
            list(asset('IVV', 'iShares S&P 500 ETF'));
            const never = new Promise<never>(() => undefined);
            mocks.getYahooTopHoldings.mockReturnValue(never);
            const holdingsLate = run('IVV');
            await vi.advanceTimersByTimeAsync(8_000);
            await expect(holdingsLate).resolves.toMatchObject({
                issuer: 'Direxion',
                topHoldings: null,
                notes: [NOTES.holdingsMissing],
            });
            mocks.getFmpEtfProfile.mockReturnValue(never);
            const profileLate = run('IVV');
            await vi.advanceTimersByTimeAsync(15_000);
            await expect(profileLate).resolves.toMatchObject({
                reason: 'provider_failed',
            });
        } finally {
            vi.useRealTimers();
        }
    });

    it('못 읽은 비중과 보유 종목은 무엇인지 이름을 알린다', async () => {
        list(asset('IVV', 'iShares S&P 500 ETF'));
        mocks.getFmpEtfProfile.mockResolvedValue({
            ...PROFILE,
            sectorWeights: [],
            countryWeights: null,
        });
        mocks.getYahooTopHoldings.mockResolvedValue(null);
        await expect(run('IVV')).resolves.toMatchObject({
            sectorWeights: [],
            countryWeights: null,
            topHoldings: null,
            notes: [
                NOTES.weightsMissing(['countryWeights']),
                NOTES.holdingsMissing,
            ],
        });
    });

    it('비공식 출처를 쓸 수 없으면 Yahoo를 부르지 않는다', async () => {
        list(asset('IVV', 'iShares S&P 500 ETF'));
        await expect(
            run('IVV', makeToolRuntime({ allowUnofficialSources: false }))
        ).resolves.toMatchObject({ topHoldings: null });
        expect(mocks.getYahooTopHoldings).not.toHaveBeenCalled();
    });

    it('비중이 상한과 같은 수면 뺀 수를 싣지 않는다', async () => {
        list(asset('IVV', 'iShares S&P 500 ETF'));
        const weights = Array.from({ length: 13 }, (_, i) => ({
            name: `W${i}`,
            weightPct: 5,
        }));
        mocks.getFmpEtfProfile.mockResolvedValue({
            ...PROFILE,
            sectorWeights: weights.slice(1),
            countryWeights: weights,
        });
        const result = await run('IVV');
        expect(result).not.toHaveProperty('sectorsOmitted');
        expect(result.countriesOmitted).toBe(1);
    });

    describe('주식이 아닌 것을 담는 펀드', () => {
        const mix = (over: Partial<typeof MIX>) => ({
            stockPct: 0,
            bondPct: 0,
            cashPct: 0,
            otherPct: 0,
            ...over,
        });
        const CASH = [{ name: 'Cash & Others', weightPct: 100 }];
        const profile = (over: Partial<FmpEtfProfile>) =>
            mocks.getFmpEtfProfile.mockResolvedValue({ ...PROFILE, ...over });
        const holds = (value: YahooFundHoldings | null) =>
            mocks.getYahooTopHoldings.mockResolvedValue(value);

        it('금 펀드는 현금 섹터를 빼고 자산 구성과 이유를 싣는다', async () => {
            list(asset('GLD', 'SPDR Gold Shares'));
            profile({
                assetClass: 'Commodities',
                holdingsCount: 0,
                sectorWeights: CASH,
                countryWeights: [],
            });
            holds({ holdings: [], assetMix: mix({ otherPct: 100 }) });
            const result = await run('GLD');
            expect(result).toMatchObject({
                assetMix: mix({ otherPct: 100 }),
                countryWeights: [],
                topHoldings: [],
                notes: [NOTES.notStocks],
            });
            expect(result).not.toHaveProperty('sectorWeights');
        });

        it.each([
            [
                '현금 95%',
                { sectorWeights: [{ name: 'Cash & Others', weightPct: 95 }] },
                null,
                true,
            ],
            [
                '현금 94.9%인 주식 펀드',
                { sectorWeights: [{ name: 'Cash & Others', weightPct: 94.9 }] },
                null,
                false,
            ],
            [
                '채권 펀드',
                { assetClass: 'Fixed Income' },
                mix({ bondPct: 99.56 }),
                true,
            ],
            [
                '자산군만 아는 채권 펀드',
                {
                    assetClass: 'Fixed Income',
                    sectorWeights: [
                        { name: 'Government', weightPct: 90.1 },
                        { name: 'Industrials', weightPct: 9.9 },
                    ],
                },
                null,
                true,
            ],
            [
                '자산 구성을 못 읽은 부동산 주식 펀드',
                {
                    assetClass: 'Real Estate',
                    sectorWeights: [
                        { name: 'Real Estate', weightPct: 99 },
                        { name: 'Cash & Others', weightPct: 1 },
                    ],
                },
                null,
                false,
            ],
            [
                '업종 합이 10%면 주식을 담은 것으로 보는 펀드',
                {
                    assetClass: 'Multi-Asset',
                    sectorWeights: [
                        { name: 'Government', weightPct: 90 },
                        { name: 'Technology', weightPct: 6 },
                        { name: 'Energy', weightPct: 4 },
                    ],
                },
                null,
                false,
            ],
            [
                '현금이 95%에 못 미치는 역방향 펀드',
                {
                    sectorWeights: [
                        { name: 'Cash & Others', weightPct: 80 },
                        { name: 'Technology', weightPct: 20 },
                    ],
                },
                mix({ stockPct: -36.41, cashPct: 136.41 }),
                true,
            ],
            [
                '스왑으로 오르는 데 거는 주식 펀드',
                {},
                mix({ cashPct: 40, otherPct: 60 }),
                false,
            ],
            [
                '주식 몫이 있는 혼합형',
                { assetClass: 'Multi-Asset' },
                mix({ stockPct: 60, bondPct: 40 }),
                false,
            ],
            [
                '자산군을 모르고 보유 종목이 0인 펀드',
                { assetClass: null, holdingsCount: 0, sectorWeights: [] },
                null,
                true,
            ],
            [
                '자산군도 보유 종목 수도 모르는 펀드',
                {
                    assetClass: null,
                    holdingsCount: null,
                    sectorWeights: [],
                },
                null,
                false,
            ],
        ] as const)('%s', async (_label, over, assetMix, outside) => {
            list(asset('IVV', 'iShares S&P 500 ETF'));
            profile({ ...over } as Partial<FmpEtfProfile>);
            holds({ holdings: [], assetMix });
            const result = await run('IVV');
            expect('sectorWeights' in result).toBe(!outside);
            expect((result.notes as string[]).includes(NOTES.notStocks)).toBe(
                outside
            );
        });

        it('뺀 섹터 목록은 못 읽은 것으로 적지 않는다', async () => {
            list(asset('GLD', 'SPDR Gold Shares'));
            profile({ assetClass: 'Commodities', sectorWeights: null });
            holds({ holdings: [], assetMix: null });
            await expect(run('GLD')).resolves.toMatchObject({
                notes: [NOTES.notStocks],
            });
        });
    });

    it('이름 조회가 늦으면 이름 없이 프로필로 답한다', async () => {
        vi.useFakeTimers();
        try {
            list(null);
            mocks.getAssetInfo.mockReturnValue(new Promise(() => undefined));
            const pending = run('SOXL');
            await vi.advanceTimersByTimeAsync(5_000);
            await expect(pending).resolves.toMatchObject({
                name: PROFILE.name,
                issuer: 'Direxion',
            });
        } finally {
            vi.useRealTimers();
        }
    });

    it('코인은 공급자에 묻지 않고 not_etf다', async () => {
        list(asset('BTCUSD', 'Bitcoin', { marketProfile: 'crypto' }));
        await expect(run('BTCUSD')).resolves.toMatchObject({
            reason: 'not_etf',
        });
        expect(mocks.getFmpEtfProfile).not.toHaveBeenCalled();
    });

    it('긴 설명과 목록은 잘라 종합 결과 상한 안에 든다', async () => {
        list(asset('SOXL', 'Direxion Daily Semiconductor Bull 3X Shares'));
        const weights = Array.from({ length: 40 }, (_, i) => ({
            name: `United Arab Emirates and others ${i}`,
            weightPct: 12.3456,
        }));
        mocks.getFmpEtfProfile.mockResolvedValue({
            ...PROFILE,
            description: '"설명" '.repeat(400),
            sectorWeights: weights,
            countryWeights: weights,
        });
        mocks.getYahooTopHoldings.mockResolvedValue({
            assetMix: MIX,
            holdings: Array.from({ length: 25 }, (_, i) => ({
                symbol: `HOLD${i}`,
                name: 'Taiwan Semiconductor Manufacturing Co Ltd ADR',
                weightPct: 12.34,
            })),
        });
        const result = await run('SOXL');
        expect(result.sectorWeights).toHaveLength(12);
        expect(result.countryWeights).toHaveLength(12);
        expect(result).toMatchObject({
            sectorsOmitted: 28,
            countriesOmitted: 28,
        });
        expect(result.topHoldings).toHaveLength(10);
        expect(Array.from(String(result.description))).toHaveLength(600);
        expect(String(result.description).endsWith('…')).toBe(true);
        expect(JSON.stringify(result).length).toBeLessThan(
            AGGREGATE_RESULT_MAX_CHARS
        );
    });
});

describe('getEtfProfileTool: 한국 상장', () => {
    it('상장 유형이 펀드면 FMP를 묻지 않고 없는 값을 알린다', async () => {
        list(
            asset('122630.KS', 'Samsung KODEX Leverage', {
                koreanName: 'KODEX 레버리지',
            })
        );
        mocks.resolveKrxTickTable.mockResolvedValue('etp');
        await expect(run('122630.KS')).resolves.toMatchObject({
            name: 'KODEX 레버리지',
            kind: 'leveraged_etf',
            leverage: null,
            inverse: false,
            issuer: null,
            expenseRatioPct: null,
            topHoldings: HOLDINGS.holdings,
            notes: [
                NOTES.dailyReset,
                NOTES.multipleUnknown,
                NOTES.directHoldings,
                NOTES.koreanFund,
            ],
        });
        expect(mocks.getFmpEtfProfile).not.toHaveBeenCalled();
    });

    it('이름이 무엇이든 상장 유형이 주식이면 not_etf다', async () => {
        list(asset('005930.KS', 'KODEX 같은 이름'));
        mocks.resolveKrxTickTable.mockResolvedValue('share');
        await expect(run('005930.KS')).resolves.toMatchObject({
            reason: 'not_etf',
        });
    });

    it('상품 종류가 늦으면 모르는 것으로 두고 답한다', async () => {
        vi.useFakeTimers();
        try {
            list(asset('069500.KS', 'KODEX 200'));
            mocks.resolveKrxTickTable.mockResolvedValue('etp');
            mocks.getAssetInfoStatic.mockReturnValue(
                new Promise(() => undefined)
            );
            const pending = run('069500.KS');
            await vi.advanceTimersByTimeAsync(4_000);
            await expect(pending).resolves.toMatchObject({
                kind: 'etf',
                inverse: null,
            });
        } finally {
            vi.useRealTimers();
        }
    });

    it('상장 유형이 늦으면 기다리지 않고 실패로 답하며 시간 초과를 남긴다', async () => {
        vi.useFakeTimers();
        try {
            list(asset('069500.KS', 'KODEX 200'));
            mocks.resolveKrxTickTable.mockReturnValue(
                new Promise(() => undefined)
            );
            const pending = run('069500.KS');
            await vi.advanceTimersByTimeAsync(8_000);
            await expect(pending).resolves.toMatchObject({
                reason: 'provider_failed',
            });
            expect(console.error).toHaveBeenCalledWith(
                '[AgentTool]',
                'get_etf_profile',
                'listing type failed, degrading',
                expect.objectContaining({ errorName: 'TimeoutError' })
            );
        } finally {
            vi.useRealTimers();
        }
    });

    it('상장 유형을 못 읽으면 실패로 답한다', async () => {
        list(asset('069500.KS', 'KODEX 200'));
        mocks.resolveKrxTickTable.mockRejectedValue(new Error('yahoo'));
        await expect(run('069500.KS')).resolves.toMatchObject({
            reason: 'provider_failed',
        });
    });
});
