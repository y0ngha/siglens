const mocks = vi.hoisted(() => ({
    shortenRevalidateForMissingPage: vi.fn(),
    notFound: vi.fn(),
}));

vi.mock('@/shared/cache/buildDegradedRevalidate', () => ({
    shortenRevalidateForMissingPage: mocks.shortenRevalidateForMissingPage,
}));
vi.mock('next/navigation', () => ({ notFound: mocks.notFound }));

import { notFoundShortLived } from '@/shared/cache/notFoundShortLived';

describe('notFoundShortLived', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    describe('404로 끝나는 렌더에서', () => {
        it('404 핀을 먼저 기다린 뒤 notFound를 던진다', async () => {
            const order: string[] = [];
            mocks.shortenRevalidateForMissingPage.mockImplementation(
                async () => {
                    order.push('pin');
                }
            );
            mocks.notFound.mockImplementation(() => {
                order.push('notFound');
                throw new Error('NEXT_NOT_FOUND');
            });

            await expect(notFoundShortLived()).rejects.toThrow(
                'NEXT_NOT_FOUND'
            );
            expect(order).toEqual(['pin', 'notFound']);
        });
    });
});
