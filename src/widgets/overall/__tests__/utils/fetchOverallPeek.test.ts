import { fetchOverallPeek } from '@/widgets/overall/utils/fetchOverallPeek';

const REQUEST = {
    symbol: 'AAPL',
    timeframe: '1Day',
    modelId: 'deepseek-v4.1-flash',
    reasoning: false,
    locale: 'ko',
} as const;

describe('fetchOverallPeek', () => {
    // 구현 없는 스파이는 실제 fetch를 부른다 — 기본은 거부로 둔다.
    const fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockRejectedValue(new Error('unexpected network call'));

    afterEach(() => fetchSpy.mockReset());
    afterAll(() => fetchSpy.mockRestore());

    it('GET 쿼리로 묻고 분석과 쉬운 글을 함께 돌려준다', async () => {
        fetchSpy.mockResolvedValueOnce(
            Response.json({
                result: { headlineKo: '저장된 종합' },
                plain: '쉬운 글',
            })
        );

        await expect(fetchOverallPeek(REQUEST)).resolves.toEqual({
            data: { headlineKo: '저장된 종합' },
            plain: '쉬운 글',
        });
        expect(fetchSpy).toHaveBeenCalledWith(
            '/api/analysis/overall-peek?symbol=AAPL&tf=1Day&model=deepseek-v4.1-flash&locale=ko',
            expect.objectContaining({})
        );
    });

    it('롤링 배포 중 옛 서버처럼 plain이 없으면 null로 읽는다', async () => {
        fetchSpy.mockResolvedValueOnce(
            Response.json({ result: { headlineKo: '저장된 종합' } })
        );

        await expect(fetchOverallPeek(REQUEST)).resolves.toEqual({
            data: { headlineKo: '저장된 종합' },
            plain: null,
        });
    });

    it('깊은 생각을 켰으면 reasoning=1을 싣는다', async () => {
        fetchSpy.mockResolvedValueOnce(Response.json({ result: null }));

        await expect(
            fetchOverallPeek({ ...REQUEST, reasoning: true })
        ).resolves.toBeNull();
        expect(fetchSpy).toHaveBeenCalledWith(
            expect.stringContaining('reasoning=1'),
            expect.objectContaining({})
        );
    });

    it('HTTP 실패는 던진다(호출부가 받기 버튼으로 다룬다)', async () => {
        fetchSpy.mockResolvedValueOnce(new Response('busy', { status: 503 }));

        await expect(fetchOverallPeek(REQUEST)).rejects.toThrow('503');
    });
});
