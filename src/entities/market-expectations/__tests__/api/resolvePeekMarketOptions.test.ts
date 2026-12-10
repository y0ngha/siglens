const resolve = vi.hoisted(() => ({ fn: vi.fn() }));
const profile = vi.hoisted(() => ({ fn: vi.fn() }));

vi.mock('server-only', () => ({}));
vi.mock(
    '@/entities/market-expectations/api/resolveAnalysisMarketContext',
    () => ({ resolveAnalysisMarketContext: resolve.fn })
);
vi.mock('@/entities/ticker/lib/resolveMarketProfileStatic', () => ({
    resolveMarketProfileStatic: profile.fn,
}));

import type { AnalysisMarketContext } from '@y0ngha/siglens-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolvePeekMarketOptions } from '@/entities/market-expectations/api/resolvePeekMarketOptions';

const CONTEXT: AnalysisMarketContext = {
    events: [
        {
            label: 'FOMC 금리 결정',
            at: '2026-12-11T19:00:00.000Z',
            outcomes: [{ name: '동결', prob: 0.9 }],
            sourceKind: 'futures',
        },
    ],
};

beforeEach(() => {
    resolve.fn.mockReset();
    profile.fn.mockReset();
    profile.fn.mockResolvedValue('us-equity');
});
afterEach(() => {
    vi.unstubAllEnvs();
});

describe('resolvePeekMarketOptions', () => {
    it('스위치가 꺼져 있으면 아무것도 읽지 않고 빈 객체다', async () => {
        vi.stubEnv('ANALYSIS_MARKET_CONTEXT_ENABLED', '');

        await expect(resolvePeekMarketOptions('AAPL')).resolves.toEqual({});
        expect(profile.fn).not.toHaveBeenCalled();
        expect(resolve.fn).not.toHaveBeenCalled();
    });

    it('켜져 있으면 writer와 같은 입구로 맥락을 만들고 자산 종류와 함께 돌려준다', async () => {
        vi.stubEnv('ANALYSIS_MARKET_CONTEXT_ENABLED', 'true');
        resolve.fn.mockResolvedValue(CONTEXT);

        await expect(resolvePeekMarketOptions('AAPL')).resolves.toEqual({
            marketContext: CONTEXT,
            assetClass: 'equity',
        });
        expect(resolve.fn).toHaveBeenCalledWith({
            assetClass: 'equity',
            symbol: 'AAPL',
        });
    });

    it('호출부가 프로필을 넘기면 다시 읽지 않는다', async () => {
        vi.stubEnv('ANALYSIS_MARKET_CONTEXT_ENABLED', 'true');
        resolve.fn.mockResolvedValue(CONTEXT);

        const options = await resolvePeekMarketOptions('BTCUSD', 'crypto');

        expect(profile.fn).not.toHaveBeenCalled();
        expect(options.assetClass).toBe('crypto');
    });

    it('맥락이 없으면 옵션을 모두 생략한다(키가 이 기능이 없을 때와 같다)', async () => {
        vi.stubEnv('ANALYSIS_MARKET_CONTEXT_ENABLED', 'true');
        resolve.fn.mockResolvedValue(undefined);

        await expect(resolvePeekMarketOptions('AAPL')).resolves.toEqual({});
    });

    it('프로필을 못 읽어도 던지지 않고 생략한다', async () => {
        vi.stubEnv('ANALYSIS_MARKET_CONTEXT_ENABLED', 'true');
        profile.fn.mockRejectedValue(new Error('db down'));
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

        await expect(resolvePeekMarketOptions('AAPL')).resolves.toEqual({});
        // peek 키가 계속 미스인 원인을 추적할 수 있게 한 줄은 남긴다.
        expect(warn).toHaveBeenCalledTimes(1);
        warn.mockRestore();
    });
});
