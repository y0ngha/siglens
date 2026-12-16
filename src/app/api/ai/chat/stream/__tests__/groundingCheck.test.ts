import type { AgentMessage } from '@y0ngha/siglens-core';
import { describe, expect, it } from 'vitest';
import { checkAnswerGrounding } from '@/app/api/ai/chat/stream/_lib/groundingCheck';

describe('checkAnswerGrounding', () => {
    it('이번 턴 도구 결과에 있는 숫자는 근거가 있다', () => {
        expect(
            checkAnswerGrounding(
                '종가는 1,234.5예요.',
                [JSON.stringify({ close: 1234.5 })],
                [],
                '종가 알려줘'
            )
        ).toEqual({ ungrounded: [], fromConversation: 0 });
    });

    it('앞 턴 도구 결과에 있던 숫자는 대화에서 온 것으로 센다', () => {
        const history: AgentMessage[] = [
            { role: 'user', content: '비중은?' },
            {
                role: 'tool',
                content: JSON.stringify({ foreignPct: 53.08 }),
                toolCallId: 'x',
                toolName: 'get_investor_flows',
            },
            { role: 'assistant', content: '비중은 53.08%예요.' },
        ];
        expect(
            checkAnswerGrounding(
                '여전히 53.08%예요.',
                [],
                history,
                '그럼 지금은?'
            )
        ).toEqual({ ungrounded: [], fromConversation: 1 });
    });

    it('사용자가 직접 적은 숫자도 대화에서 온 것으로 센다', () => {
        expect(
            checkAnswerGrounding(
                '2,500만원 기준으로 보면',
                [],
                [],
                '2,500만원 넣으면?'
            )
        ).toEqual({ ungrounded: [], fromConversation: 1 });
    });

    it('어디에도 없는 숫자만 근거 없음으로 남는다', () => {
        expect(
            checkAnswerGrounding(
                '목표가는 98,765원이에요.',
                [JSON.stringify({ price: 50000 })],
                [{ role: 'assistant', content: '현재가 50,000원' }],
                '목표가는?'
            )
        ).toEqual({ ungrounded: ['98,765'], fromConversation: 0 });
    });
});
