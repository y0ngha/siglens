const { mockGetAssetInfoStatic, mockGetChipStatic } = vi.hoisted(() => ({
    mockGetAssetInfoStatic: vi.fn(),
    mockGetChipStatic: vi.fn(),
}));
vi.mock('@/entities/ticker/server/getAssetInfoStatic', () => ({
    getAssetInfoStatic: mockGetAssetInfoStatic,
}));
vi.mock('@/entities/bars/server/sessionBarsStaticCache', () => ({
    getSymbolHeaderSnapshotStatic: mockGetChipStatic,
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getSymbolHeaderSnapshotAction } from '../actions/getSymbolHeaderSnapshotAction';

const SNAPSHOT = {
    fearGreed: { score: 34, label: 'FEAR', confidence: 'full' },
    close: { price: 100, changePercent: 1, date: '2026-10-06' },
} as const;

describe('getSymbolHeaderSnapshotAction', () => {
    beforeEach(() => {
        mockGetAssetInfoStatic.mockReset();
        mockGetChipStatic.mockReset();
    });

    it('서버가 푼 자산의 시장 프로필·FMP 심볼로 레이아웃과 같은 칩 캐시를 읽는다', async () => {
        mockGetAssetInfoStatic.mockResolvedValue({
            symbol: '005930',
            name: 'Samsung',
            fmpSymbol: '005930.KS',
            marketProfile: 'kr-equity',
        });
        mockGetChipStatic.mockResolvedValue(SNAPSHOT);

        await expect(getSymbolHeaderSnapshotAction('005930')).resolves.toEqual(
            SNAPSHOT
        );
        expect(mockGetChipStatic).toHaveBeenCalledWith(
            '005930',
            'kr-equity',
            '005930.KS'
        );
    });

    it('소문자 심볼은 대문자로 맞춰 읽는다', async () => {
        mockGetAssetInfoStatic.mockResolvedValue({
            symbol: 'NVDA',
            name: 'NVIDIA',
        });
        mockGetChipStatic.mockResolvedValue(SNAPSHOT);

        await getSymbolHeaderSnapshotAction('nvda');

        expect(mockGetAssetInfoStatic).toHaveBeenCalledWith('NVDA');
        expect(mockGetChipStatic).toHaveBeenCalledWith(
            'NVDA',
            'us-equity',
            undefined
        );
    });

    it.each([
        ['문자열이 아님', 42],
        ['너무 김', 'A'.repeat(17)],
        ['형식이 어긋남', '../etc'],
    ])('%s이면 I/O 없이 null이다', async (_label, input) => {
        await expect(getSymbolHeaderSnapshotAction(input)).resolves.toBeNull();
        expect(mockGetAssetInfoStatic).not.toHaveBeenCalled();
        expect(mockGetChipStatic).not.toHaveBeenCalled();
    });

    it('실재하지 않는 종목이면 칩을 읽지 않고 null이다', async () => {
        mockGetAssetInfoStatic.mockResolvedValue(null);

        await expect(getSymbolHeaderSnapshotAction('ZZZZ')).resolves.toBeNull();
        expect(mockGetChipStatic).not.toHaveBeenCalled();
    });

    it('조회가 실패하면 던지지 않고 null이다(호출부는 서버 값을 유지한다)', async () => {
        mockGetAssetInfoStatic.mockResolvedValue({
            symbol: 'NVDA',
            name: 'NVIDIA',
        });
        mockGetChipStatic.mockRejectedValue(new Error('FMP down'));
        const errorSpy = vi
            .spyOn(console, 'error')
            .mockImplementation(() => {});

        await expect(getSymbolHeaderSnapshotAction('NVDA')).resolves.toBeNull();
        errorSpy.mockRestore();
    });
});
