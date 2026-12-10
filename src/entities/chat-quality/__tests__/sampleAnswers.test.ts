import { assembleTurns } from '../lib/assembleTurns';
import { evaluateSample, pickSample } from '../lib/sampleAnswers';
import { SAMPLE_SIZE } from '../model';
import { okTool, turnRows } from './fixtures';

/** 0, 1/n, 2/n ... 를 돌려주는 결정적 난수. */
function sequence(values: readonly number[]): () => number {
    const queue = [...values];
    return () => queue.shift() ?? 0;
}

describe('pickSample', () => {
    it('후보보다 크게 요청하면 전부 돌려주고 입력을 바꾸지 않는다', () => {
        const items = [1, 2, 3];

        expect(pickSample(items, 20, () => 0.5).toSorted()).toEqual([1, 2, 3]);
        expect(items).toEqual([1, 2, 3]);
    });

    it('난수로 다른 부분집합을 고른다', () => {
        const items = [1, 2, 3, 4, 5];

        const first = pickSample(items, 2, () => 0);
        const last = pickSample(items, 2, () => 0.999);

        expect(first).toEqual([1, 2]);
        expect(last).toEqual([5, 1]);
    });

    it('중복 없이 고른다', () => {
        const picked = pickSample(
            Array.from({ length: 50 }, (_, i) => i),
            20,
            sequence([0.9, 0.1, 0.5, 0.3, 0.7, 0.2, 0.8, 0.4, 0.6, 0.05])
        );

        expect(new Set(picked).size).toBe(20);
    });
});

describe('evaluateSample', () => {
    it('답을 낸 턴 중 최대 20개만 표본으로 쓴다', () => {
        const turns = assembleTurns(
            Array.from({ length: 30 }, (_, i) =>
                turnRows({ ref: `c${i}`, question: `q${i}` })
            ).flat()
        );

        expect(evaluateSample(turns, Math.random).sampled).toBe(SAMPLE_SIZE);
    });

    it('실패·빈 답은 표본에서 제외한다', () => {
        const turns = assembleTurns([
            ...turnRows({ ref: 'a', question: 'q', status: 'error' }),
            ...turnRows({ ref: 'b', question: 'q', answer: '   ' }),
        ]);

        expect(evaluateSample(turns, Math.random).sampled).toBe(0);
    });

    it('너무 짧은 답을 센다', () => {
        const turns = assembleTurns(
            turnRows({ ref: 'a', question: 'q', answer: '네.' })
        );

        expect(evaluateSample(turns, Math.random).thinAnswers).toBe(1);
    });

    it('후속 질문 마커 줄은 본문 길이에서 뺀다', () => {
        const turns = assembleTurns(
            turnRows({
                ref: 'a',
                question: 'q',
                answer: '네.\n[[followups]] 지표 자세히 보기 | 옵션은 어때요?',
            })
        );

        expect(evaluateSample(turns, Math.random).thinAnswers).toBe(1);
    });

    it('숫자 근거 점검은 하지 않는다(결과에 점검 필드가 없다)', () => {
        const turns = assembleTurns(
            turnRows({
                ref: 'g',
                question: 'q',
                answer: '현재가는 83,200원이에요. 오늘 하루 종일 차분했어요.',
                tools: [okTool('get_quote')],
            })
        );

        expect(evaluateSample(turns, Math.random)).toEqual({
            sampled: 1,
            thinAnswers: 0,
        });
    });
});
