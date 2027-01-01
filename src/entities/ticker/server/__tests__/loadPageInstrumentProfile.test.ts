const { listing, etfFlag, isCurated, shorten } = vi.hoisted(() => ({
    etfFlag: vi.fn(),
    listing: vi.fn(),
    isCurated: vi.fn(),
    shorten: vi.fn(),
}));
vi.mock('@/entities/symbol-indexability/lib/isCuratedSymbol', () => ({
    isCuratedSymbol: isCurated,
}));
vi.mock('@/shared/cache/buildDegradedRevalidate', () => ({
    shortenRevalidateForRuntimeDegrade: shorten,
}));
vi.mock('@/entities/ticker/server/resolveKrxTickTable', () => ({
    resolveKrxTickTableStatic: listing,
}));

vi.mock('@/entities/ticker/server/resolveUsEtfFlag', () => ({
    resolveUsEtfFlagStatic: etfFlag,
}));

import {
    loadPageInstrument,
    loadPageInstrumentProfile,
} from '../loadPageInstrumentProfile';

const KR = '100000.KS';
const INVERSE = { symbol: KR, name: 'KODEX 인버스' };

describe('loadPageInstrumentProfile', () => {
    beforeEach(() => {
        listing.mockReset();
        etfFlag.mockReset();
        isCurated.mockReset().mockReturnValue(true);
        shorten.mockReset();
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('국내 상장은 렌더 경로의 상장 유형으로 펀드인지를 정한다', async () => {
        listing.mockResolvedValueOnce('etp').mockResolvedValueOnce('share');
        await expect(loadPageInstrumentProfile(KR, INVERSE)).resolves.toEqual({
            kind: 'inverse_etf',
        });
        await expect(loadPageInstrumentProfile(KR, INVERSE)).resolves.toEqual({
            kind: 'stock',
        });
        expect(listing).toHaveBeenCalledWith(KR);
        expect(shorten).not.toHaveBeenCalled();
    });

    it.each([
        ['큐레이션 종목', true, 1],
        ['롱테일', false, 0],
    ])(
        '상장 유형을 읽지 못하면 로그를 남기고 종류를 넘기지 않는다 — %s의 revalidate 단축 %s',
        async (_label, curated, shortened) => {
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
            isCurated.mockReturnValue(curated);
            listing.mockRejectedValue(new Error('yahoo down'));
            await expect(loadPageInstrumentProfile(KR, INVERSE)).resolves.toBe(
                undefined
            );
            expect(warn).toHaveBeenCalledTimes(1);
            expect(isCurated).toHaveBeenCalledWith(KR);
            expect(shorten).toHaveBeenCalledTimes(shortened);
            warn.mockRestore();
        }
    );

    it('Next의 제어 흐름 오류는 삼키지 않는다', async () => {
        const dynamicUsage = Object.assign(new Error('dynamic'), {
            digest: 'DYNAMIC_SERVER_USAGE',
        });
        listing.mockRejectedValue(dynamicUsage);
        await expect(loadPageInstrumentProfile(KR, INVERSE)).rejects.toBe(
            dynamicUsage
        );
        expect(shorten).not.toHaveBeenCalled();
    });

    it('다른 시장은 상장 유형을 읽지 않는다', async () => {
        await expect(
            loadPageInstrumentProfile('SDS', {
                symbol: 'SDS',
                name: 'ProShares UltraShort S&P500',
            })
        ).resolves.toEqual({ kind: 'inverse_etf', tracks: 'S&P 500' });
        expect(listing).not.toHaveBeenCalled();
        // 이름이 이미 펀드라고 하면 공급자에도 묻지 않는다.
        expect(etfFlag).not.toHaveBeenCalled();
    });

    it('이름이 펀드라고 말하지 않는 미국 종목은 공급자의 ETF 여부를 더한다', async () => {
        const trust = { symbol: 'GBTC', name: 'Grayscale Bitcoin Trust' };
        etfFlag.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
        await expect(loadPageInstrumentProfile('GBTC', trust)).resolves.toEqual(
            {
                kind: 'etf',
            }
        );
        await expect(loadPageInstrumentProfile('GBTC', trust)).resolves.toEqual(
            {
                kind: 'stock',
            }
        );
        expect(etfFlag).toHaveBeenCalledWith('GBTC', undefined);
    });

    it('공급자 값을 읽지 못하면 이름 규칙을 쓰되 정해지지 않았다고 알린다', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        etfFlag.mockRejectedValue(new Error('FMP 429'));
        await expect(
            loadPageInstrument('AAPL', {
                symbol: 'AAPL',
                name: 'Apple Inc.',
            })
        ).resolves.toEqual({ instrument: { kind: 'stock' }, settled: false });
        expect(warn).toHaveBeenCalledTimes(1);
    });

    it.each([false, undefined])(
        '공급자가 ETF가 아니라거나(false) 프로필이 없다고(undefined) 답하면 정해진 것이다: %s',
        async flag => {
            etfFlag.mockResolvedValue(flag);
            await expect(
                loadPageInstrument('AAPL', {
                    symbol: 'AAPL',
                    name: 'Apple Inc.',
                })
            ).resolves.toEqual({
                instrument: { kind: 'stock' },
                settled: true,
            });
        }
    );

    it('상장 유형을 읽지 못한 국내 상장도 정해지지 않은 것이다', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        listing.mockRejectedValueOnce(new Error('yahoo down'));
        await expect(loadPageInstrument(KR, INVERSE)).resolves.toEqual({
            instrument: undefined,
            settled: false,
        });
        listing.mockResolvedValueOnce('etp');
        await expect(loadPageInstrument(KR, INVERSE)).resolves.toEqual({
            instrument: { kind: 'inverse_etf' },
            settled: true,
        });
    });

    it('공급자 값을 읽다 난 Next의 제어 흐름 오류도 올린다', async () => {
        const dynamicUsage = Object.assign(new Error('dynamic'), {
            digest: 'DYNAMIC_SERVER_USAGE',
        });
        etfFlag.mockRejectedValue(dynamicUsage);
        await expect(
            loadPageInstrumentProfile('AAPL', {
                symbol: 'AAPL',
                name: 'Apple Inc.',
            })
        ).rejects.toBe(dynamicUsage);
    });
});
