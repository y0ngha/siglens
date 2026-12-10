import { assembleTurns } from '../lib/assembleTurns';
import { pickWorstConversations } from '../lib/pickWorst';
import type { QualityToolCall } from '../model';
import { okTool, turnRows } from './fixtures';

const errorTool = (name: string): QualityToolCall => ({
    name,
    outcome: 'error',
    substitute: false,
});

describe('pickWorstConversations', () => {
    it('점수가 높은 대화 3개만 점수 순으로 돌려준다', () => {
        const turns = assembleTurns([
            ...turnRows({ ref: 'one', question: '씨발' }),
            ...turnRows({
                ref: 'two',
                question: 'q',
                tools: [errorTool('get_quote'), errorTool('get_news')],
            }),
            ...turnRows({ ref: 'three', question: '틀렸어' }),
            ...turnRows({
                ref: 'four',
                question: 'q',
                tools: [errorTool('get_quote')],
            }),
            ...turnRows({ ref: 'five', question: 'q', tools: [okTool('x')] }),
        ]);

        const worst = pickWorstConversations(turns);

        expect(worst.map(w => w.score)).toEqual([4, 3, 3]);
        expect(worst).toHaveLength(3);
    });

    it('신호가 없는 대화는 싣지 않는다', () => {
        const turns = assembleTurns(turnRows({ ref: 'a', question: '전망' }));

        expect(pickWorstConversations(turns)).toEqual([]);
    });

    it('신호 수만 담고 질문·답변 원문은 담지 않는다', () => {
        const turns = assembleTurns(
            turnRows({
                ref: 'a',
                question: '내 계좌번호 123-456 로 씨발 틀렸어',
                answer: '민감한 답변 본문 민감한 답변 본문',
                tools: [errorTool('get_quote')],
            })
        );

        const [worst] = pickWorstConversations(turns);

        expect(worst.signals).toMatchObject({
            toolErrors: 1,
            profanity: 1,
            complaints: 1,
            emptyTotal: 0,
        });
        expect(JSON.stringify(worst)).not.toContain('123-456');
        expect(JSON.stringify(worst)).not.toContain('민감한');
    });

    it('빈 결과를 낸 도구 이름을 이름순으로 담는다', () => {
        const turns = assembleTurns(
            turnRows({
                ref: 'a',
                question: 'q',
                tools: [
                    { name: 'get_news', outcome: 'empty', substitute: false },
                    { name: 'get_bars', outcome: 'empty', substitute: false },
                    { name: 'get_news', outcome: 'empty', substitute: false },
                ],
            })
        );

        const [worst] = pickWorstConversations(turns);

        expect(worst.signals).toMatchObject({
            emptyTotal: 3,
            emptyTools: ['get_bars', 'get_news'],
        });
    });

    it('같은 점수면 턴이 많은 대화가 앞이다', () => {
        const turns = assembleTurns([
            ...turnRows({ ref: 'short', question: '틀렸어' }),
            ...turnRows({ ref: 'long', question: '틀렸어' }),
            ...turnRows({ ref: 'long', question: '전망', startSeq: 5 }),
        ]);

        expect(pickWorstConversations(turns).map(w => w.turns)).toEqual([2, 1]);
    });

    it('대화 식별자를 결과에 싣지 않는다', () => {
        const turns = assembleTurns(
            turnRows({ ref: 'secret-key-123', question: '틀렸어' })
        );

        expect(JSON.stringify(pickWorstConversations(turns))).not.toContain(
            'secret-key-123'
        );
    });
});
