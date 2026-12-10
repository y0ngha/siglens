const mocks = vi.hoisted(() => ({
    readExpectationsThroughCache: vi.fn(),
    assembleExpectationsDisplay: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/entities/market-expectations/api/expectationsStaticCache', () => ({
    readExpectationsThroughCache: mocks.readExpectationsThroughCache,
}));
vi.mock(
    '@/entities/market-expectations/lib/assembleExpectationsDisplay',
    () => ({
        assembleExpectationsDisplay: mocks.assembleExpectationsDisplay,
    })
);

import { describe, expect, it, vi } from 'vitest';
import { liveExpectationsSource } from '@/entities/market-expectations/api/liveExpectationsSource';
import { loadMarketExpectationsStatic } from '@/entities/market-expectations/api/loadMarketExpectations';

describe('loadMarketExpectationsStatic', () => {
    it('캐시 읽기에 운영 저장소 포트로 조립하는 함수를 넘긴다', async () => {
        const display = { sections: [] };
        mocks.assembleExpectationsDisplay.mockResolvedValue(display);
        mocks.readExpectationsThroughCache.mockImplementation(
            async (read: () => Promise<unknown>) => ({
                status: 'found',
                value: await read(),
            })
        );

        const load = await loadMarketExpectationsStatic();

        expect(load).toEqual({ status: 'found', value: display });
        expect(mocks.assembleExpectationsDisplay).toHaveBeenCalledWith(
            liveExpectationsSource,
            expect.any(Date)
        );
    });
});
