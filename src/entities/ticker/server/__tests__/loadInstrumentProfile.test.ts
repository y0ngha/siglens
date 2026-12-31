const m = vi.hoisted(() => ({ assetInfo: vi.fn(), readName: vi.fn() }));
vi.mock('@/entities/ticker/server/getAssetInfoStatic', () => ({
    getAssetInfoStatic: m.assetInfo,
}));
vi.mock('@/entities/ticker/server/assetInfoPersistence', () => ({
    readFromDatabase: m.readName,
}));

import { CANONICAL_KOREAN_NAMES } from '@/shared/config/canonical-korean-names';
import {
    loadInstrumentProfile,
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
    });

    it('페이지와 같은 캐시된 자산 정보를 대문자 심볼로 읽어 판별한다', async () => {
        m.assetInfo.mockResolvedValue(SOXL);
        await expect(loadInstrumentProfile('soxl')).resolves.toEqual(LEVERAGED);
        expect(m.assetInfo).toHaveBeenCalledWith('SOXL');
    });

    it('모르는 종목이면 티커로 추측하지 않고 undefined다', async () => {
        await expect(loadInstrumentProfile('TQQQ')).resolves.toBeUndefined();
    });

    it('읽기가 실패하면 로그를 남기고 undefined다', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        m.assetInfo.mockRejectedValue(new Error('down'));
        await expect(loadInstrumentProfile('SOXL')).resolves.toBeUndefined();
        expect(warn).toHaveBeenCalledTimes(1);
        warn.mockRestore();
    });
});

describe('loadStoredInstrumentProfile', () => {
    beforeEach(() => {
        m.assetInfo.mockReset();
        m.readName.mockReset().mockResolvedValue(null);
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
            loadStoredInstrumentProfile('VIX', 'us-equity')
        ).resolves.toEqual({ kind: 'stock' });
        expect(m.readName).not.toHaveBeenCalled();
        await expect(
            loadStoredInstrumentProfile('TQQQ', 'us-equity')
        ).resolves.toBeUndefined();
    });

    it('자산 정보 읽기와 같이 정본 한글명을 덮어 판별한다', async () => {
        const [symbol] = [...CANONICAL_KOREAN_NAMES.keys()];
        // 정본을 덮지 않으면 저장된 이름대로 펀드가 된다.
        m.readName.mockResolvedValue({
            symbol,
            name: 'Sample ETF',
            koreanName: '샘플 ETF',
        });
        const stored = await loadStoredInstrumentProfile(
            symbol ?? '',
            'us-equity'
        );
        expect(stored).toEqual({ kind: 'stock' });
    });
});
