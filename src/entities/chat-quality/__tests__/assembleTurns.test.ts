import { assembleTurns } from '../lib/assembleTurns';
import { okTool, turnRows } from './fixtures';

describe('assembleTurns', () => {
    it('user 행마다 턴을 열고 도구 행을 그 턴에 넣는다', () => {
        const rows = [
            ...turnRows({
                ref: 'a',
                question: '첫 질문',
                tools: [okTool('get_quote'), okTool('get_news')],
            }),
            ...turnRows({
                ref: 'a',
                question: '둘째 질문',
                startSeq: 10,
            }),
        ];

        const turns = assembleTurns(rows);

        expect(turns.map(t => [t.question, t.tools.length])).toEqual([
            ['첫 질문', 2],
            ['둘째 질문', 0],
        ]);
    });

    it('도구를 부른 중간 assistant 행은 답으로 보지 않는다', () => {
        const [turn] = assembleTurns(
            turnRows({
                ref: 'a',
                question: 'q',
                answer: '최종 답이에요 최종 답이에요',
                tools: [okTool('get_quote')],
            })
        );

        expect(turn.answer).toBe('최종 답이에요 최종 답이에요');
    });

    it('seq가 뒤섞여 들어와도 순서대로 묶는다', () => {
        const rows = turnRows({ ref: 'a', question: 'q' }).toReversed();

        const [turn] = assembleTurns(rows);

        expect(turn.question).toBe('q');
        expect(turn.answerStatus).toBe('complete');
    });

    it('답 행의 사용량에서 응답 시간과 오류 코드를 읽는다', () => {
        const [turn] = assembleTurns(
            turnRows({
                ref: 'a',
                question: 'q',
                status: 'error',
                usage: { error: 'turn_limit', ms: 1234 },
            })
        );

        expect(turn).toMatchObject({
            answerStatus: 'error',
            errorCode: 'turn_limit',
            ms: 1234,
        });
    });

    it('답이 없으면 answerStatus는 none이다', () => {
        const rows = turnRows({ ref: 'a', question: 'q' }).slice(0, 1);

        expect(assembleTurns(rows)[0].answerStatus).toBe('none');
    });

    it('첫 user 행보다 앞의 행(기간 경계에서 잘린 부분)은 버린다', () => {
        const [, answerOnly] = turnRows({ ref: 'a', question: 'q' });

        expect(assembleTurns([answerOnly])).toEqual([]);
    });
});
