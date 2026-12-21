import { fetchChangesSinceLastAnalysis } from '@/widgets/analysis/utils/fetchChangesSinceLastAnalysis';

const ANALYZED_AT = '2026-12-18T15:00:00.000Z';

describe('fetchChangesSinceLastAnalysis', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    beforeEach(() => {
        // 구현 없는 스파이는 실제 fetch를 부른다 — 기본은 거부로 둔다.
        fetchSpy
            .mockReset()
            .mockRejectedValue(new Error('unexpected network call'));
    });
    afterAll(() => fetchSpy.mockRestore());

    it('종목과 분석 시각을 GET 쿼리로 묻고 결과를 돌려준다', async () => {
        const changes = { status: 'changes', items: [] };
        fetchSpy.mockResolvedValueOnce(Response.json({ result: changes }));
        const signal = new AbortController().signal;

        await expect(
            fetchChangesSinceLastAnalysis('AAPL', ANALYZED_AT, signal)
        ).resolves.toEqual(changes);
        expect(fetchSpy).toHaveBeenCalledWith(
            `/api/analysis/changes-since?symbol=AAPL&analyzedAt=${encodeURIComponent(ANALYZED_AT)}`,
            { signal }
        );
    });

    it('줄이 없으면 null이다', async () => {
        fetchSpy.mockResolvedValueOnce(Response.json({ result: null }));

        await expect(
            fetchChangesSinceLastAnalysis('AAPL', ANALYZED_AT)
        ).resolves.toBeNull();
    });

    it('HTTP 실패는 던진다', async () => {
        fetchSpy.mockResolvedValueOnce(new Response(null, { status: 500 }));

        await expect(
            fetchChangesSinceLastAnalysis('AAPL', ANALYZED_AT)
        ).rejects.toThrow('500');
    });
});
