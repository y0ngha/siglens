import { searchNaverNewsOrThrow } from '@/shared/api/naver/naverSearch';

const mockFetch = vi.fn<typeof fetch>();

const search = () => searchNaverNewsOrThrow('삼성전자', 50);

describe('searchNaverNewsOrThrow', () => {
    beforeEach(() => {
        vi.stubGlobal('fetch', mockFetch.mockReset());
        vi.stubEnv('NAVER_CLIENT_ID', 'id');
        vi.stubEnv('NAVER_CLIENT_SECRET', 'secret');
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.unstubAllEnvs();
    });

    it('찾은 기사를 준다. 정확도순으로 한 번에 20건까지만 달라고 한다', async () => {
        const items = [{ title: '삼성전자 신제품' }];
        mockFetch.mockResolvedValue(Response.json({ items }));
        await expect(search()).resolves.toEqual(items);
        expect(mockFetch).toHaveBeenCalledWith(
            expect.stringMatching(/sort=sim&display=20&start=1$/),
            expect.anything()
        );
    });

    it('기사가 없으면 빈 목록이다', async () => {
        mockFetch.mockResolvedValue(Response.json({ items: [] }));
        await expect(search()).resolves.toEqual([]);
    });

    it.each([
        ['거절 응답', new Response('no', { status: 401 }), 'non_ok 401'],
        ['깨진 본문', new Response('<html>'), 'malformed'],
    ])('%s은 이유와 함께 던진다', async (_name, response, reason) => {
        mockFetch.mockResolvedValue(response);
        await expect(search()).rejects.toThrow(reason);
    });

    it('연결 실패도 던진다', async () => {
        mockFetch.mockRejectedValue(new Error('socket'));
        await expect(search()).rejects.toThrow(/^naver news fetch_failed$/);
    });

    it('키가 없으면 부르지 않고 던진다', async () => {
        vi.stubEnv('NAVER_CLIENT_SECRET', '');
        await expect(search()).rejects.toThrow('credentials');
        expect(mockFetch).not.toHaveBeenCalled();
    });
});
