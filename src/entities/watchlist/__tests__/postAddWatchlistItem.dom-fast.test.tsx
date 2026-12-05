import {
    WATCHLIST_ADD_PATH,
    postAddWatchlistItem,
} from '@/entities/watchlist/lib/postAddWatchlistItem';
import { ANALYSIS_LOCALE_HEADER } from '@/shared/i18n/locales';

const OK_RESULT = {
    status: 'ok',
    item: {
        symbol: 'AAPL',
        companyName: '애플',
        addedAt: '2026-12-05T00:00:00.000Z',
    },
    created: true,
};

describe('postAddWatchlistItem', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('keepalive POST로 보내 페이지를 떠나도 요청이 끝까지 간다', async () => {
        const fetchMock = vi.fn(async () => Response.json(OK_RESULT));
        vi.stubGlobal('fetch', fetchMock);

        const result = await postAddWatchlistItem({
            symbol: 'AAPL',
            label: '애플',
        });

        expect(result).toEqual(OK_RESULT);
        expect(fetchMock).toHaveBeenCalledWith(
            WATCHLIST_ADD_PATH,
            expect.objectContaining({
                method: 'POST',
                keepalive: true,
                credentials: 'same-origin',
                body: JSON.stringify({ symbol: 'AAPL', label: '애플' }),
                headers: expect.objectContaining({
                    [ANALYSIS_LOCALE_HEADER]: 'ko',
                }),
            })
        );
    });

    it('응답이 실패면 던져서 낙관적 행을 되돌리게 한다', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(async () => new Response('', { status: 403 }))
        );

        await expect(
            postAddWatchlistItem({ symbol: 'AAPL', label: 'AAPL' })
        ).rejects.toThrow('403');
    });
});
