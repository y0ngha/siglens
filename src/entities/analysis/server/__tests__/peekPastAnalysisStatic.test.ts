const h = vi.hoisted(() => ({
    findPastAnalysis: vi.fn(),
    cache: vi.fn(),
    shorten: vi.fn(),
}));
vi.mock('../findPastAnalysis', () => ({
    findPastAnalysis: h.findPastAnalysis,
}));
vi.mock('@/shared/cache/staticSymbolCache', () => ({
    staticSymbolCache: h.cache,
}));
vi.mock('@/shared/cache/buildDegradedRevalidate', () => ({
    shortenRevalidateForRuntimeDegrade: h.shorten,
}));

import { PEEK_ANALYSIS_STATIC_REVALIDATE_SECONDS } from '../peekAnalysisStaticCache';
import { peekPastAnalysisStatic } from '../peekPastAnalysisStatic';

describe('peekPastAnalysisStatic', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        h.cache.mockImplementation(
            (_key: unknown, _symbol: unknown, fetcher: () => unknown) =>
                fetcher()
        );
        vi.spyOn(console, 'warn').mockImplementation(() => {});
    });

    it('공유 HTML이라 무료 등급으로만 읽고, 심볼·로케일 키와 라우트 TTL로 캐시한다', async () => {
        h.findPastAnalysis.mockResolvedValue({
            result: {},
            lockedInfoDepth: [],
        });
        await peekPastAnalysisStatic('aapl', 'en');
        expect(h.findPastAnalysis).toHaveBeenCalledWith({
            symbol: 'AAPL',
            locale: 'en',
            tier: 'free',
        });
        expect(h.cache).toHaveBeenCalledWith(
            [expect.any(String), 'AAPL', 'en'],
            'AAPL',
            expect.any(Function),
            [],
            PEEK_ANALYSIS_STATIC_REVALIDATE_SECONDS
        );
    });

    it('읽지 못하면 캐시 안에서 던져 남기지 않고, null과 짧은 revalidate로 이어 간다', async () => {
        h.findPastAnalysis.mockRejectedValue(new Error('db'));
        expect(await peekPastAnalysisStatic('AAPL', 'ko')).toBeNull();
        expect(h.shorten).toHaveBeenCalledTimes(1);
    });

    it('Next 제어 흐름 오류는 삼키지 않는다', async () => {
        const error = Object.assign(new Error('x'), {
            digest: 'DYNAMIC_SERVER_USAGE',
        });
        h.findPastAnalysis.mockRejectedValue(error);
        await expect(peekPastAnalysisStatic('AAPL', 'ko')).rejects.toBe(error);
        expect(h.shorten).not.toHaveBeenCalled();
    });

    it('행이 없으면 revalidate를 낮추지 않는다', async () => {
        h.findPastAnalysis.mockResolvedValue(null);
        expect(await peekPastAnalysisStatic('AAPL', 'ko')).toBeNull();
        expect(h.shorten).not.toHaveBeenCalled();
    });
});
