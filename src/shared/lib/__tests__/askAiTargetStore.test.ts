import {
    getAskAiTarget,
    publishAskAiTarget,
    subscribeAskAiTarget,
} from '../askAiTargetStore';

const NEWS = { href: 'https://ai.example.com/?q=news' };
const FLOWS = { href: 'https://ai.example.com/?q=flows' };

describe('askAiTargetStore', () => {
    it('올린 대상을 읽고, 돌려받은 함수로 내린다', () => {
        const withdraw = publishAskAiTarget(NEWS);
        expect(getAskAiTarget()).toBe(NEWS);
        withdraw();
        expect(getAskAiTarget()).toBeNull();
    });

    it('늦게 도착한 정리는 다음 화면이 올린 대상을 지우지 않는다', () => {
        const withdrawNews = publishAskAiTarget(NEWS);
        const withdrawFlows = publishAskAiTarget(FLOWS);
        withdrawNews();
        expect(getAskAiTarget()).toBe(FLOWS);
        withdrawFlows();
    });

    it('올리고 내릴 때마다 구독자에게 알린다', () => {
        const onChange = vi.fn();
        const unsubscribe = subscribeAskAiTarget(onChange);
        const withdraw = publishAskAiTarget(NEWS);
        withdraw();
        expect(onChange).toHaveBeenCalledTimes(2);
        unsubscribe();
        publishAskAiTarget(NEWS)();
        expect(onChange).toHaveBeenCalledTimes(2);
    });
});
