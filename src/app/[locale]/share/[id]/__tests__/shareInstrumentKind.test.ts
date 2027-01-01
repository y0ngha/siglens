const { loadStored } = vi.hoisted(() => ({ loadStored: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('@/entities/ticker/server/loadInstrumentProfile', () => ({
    loadStoredInstrumentProfile: loadStored,
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { shareInstrumentKind } from '../shareInstrumentKind';

describe('shareInstrumentKind', () => {
    beforeEach(() => {
        loadStored.mockReset().mockResolvedValue({ kind: 'etf' });
    });

    it.each([
        ['SPY', 'us-equity'],
        ['069500.KS', 'kr-equity'],
    ])(
        '종합 공유는 저장된 값으로 %s의 종류를 읽는다',
        async (ticker, profile) => {
            await expect(
                shareInstrumentKind('overall', ticker, 'equity')
            ).resolves.toBe('etf');
            expect(loadStored).toHaveBeenCalledWith(ticker, profile);
        }
    );

    it('모르는 종목이면 undefined다', async () => {
        loadStored.mockResolvedValue(undefined);
        await expect(
            shareInstrumentKind('overall', 'ZZZZ', 'equity')
        ).resolves.toBeUndefined();
    });

    it.each([
        ['chart', 'equity'],
        ['news', 'equity'],
        ['overall', 'crypto'],
    ] as const)('%s(%s) 공유는 읽지 않는다', async (kind, assetClass) => {
        await expect(
            shareInstrumentKind(kind, 'SPY', assetClass)
        ).resolves.toBeUndefined();
        expect(loadStored).not.toHaveBeenCalled();
    });
});
