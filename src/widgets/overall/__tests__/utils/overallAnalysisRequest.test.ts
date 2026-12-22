import {
    clearOverallAnalysisRequest,
    hasOverallAnalysisRequest,
    holdOverallAnalysisRequest,
    OVERALL_REQUEST_VALID_MS,
    requestOverallAnalysis,
    subscribeOverallAnalysisRequest,
} from '@/widgets/overall/utils/overallAnalysisRequest';

const NOW = 1_800_000_000_000;

describe('overallAnalysisRequest', () => {
    beforeEach(() => {
        clearOverallAnalysisRequest();
    });

    it('누른 종목의 요청만 있다고 답한다(대소문자는 가리지 않는다)', () => {
        requestOverallAnalysis('aapl', NOW);
        expect(hasOverallAnalysisRequest('AAPL', NOW)).toBe(true);
        expect(hasOverallAnalysisRequest('MSFT', NOW)).toBe(false);
    });

    it('유효 시간이 지난 요청은 없는 것이다', () => {
        requestOverallAnalysis('AAPL', NOW);
        const last = NOW + OVERALL_REQUEST_VALID_MS;
        expect(hasOverallAnalysisRequest('AAPL', last - 1)).toBe(true);
        expect(hasOverallAnalysisRequest('AAPL', last)).toBe(false);
    });

    it('새 요청은 앞선 요청을 바꾼다', () => {
        requestOverallAnalysis('AAPL', NOW);
        requestOverallAnalysis('MSFT', NOW);
        expect(hasOverallAnalysisRequest('AAPL', NOW)).toBe(false);
        expect(hasOverallAnalysisRequest('MSFT', NOW)).toBe(true);
    });

    it('붙잡은 동안에는 만료되지 않고, 놓으면 누른 시각 기준으로 만료된다', () => {
        requestOverallAnalysis('AAPL', NOW);
        const late = NOW + OVERALL_REQUEST_VALID_MS * 2;
        const release = holdOverallAnalysisRequest();
        expect(hasOverallAnalysisRequest('AAPL', late)).toBe(true);
        release();
        expect(hasOverallAnalysisRequest('AAPL', late)).toBe(false);
    });

    it('요청과 지움을 구독자에게 알리고, 구독을 풀면 알리지 않는다', () => {
        const listener = vi.fn();
        const unsubscribe = subscribeOverallAnalysisRequest(listener);
        requestOverallAnalysis('AAPL', NOW);
        clearOverallAnalysisRequest();
        expect(listener).toHaveBeenCalledTimes(2);

        unsubscribe();
        requestOverallAnalysis('AAPL', NOW);
        expect(listener).toHaveBeenCalledTimes(2);
    });
});
