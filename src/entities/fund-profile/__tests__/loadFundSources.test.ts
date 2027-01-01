vi.mock('server-only', () => ({}));
const m = vi.hoisted(() => ({
    profile: vi.fn(),
    holdings: vi.fn(),
    staticCache: vi.fn(),
}));
vi.mock('@/shared/api/fmp/etfProfileClient', () => ({
    getFmpEtfProfile: m.profile,
}));
vi.mock('@/shared/api/yahoo/yahooTopHoldingsSource', () => ({
    getYahooTopHoldingsOrThrow: m.holdings,
}));
vi.mock('@/shared/cache/staticSymbolCache', () => ({
    staticSymbolCache: m.staticCache,
}));

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    FUND_SOURCES_REVALIDATE_SECONDS,
    loadFundSources,
} from '../server/loadFundSources';
import { EQUITY_HOLDINGS, EQUITY_PROFILE } from './fundFixtures';

const OK = {
    profile: EQUITY_PROFILE,
    funds: EQUITY_HOLDINGS,
    profileFailed: false,
    holdingsFailed: false,
    weightsFailed: false,
};

describe('loadFundSources', () => {
    beforeEach(() => {
        m.profile.mockReset().mockResolvedValue(EQUITY_PROFILE);
        m.holdings.mockReset().mockResolvedValue(EQUITY_HOLDINGS);
        m.staticCache
            .mockReset()
            .mockImplementation((_key, _symbol, fetcher) => fetcher());
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('두 공급자를 각자의 데이터 캐시 항목으로 읽는다', async () => {
        await expect(loadFundSources('BRK.B', 'BRK-B')).resolves.toEqual(OK);
        expect(m.profile).toHaveBeenCalledWith('BRK-B');
        expect(m.holdings).toHaveBeenCalledWith('BRK.B');
        for (const key of [
            'fund-profile:etf-info',
            'fund-profile:top-holdings',
        ])
            expect(m.staticCache).toHaveBeenCalledWith(
                [key, 'BRK.B'],
                'BRK.B',
                expect.any(Function),
                [],
                FUND_SOURCES_REVALIDATE_SECONDS
            );
    });

    it('FMP 표기가 따로 없으면 종목 코드로 묻는다', async () => {
        await loadFundSources('SPY', undefined);
        expect(m.profile).toHaveBeenCalledWith('SPY');
    });

    it('한국 상장 펀드는 두 공급자에 묻지 않고 실패도 아니다', async () => {
        await expect(loadFundSources('069500.KS', undefined)).resolves.toEqual({
            ...OK,
            profile: null,
            funds: null,
        });
        expect(m.staticCache).not.toHaveBeenCalled();
    });

    it('한쪽이 실패해도 다른 쪽은 그대로 주고 어느 쪽인지 알린다', async () => {
        m.profile.mockRejectedValueOnce(new Error('FMP 429'));
        await expect(loadFundSources('SPY', undefined)).resolves.toEqual({
            ...OK,
            profile: null,
            profileFailed: true,
        });
        m.holdings.mockRejectedValueOnce(new Error('yahoo down'));
        await expect(loadFundSources('SPY', undefined)).resolves.toEqual({
            ...OK,
            funds: null,
            holdingsFailed: true,
        });
        expect(console.error).toHaveBeenCalledTimes(2);
    });

    it.each(['sectorWeights', 'countryWeights'] as const)(
        '%s를 읽지 못한 프로필은 캐시 스코프 밖으로 던져 굳지 않게 하고 값은 준다',
        async field => {
            const partial = { ...EQUITY_PROFILE, [field]: null };
            m.profile.mockResolvedValue(partial);
            await expect(loadFundSources('SPY', undefined)).resolves.toEqual({
                ...OK,
                profile: partial,
                weightsFailed: true,
            });
            await expect(
                m.staticCache.mock.results.at(0)?.value
            ).rejects.toThrow('etf profile without');
            expect(console.error).not.toHaveBeenCalled();
        }
    );

    it('Next의 제어 흐름 오류는 삼키지 않는다', async () => {
        const dynamicUsage = Object.assign(new Error('dynamic'), {
            digest: 'DYNAMIC_SERVER_USAGE',
        });
        m.profile.mockRejectedValue(dynamicUsage);
        await expect(loadFundSources('SPY', undefined)).rejects.toBe(
            dynamicUsage
        );
    });
});
