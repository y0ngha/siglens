vi.mock('@/entities/watchlist/server/addWatchlistItem', () => ({
    addWatchlistItem: vi.fn(),
}));

import { constants } from 'node:http2';
import { addWatchlistItem } from '@/entities/watchlist/server/addWatchlistItem';
import { ANALYSIS_LOCALE_HEADER } from '@/shared/i18n/locales';
import { SITE_URL } from '@/shared/lib/seo';
import { POST } from '../route';

const mockAdd = vi.mocked(addWatchlistItem);

const OK_RESULT = {
    status: 'ok' as const,
    item: {
        symbol: 'AAPL',
        companyName: '애플',
        addedAt: '2026-12-05T00:00:00.000Z',
    },
    created: true,
};

function request(
    body: string,
    headers: Record<string, string> = {
        origin: 'https://siglens.io',
        host: 'siglens.io',
        'sec-fetch-site': 'same-origin',
    }
): Request {
    return new Request('https://siglens.io/api/watchlist/items', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...headers },
        body,
    });
}

describe('POST /api/watchlist/items', () => {
    beforeEach(() => {
        mockAdd.mockReset();
        mockAdd.mockResolvedValue(OK_RESULT);
    });

    describe('같은 사이트 요청', () => {
        it('본문을 그대로 넘기고 결과를 캐시하지 않게 돌려준다', async () => {
            const input = { symbol: 'AAPL', label: '애플' };

            const response = await POST(request(JSON.stringify(input)));

            expect(response.status).toBe(constants.HTTP_STATUS_OK);
            expect(response.headers.get('cache-control')).toBe(
                'private, no-store'
            );
            expect(await response.json()).toEqual(OK_RESULT);
            expect(mockAdd).toHaveBeenCalledWith(input, 'ko');
        });

        it('프록시가 Host를 바꿔도 설정된 사이트 출처면 통과한다', async () => {
            const response = await POST(
                request(JSON.stringify({ symbol: 'AAPL', label: 'AAPL' }), {
                    origin: new URL(SITE_URL).origin,
                    host: 'internal-alb.local:3000',
                    'sec-fetch-site': 'same-origin',
                })
            );

            expect(response.status).toBe(constants.HTTP_STATUS_OK);
            expect(mockAdd).toHaveBeenCalledTimes(1);
        });

        it('JSON이 아닌 본문은 400이고 저장하지 않는다', async () => {
            const response = await POST(request('not json'));

            expect(response.status).toBe(constants.HTTP_STATUS_BAD_REQUEST);
            expect(mockAdd).not.toHaveBeenCalled();
        });

        it('로케일 헤더의 로케일로 결과 문구를 만들게 한다', async () => {
            const input = { symbol: 'AAPL', label: 'Apple' };

            await POST(
                request(JSON.stringify(input), {
                    origin: 'https://siglens.io',
                    host: 'siglens.io',
                    'sec-fetch-site': 'same-origin',
                    [ANALYSIS_LOCALE_HEADER]: 'en',
                })
            );

            expect(mockAdd).toHaveBeenCalledWith(input, 'en');
        });

        it('길이를 밝히지 않은 큰 본문은 읽는 중에 끊고 400이다', async () => {
            const response = await POST(
                request(
                    JSON.stringify({ symbol: 'AAPL', label: 'x'.repeat(4_000) })
                )
            );

            expect(response.status).toBe(constants.HTTP_STATUS_BAD_REQUEST);
            expect(mockAdd).not.toHaveBeenCalled();
        });

        it('Content-Length가 상한을 넘으면 읽지 않고 413이다', async () => {
            const response = await POST(
                request('{}', {
                    origin: 'https://siglens.io',
                    host: 'siglens.io',
                    'sec-fetch-site': 'same-origin',
                    'content-length': '5000',
                })
            );

            expect(response.status).toBe(
                constants.HTTP_STATUS_PAYLOAD_TOO_LARGE
            );
            expect(mockAdd).not.toHaveBeenCalled();
        });
    });

    describe('다른 사이트에서 온 요청', () => {
        it.each([
            [
                '다른 출처',
                {
                    origin: 'https://evil.example',
                    host: 'siglens.io',
                    'sec-fetch-site': 'cross-site',
                },
            ],
            ['Origin 없음', { host: 'siglens.io' }],
            [
                'Sec-Fetch-Site가 same-site',
                {
                    origin: 'https://siglens.io',
                    host: 'siglens.io',
                    'sec-fetch-site': 'same-site',
                },
            ],
        ])('%s이면 403이고 저장하지 않는다', async (_label, headers) => {
            const response = await POST(
                request(
                    JSON.stringify({ symbol: 'AAPL', label: 'AAPL' }),
                    headers
                )
            );

            expect(response.status).toBe(constants.HTTP_STATUS_FORBIDDEN);
            expect(mockAdd).not.toHaveBeenCalled();
        });
    });
});
