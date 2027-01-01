const { mockCreateCacheProvider } = vi.hoisted(() => ({
    mockCreateCacheProvider: vi.fn(),
}));
vi.mock('@y0ngha/siglens-core', async importOriginal => ({
    ...(await importOriginal<typeof import('@y0ngha/siglens-core')>()),
    createCacheProvider: mockCreateCacheProvider,
}));

import type { CacheProvider } from '@y0ngha/siglens-core';
import {
    assertBriefingSummary,
    hasBriefingSummary,
    skipEmptyBriefings,
    withUsableBriefingCache,
} from '../usableBriefing';

const entry = (summary: unknown) => ({
    briefing: { summary },
    generatedAt: '2026-12-15T00:00:00.000Z',
});

describe('hasBriefingSummary·assertBriefingSummary', () => {
    it('요약이 있으면 통과한다', () => {
        expect(hasBriefingSummary({ summary: '흐름' })).toBe(true);
        expect(() => assertBriefingSummary({ summary: '흐름' })).not.toThrow();
    });

    it.each(['', ' \n'])('요약이 %j면 쓸 수 없는 답이다', summary => {
        expect(hasBriefingSummary({ summary })).toBe(false);
        expect(() => assertBriefingSummary({ summary })).toThrow(
            'briefing has no summary'
        );
    });
});

describe('hasBriefingSummary — Redis에서 읽은 모양이 다른 값', () => {
    it.each([null, undefined, 'text', {}, { summary: 3 }])('%j', value => {
        expect(hasBriefingSummary(value)).toBe(false);
    });
});

describe('skipEmptyBriefings', () => {
    const inner = {
        get: vi.fn(),
        set: vi.fn(),
        delete: vi.fn(),
        setIfAbsent: vi.fn(),
        deleteIfEquals: vi.fn(),
    };
    let cache = skipEmptyBriefings(inner as CacheProvider);

    beforeEach(() => {
        vi.clearAllMocks();
        cache = skipEmptyBriefings(inner as CacheProvider);
    });

    it.each([entry(''), entry(' '), entry(undefined)])(
        '요약이 빈 봉투는 읽지도 쓰지도 않는다 (%j)',
        async value => {
            inner.get.mockResolvedValue(value);

            await expect(cache.get('k')).resolves.toBeNull();
            await cache.set('k', value, 60);
            expect(inner.set).not.toHaveBeenCalled();
        }
    );

    it.each([
        entry('흐름'),
        'lock-token',
        { raw: '{}' },
        { briefing: null },
        null,
    ])('그 밖의 값은 그대로 읽고 쓴다 (%j)', async value => {
        inner.get.mockResolvedValue(value);

        await expect(cache.get('k')).resolves.toBe(value);
        await cache.set('k', value, 60);
        expect(inner.set.mock.calls).toEqual([['k', value, 60]]);
    });

    it('삭제와 잠금은 원래 캐시에 넘긴다', async () => {
        inner.setIfAbsent.mockResolvedValue(true);
        inner.deleteIfEquals.mockResolvedValue(false);

        await cache.delete('k');
        expect(inner.delete.mock.calls).toEqual([['k']]);
        await expect(cache.setIfAbsent?.('l', 't', 5)).resolves.toBe(true);
        expect(inner.setIfAbsent.mock.calls).toEqual([['l', 't', 5]]);
        expect(inner.setIfAbsent.mock.contexts).toEqual([inner]);
        await expect(cache.deleteIfEquals?.('l', 't')).resolves.toBe(false);
        expect(inner.deleteIfEquals.mock.calls).toEqual([['l', 't']]);
        expect(inner.deleteIfEquals.mock.contexts).toEqual([inner]);
    });

    it('잠금을 지원하지 않는 캐시에는 잠금 메서드를 만들지 않는다', () => {
        const plain = skipEmptyBriefings({
            get: inner.get,
            set: inner.set,
            delete: inner.delete,
        });

        expect(Object.keys(plain).toSorted()).toEqual(['delete', 'get', 'set']);
    });
});

describe('withUsableBriefingCache', () => {
    it('캐시가 없으면 옵션을 그대로 돌려준다', () => {
        mockCreateCacheProvider.mockReturnValue(null);
        const options = { a: 1 };

        expect(withUsableBriefingCache(options)).toBe(options);
    });

    it('캐시가 있으면 빈 브리핑을 거르는 캐시를 더한다', async () => {
        mockCreateCacheProvider.mockReturnValue({
            get: async () => entry(''),
            set: vi.fn(),
            delete: vi.fn(),
        });

        const options = withUsableBriefingCache({ a: 1 });

        expect(options.a).toBe(1);
        await expect(options.cache?.get('k')).resolves.toBeNull();
    });
});
