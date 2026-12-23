const mocks = vi.hoisted(() => ({ price: vi.fn(), krValuation: vi.fn() }));
vi.mock('@/entities/analysis/server/fetchQuotePriceForAnalysis', () => ({
    fetchQuotePriceForAnalysis: mocks.price,
}));
vi.mock('@/entities/kr-valuation/server/withKrValuation', () => ({
    withKrValuation: mocks.krValuation,
}));
vi.mock('@/shared/api/fmp/getFundamentalDataProvider', () => ({
    getFundamentalDataProvider: (symbol: string) => `provider of ${symbol}`,
}));

import type { ClientAnalysisRequest } from '@/app/api/v1/clientAnalysisRequest';
import { fundamentalPromptOptions } from '@/app/api/v1/fundamentalPromptOptions';

const request: ClientAnalysisRequest = {
    symbol: '005930.KS',
    kind: 'fundamental',
    timeframe: '1Day',
    locale: 'en',
    principal: {
        keyId: 'k1',
        keyName: 'n',
        keyPrefix: 'slk_abcdef',
        userId: 'user-7',
        tier: 'pro',
    },
    companyName: 'Samsung Electronics',
    fmpSymbol: undefined,
    profile: 'kr-equity',
    krxTickTable: 'share',
};

describe('fundamentalPromptOptions', () => {
    beforeEach(() => {
        mocks.price.mockReset().mockResolvedValue(180_500);
        mocks.krValuation
            .mockReset()
            .mockImplementation((provider: string) => `kr ${provider}`);
    });

    it('사이트의 펀더멘털 분석과 같은 provider와 통화를 쓴다', () => {
        expect(fundamentalPromptOptions(request)).toEqual({
            symbol: '005930.KS',
            locale: 'en',
            tier: 'pro',
            dataProvider: 'kr provider of 005930.KS',
            currency: 'KRW',
            currentPrice: expect.any(Function),
        });
        expect(mocks.krValuation).toHaveBeenCalledWith(
            'provider of 005930.KS',
            '005930.KS'
        );
    });

    it('시세는 core가 물을 때만 조회하고, 없으면 null이다', async () => {
        const { currentPrice } = fundamentalPromptOptions(request);
        expect(mocks.price).not.toHaveBeenCalled();
        if (typeof currentPrice !== 'function')
            throw new Error('expected a lazy price');
        await expect(currentPrice()).resolves.toBe(180_500);
        mocks.price.mockResolvedValue(undefined);
        await expect(currentPrice()).resolves.toBeNull();
    });
});
