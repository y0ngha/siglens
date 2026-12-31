const m = vi.hoisted(() => ({
    assetInfo: vi.fn(),
    uncached: vi.fn(),
    readName: vi.fn(),
    listing: vi.fn(),
    peekListing: vi.fn(),
}));
vi.mock('@/entities/ticker/server/resolveKrxTickTable', () => ({
    resolveKrxTickTable: m.listing,
    peekKrxTickTable: m.peekListing,
}));
vi.mock('@/entities/ticker/server/getAssetInfo', () => ({
    getAssetInfo: m.uncached,
}));
vi.mock('@/entities/ticker/server/getAssetInfoStatic', () => ({
    getAssetInfoStatic: m.assetInfo,
}));
vi.mock('@/entities/ticker/server/assetInfoPersistence', () => ({
    readFromDatabase: m.readName,
}));
// 한글명을 읽는 것은 국내 상장뿐인데 정본 표에는 아직 국내 종목이 없다.
vi.mock('@/shared/config/canonical-korean-names', () => ({
    CANONICAL_KOREAN_NAMES: new Map([['100000.KS', '샘플 인버스']]),
}));

import { runWithoutServerLlm } from '@/shared/lib/serverLlmPolicy';
import {
    loadInstrumentProfile,
    loadInstrumentProfileForPeek,
    loadStoredInstrumentProfile,
} from '../loadInstrumentProfile';

const SOXL = {
    symbol: 'SOXL',
    name: 'Direxion Daily Semiconductor Bull 3X Shares',
};
const LEVERAGED = { kind: 'leveraged_etf', leverage: 3 };

describe('loadInstrumentProfile', () => {
    beforeEach(() => {
        m.assetInfo.mockReset().mockResolvedValue(null);
        m.uncached.mockReset().mockResolvedValue(null);
    });

    it('페이지와 같은 캐시된 자산 정보를 대문자 심볼로 읽어 판별한다', async () => {
        m.assetInfo.mockResolvedValue(SOXL);
        await expect(loadInstrumentProfile('soxl', 'share')).resolves.toEqual(
            LEVERAGED
        );
        expect(m.assetInfo).toHaveBeenCalledWith('SOXL');
        expect(m.uncached).not.toHaveBeenCalled();
    });

    it('서버 키 LLM을 못 쓰는 흐름에서는 공유 캐시를 채우지 않고 바로 읽는다', async () => {
        m.uncached.mockResolvedValue(SOXL);
        await expect(
            runWithoutServerLlm(() => loadInstrumentProfile('soxl', 'share'))
        ).resolves.toEqual(LEVERAGED);
        expect(m.uncached).toHaveBeenCalledWith('SOXL');
        expect(m.assetInfo).not.toHaveBeenCalled();
    });

    it.each(['../etc', '', 'A'.repeat(40)])(
        '종목 형식이 아니면(%j) 아무것도 읽지 않고 undefined다',
        async symbol => {
            await expect(loadInstrumentProfile(symbol, 'share')).resolves.toBe(
                undefined
            );
            expect(m.assetInfo).not.toHaveBeenCalled();
            expect(m.uncached).not.toHaveBeenCalled();
        }
    );

    it('모르는 종목이면 티커로 추측하지 않고 undefined다', async () => {
        await expect(
            loadInstrumentProfile('TQQQ', 'share')
        ).resolves.toBeUndefined();
    });

    it('읽기가 실패하면 로그를 남기고 undefined다', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        m.assetInfo.mockRejectedValue(new Error('down'));
        await expect(
            loadInstrumentProfile('SOXL', 'share')
        ).resolves.toBeUndefined();
        expect(warn).toHaveBeenCalledTimes(1);
        warn.mockRestore();
    });
});

