import { fetchChartConclusionPeek } from '@/widgets/analysis/utils/fetchChartConclusionPeek';

const REQUEST = {
    symbol: '005930.KS',
    locale: 'ko',
    marketProfile: 'kr-equity',
    instrumentKind: 'etf',
} as const;

describe('fetchChartConclusionPeek', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    beforeEach(() => {
        // 구현 없는 스파이는 실제 fetch를 부른다 — 기본은 거부로 둔다.
        fetchSpy
            .mockReset()
            .mockRejectedValue(new Error('unexpected network call'));
    });
    afterAll(() => fetchSpy.mockRestore());

    it('종목·로케일·프로필·상품 종류를 GET 쿼리로 묻고 결과를 돌려준다', async () => {
        const peek = { trend: 'bearish', support: 70_000, resistance: null };
        fetchSpy.mockResolvedValueOnce(Response.json({ result: peek }));
        const signal = new AbortController().signal;

        await expect(
            fetchChartConclusionPeek(REQUEST, signal)
        ).resolves.toEqual(peek);
        expect(fetchSpy).toHaveBeenCalledWith(
            '/api/analysis/chart-peek?symbol=005930.KS&locale=ko&profile=kr-equity&kind=etf',
            { signal }
        );
    });

    it('상품 종류를 모르면 쿼리에 싣지 않는다', async () => {
        fetchSpy.mockResolvedValueOnce(Response.json({ result: null }));

        await fetchChartConclusionPeek({
            ...REQUEST,
            instrumentKind: undefined,
        });
        expect(fetchSpy).toHaveBeenCalledWith(
            '/api/analysis/chart-peek?symbol=005930.KS&locale=ko&profile=kr-equity',
            { signal: undefined }
        );
    });

    it('미스는 null이다', async () => {
        fetchSpy.mockResolvedValueOnce(Response.json({ result: null }));

        await expect(fetchChartConclusionPeek(REQUEST)).resolves.toBeNull();
    });

    it('HTTP 실패는 던진다', async () => {
        fetchSpy.mockResolvedValueOnce(new Response(null, { status: 500 }));

        await expect(fetchChartConclusionPeek(REQUEST)).rejects.toThrow('500');
    });
});
