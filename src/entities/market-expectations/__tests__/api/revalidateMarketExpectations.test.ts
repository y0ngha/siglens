const { revalidateTagMock } = vi.hoisted(() => ({
    revalidateTagMock: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidateTag: revalidateTagMock }));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    revalidateIfBucketChanged,
    revalidateMarketExpectations,
} from '@/entities/market-expectations/api/revalidateMarketExpectations';
import { MARKET_EXPECTATIONS_CACHE_TAG } from '@/entities/market-expectations/lib/expectationsCacheTag';

beforeEach(() => {
    revalidateTagMock.mockClear();
});

describe('revalidateMarketExpectations', () => {
    it('market-expectations 태그를 비운다', () => {
        revalidateMarketExpectations();

        expect(revalidateTagMock).toHaveBeenCalledWith(
            MARKET_EXPECTATIONS_CACHE_TAG,
            'max'
        );
        expect(MARKET_EXPECTATIONS_CACHE_TAG).toBe('market-expectations');
    });
});

describe('revalidateIfBucketChanged', () => {
    const revalidate = vi.fn();
    beforeEach(() => revalidate.mockClear());

    it('같은 5%p 구간이면 무효화하지 않는다', () => {
        expect(
            revalidateIfBucketChanged({ a: 75 }, { a: 75 }, revalidate)
        ).toBe(false);
        expect(revalidate).not.toHaveBeenCalled();
    });

    it('구간이 바뀌면 한 번 무효화한다', () => {
        expect(
            revalidateIfBucketChanged({ a: 75 }, { a: 70 }, revalidate)
        ).toBe(true);
        expect(revalidate).toHaveBeenCalledTimes(1);
    });

    it('이전 서명이 없으면 무효화한다', () => {
        expect(revalidateIfBucketChanged(null, { a: 75 }, revalidate)).toBe(
            true
        );
        expect(revalidate).toHaveBeenCalledTimes(1);
    });

    it('기본 동작은 태그 무효화다', () => {
        revalidateIfBucketChanged({ a: 75 }, { a: 70 });

        expect(revalidateTagMock).toHaveBeenCalledTimes(1);
    });
});
