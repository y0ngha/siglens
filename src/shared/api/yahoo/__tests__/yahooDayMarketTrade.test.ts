const mocks = vi.hoisted(() => ({
    quote: vi.fn(),
    isE2EFakeMode: vi.fn(() => false),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/shared/api/e2eEnv', () => ({
    isE2EFakeMode: mocks.isE2EFakeMode,
}));
vi.mock('@/shared/api/yahoo/createYahooClient', () => ({
    getYahooClient: () => ({ quote: mocks.quote }),
}));

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getYahooDayMarketTrade } from '@/shared/api/yahoo/yahooDayMarketTrade';

/** 2026-12-30 13:41 KST. */
const TRADE_MS = Date.UTC(2026, 11, 30, 4, 41);

describe('getYahooDayMarketTrade', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        mocks.isE2EFakeMode.mockReturnValue(false);
    });

    afterEach(() => vi.restoreAllMocks());

    it('overnightPrice를 켜고 라이브러리 검증을 꺼서 부른다', async () => {
        mocks.quote.mockResolvedValue({
            regularMarketPrice: 180,
            overnightMarketPrice: 182.5,
            overnightMarketTime: TRADE_MS / 1000,
        });

        await expect(getYahooDayMarketTrade('NVDA')).resolves.toEqual({
            price: 182.5,
            timestampMs: TRADE_MS,
        });
        expect(mocks.quote).toHaveBeenCalledWith(
            'NVDA',
            { overnightPrice: true },
            { validateOptions: false, validateResult: false }
        );
    });

    it('미국 클래스 주식은 Yahoo 표기(하이픈)로 바꿔 부른다', async () => {
        mocks.quote.mockResolvedValue(undefined);
        await getYahooDayMarketTrade('BRK.B');
        expect(mocks.quote).toHaveBeenCalledWith(
            'BRK-B',
            expect.anything(),
            expect.anything()
        );
    });

    it('시각이 Date로 와도 읽는다', async () => {
        mocks.quote.mockResolvedValue({
            overnightMarketPrice: 182.5,
            overnightMarketTime: new Date(TRADE_MS),
        });
        await expect(getYahooDayMarketTrade('NVDA')).resolves.toEqual({
            price: 182.5,
            timestampMs: TRADE_MS,
        });
    });

    it.each([
        ['종목 없음', undefined],
        ['야간 필드 없음', { regularMarketPrice: 180 }],
        ['시각 없음', { overnightMarketPrice: 182.5 }],
        [
            '가격 0',
            { overnightMarketPrice: 0, overnightMarketTime: TRADE_MS / 1000 },
        ],
    ])('%s이면 null이다', async (_name, raw) => {
        mocks.quote.mockResolvedValue(raw);
        await expect(getYahooDayMarketTrade('NVDA')).resolves.toBeNull();
    });

    it('조회가 실패하면 로그만 남기고 null이다', async () => {
        mocks.quote.mockRejectedValue(new Error('429'));
        await expect(getYahooDayMarketTrade('NVDA')).resolves.toBeNull();
        expect(console.warn).toHaveBeenCalledTimes(1);
    });

    it('E2E 가짜 모드에서는 부르지 않는다', async () => {
        mocks.isE2EFakeMode.mockReturnValue(true);
        await expect(getYahooDayMarketTrade('NVDA')).resolves.toBeNull();
        expect(mocks.quote).not.toHaveBeenCalled();
    });
});
