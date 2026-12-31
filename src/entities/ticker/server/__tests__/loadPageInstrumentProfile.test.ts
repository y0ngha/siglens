const { listing, isCurated, shorten } = vi.hoisted(() => ({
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

import { loadPageInstrumentProfile } from '../loadPageInstrumentProfile';

const KR = '100000.KS';
const INVERSE = { symbol: KR, name: 'KODEX 인버스' };

describe('loadPageInstrumentProfile', () => {
    beforeEach(() => {
        listing.mockReset();
        isCurated.mockReset().mockReturnValue(true);
        shorten.mockReset();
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
    });
});
