import { revenueKeySuffix } from '@/shared/cache/revenueKeySuffix';

describe('revenueKeySuffix', () => {
    it.each(['005930.KS', '247540.KQ'])('%s는 새 세대 키를 쓴다', symbol => {
        expect(revenueKeySuffix(symbol)).toBe(':v2');
    });

    it.each(['AAPL', 'BRK.B', 'BTCUSD'])('%s의 키는 그대로다', symbol => {
        expect(revenueKeySuffix(symbol)).toBe('');
    });
});
