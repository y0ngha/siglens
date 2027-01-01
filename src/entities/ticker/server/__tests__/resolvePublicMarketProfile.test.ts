const { membership } = vi.hoisted(() => ({ membership: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('@/entities/ticker/server/fmpCryptoMembership', () => ({
    fmpCryptoMembership: membership,
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resolvePublicMarketProfile } from '../resolvePublicMarketProfile';

describe('resolvePublicMarketProfile', () => {
    beforeEach(() => {
        membership.mockReset().mockResolvedValue(null);
    });

    it('한국 종목은 형상으로 알고 목록을 읽지 않는다', async () => {
        await expect(resolvePublicMarketProfile('069500.KS')).resolves.toBe(
            'kr-equity'
        );
        expect(membership).not.toHaveBeenCalled();
    });

    it('크립토 목록에 있으면 crypto, 없으면 us-equity다', async () => {
        await expect(resolvePublicMarketProfile('AAPL')).resolves.toBe(
            'us-equity'
        );
        membership.mockResolvedValue({ name: 'Bitcoin' });
        await expect(resolvePublicMarketProfile('BTCUSD')).resolves.toBe(
            'crypto'
        );
        expect(membership).toHaveBeenLastCalledWith('BTCUSD');
    });
});