describe('loadInstrumentProfile — 국내 상장', () => {
    const KR = '100000.KS';

    beforeEach(() => {
        m.assetInfo
            .mockReset()
            .mockResolvedValue({ symbol: KR, name: 'KODEX 인버스' });
        m.listing.mockReset();
        m.peekListing.mockReset().mockResolvedValue(undefined);
    });

    it('호출부가 준 상장 유형으로 펀드인지를 정하고 스스로 조회하지 않는다', async () => {
        await expect(loadInstrumentProfile(KR, 'etp')).resolves.toEqual({
            kind: 'inverse_etf',
        });
        await expect(loadInstrumentProfile(KR, 'share')).resolves.toEqual({
            kind: 'stock',
        });
        expect(m.listing).not.toHaveBeenCalled();
    });

    it('이름을 읽지 못해도 상장 유형이 ETF·ETN이면 etf다', async () => {
        m.assetInfo.mockResolvedValue(null);
        await expect(loadInstrumentProfile(KR, 'etp')).resolves.toEqual({
            kind: 'etf',
        });
    });

    it('읽는 도구는 캐시된 상장 유형으로 쓰는 쪽과 같은 값을 내고 조회하지 않는다', async () => {
        m.peekListing.mockResolvedValue('etp');
        await expect(loadInstrumentProfileForPeek(KR)).resolves.toEqual(
            await loadInstrumentProfile(KR, 'etp')
        );
        expect(m.peekListing).toHaveBeenCalledWith(KR);
        expect(m.listing).not.toHaveBeenCalled();
    });

    it('읽는 도구는 상장 유형이 캐시에 없으면 조회하지 않고 종류 없이 읽는다', async () => {
        await expect(loadInstrumentProfileForPeek(KR)).resolves.toBe(undefined);
        expect(m.listing).not.toHaveBeenCalled();
    });
});

describe('loadStoredInstrumentProfile', () => {
    beforeEach(() => {
        m.assetInfo.mockReset();
        m.readName.mockReset().mockResolvedValue(null);
        m.listing.mockReset();
        m.peekListing.mockReset().mockResolvedValue(undefined);
    });

    it('저장된 이름만 읽고 캐시된 자산 정보 읽기를 부르지 않는다', async () => {
        m.readName.mockResolvedValue(SOXL);
        await expect(
            loadStoredInstrumentProfile('soxl', 'us-equity')
        ).resolves.toEqual(LEVERAGED);
        expect(m.readName).toHaveBeenCalledWith('SOXL');
        expect(m.assetInfo).not.toHaveBeenCalled();
    });

    it('코인과 지수 별칭은 DB를 읽지 않고, 저장된 이름이 없으면 undefined다', async () => {
        await expect(
            loadStoredInstrumentProfile('BTCUSD', 'crypto')
        ).resolves.toEqual({ kind: 'crypto' });
        await expect(
            loadStoredInstrumentProfile('GSPC', 'us-equity')
        ).resolves.toEqual({ kind: 'stock' });
        expect(m.readName).not.toHaveBeenCalled();
        await expect(
            loadStoredInstrumentProfile('TQQQ', 'us-equity')
        ).resolves.toBeUndefined();
    });

    it('국내 상장은 이미 캐시된 상장 유형만 읽고, 정본 한글명을 덮어 판별한다', async () => {
        m.peekListing.mockResolvedValue('etp');
        m.readName.mockResolvedValue({
            symbol: '100000.KS',
            name: 'Sample ETF',
            koreanName: '샘플 ETF',
        });
        await expect(
            loadStoredInstrumentProfile('100000.KS', 'kr-equity')
        ).resolves.toEqual({ kind: 'inverse_etf' });
        expect(m.listing).not.toHaveBeenCalled();
    });

    it('상장 유형이 캐시에 없으면 조회하지 않고 undefined다', async () => {
        m.readName.mockResolvedValue({
            symbol: '100000.KS',
            name: 'KODEX 인버스',
        });
        await expect(
            loadStoredInstrumentProfile('100000.KS', 'kr-equity')
        ).resolves.toBeUndefined();
        expect(m.listing).not.toHaveBeenCalled();
    });
});
