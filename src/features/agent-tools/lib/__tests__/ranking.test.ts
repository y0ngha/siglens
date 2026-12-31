import { describe, expect, it } from 'vitest';
import { rankingBy } from '@/features/agent-tools/lib/ranking';

const entries = (values: Record<string, number | null | undefined>) =>
    Object.entries(values).map(([name, value]) => ({ name, value }));

describe('rankingBy', () => {
    it('큰 값이 먼저이고 음수도 순서에 든다', () => {
        expect(
            rankingBy('byChangePct', entries({ A: -1.2, B: 3, C: 0 }))
        ).toEqual({ byChangePct: ['B', 'C', 'A'], unranked: [] });
    });

    it('같은 값은 입력 순서를 지킨다', () => {
        expect(
            rankingBy('byChangePct', entries({ C: 1, A: 1, B: 2, D: 1 }))
        ).toEqual({
            byChangePct: ['B', 'C', 'A', 'D'],
            tied: [['C', 'A', 'D']],
            unranked: [],
        });
    });

    it('선두가 같으면 tied로 밝히고, 묶음이 여럿이면 순위 순서로 모두 적는다', () => {
        expect(
            rankingBy('byChangePct', entries({ A: 1.5, B: 1.5, C: 1 }))
        ).toMatchObject({ tied: [['A', 'B']] });
        expect(
            rankingBy('byChangePct', entries({ A: 0, B: 2, C: 0, D: 2 }))
        ).toMatchObject({
            tied: [
                ['B', 'D'],
                ['A', 'C'],
            ],
        });
    });

    it('값이 없는 것끼리는 같은 값이 아니다', () => {
        expect(
            rankingBy('byChangePct', entries({ A: 1, B: null, C: null }))
        ).toEqual({ byChangePct: ['A'], unranked: ['B', 'C'] });
    });

    it('값이 없거나 유한하지 않으면 순위에서 빼고 unranked에 적는다', () => {
        expect(
            rankingBy(
                'byReturnPct',
                entries({ A: null, B: 0, C: undefined, D: Number.NaN })
            )
        ).toEqual({ byReturnPct: ['B'], unranked: ['A', 'C', 'D'] });
    });

    it('종목이 하나이거나 값이 있는 종목이 없으면 null이다', () => {
        expect(rankingBy('byChangePct', entries({ A: 1 }))).toBeNull();
        expect(rankingBy('byChangePct', [])).toBeNull();
        expect(
            rankingBy('byChangePct', entries({ A: null, B: null }))
        ).toBeNull();
    });

    it('입력 배열을 바꾸지 않는다', () => {
        const input = entries({ A: 1, B: 2 });
        rankingBy('byChangePct', input);
        expect(input.map(({ name }) => name)).toEqual(['A', 'B']);
    });
});
