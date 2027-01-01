const { price } = vi.hoisted(() => ({ price: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('@/entities/analysis/server/fetchQuotePriceForAnalysis', () => ({
    fetchQuotePriceForAnalysis: price,
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { quotePriceGetter } from '../quotePriceGetter';

describe('quotePriceGetter', () => {
    beforeEach(() => {
        price.mockReset();
    });

    it('만들 때는 조회하지 않고, 부를 때 그 종목의 현재가를 조회한다', async () => {
        price.mockResolvedValue(234.5);
        const getter = quotePriceGetter('AAPL');
        expect(price).not.toHaveBeenCalled();
        await expect(getter()).resolves.toBe(234.5);
        expect(price).toHaveBeenCalledExactlyOnceWith('AAPL');
    });

    // 조회 실패는 `fetchQuotePriceForAnalysis`가 삼켜 `undefined`로 준다(그 테스트가 지킨다).
    it('현재가를 모르면(undefined) core가 받는 null로 바꾼다', async () => {
        price.mockResolvedValue(undefined);
        await expect(quotePriceGetter('AAPL')()).resolves.toBeNull();
    });
});
