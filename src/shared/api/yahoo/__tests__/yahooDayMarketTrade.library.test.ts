vi.mock('server-only', () => ({}));

import { describe, expect, it, vi } from 'vitest';
import YahooFinance from 'yahoo-finance2';
import { getYahooClient } from '@/shared/api/yahoo/createYahooClient';
import { getYahooDayMarketTrade } from '@/shared/api/yahoo/yahooDayMarketTrade';

/**
 * 데이장 체결은 라이브러리가 문서로 약속하지 않은 두 동작에 기댄다: 모르는 옵션(`overnightPrice`)을 요청에 그대로 싣고, 모르는
 * 결과 필드(`overnightMarket*`)를 지우지 않는다. 버전을 올려 이 동작이 바뀌면 데이장 가격이 조용히 사라지므로 실제 라이브러리로
 * 고정한다. 네트워크 단계(`_fetch`)만 바꿔 끼운다.
 */
describe('yahoo-finance2의 데이장 옵션 전달', () => {
    it('overnightPrice를 요청에 싣고 overnightMarket 필드를 돌려준다', async () => {
        const tradedAtMs = Date.UTC(2026, 11, 30, 4, 41);
        const fetchStub = vi.fn(async () => ({
            quoteResponse: {
                result: [
                    {
                        symbol: 'NVDA',
                        quoteType: 'EQUITY',
                        overnightMarketPrice: 182.5,
                        overnightMarketTime: tradedAtMs / 1000,
                    },
                ],
            },
        }));
        const client = getYahooClient();
        expect(client).toBeInstanceOf(YahooFinance);
        Object.assign(client, { _fetch: fetchStub });

        await expect(getYahooDayMarketTrade('NVDA')).resolves.toEqual({
            price: 182.5,
            timestampMs: tradedAtMs,
        });
        expect(fetchStub).toHaveBeenCalledWith(
            expect.stringContaining('/v7/finance/quote'),
            expect.objectContaining({ symbols: 'NVDA', overnightPrice: true }),
            expect.anything(),
            undefined,
            true
        );
    });
});
