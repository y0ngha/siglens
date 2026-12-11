import { describe, expect, it } from 'vitest';
import {
    alignBoundsDigits,
    plainBound,
} from '@/entities/market-expectations/lib/alignBoundsDigits';
import type {
    OutcomeBarModel,
    OutcomeLabelSpec,
} from '@/entities/market-expectations/lib/displayModel';

function bar(id: string, label: OutcomeLabelSpec): OutcomeBarModel {
    return { id, label, pct: 40, weekAgoPct: null };
}

const bounds = (
    lower: number | null,
    upper: number | null,
    unit = '%'
): OutcomeLabelSpec => ({ kind: 'bounds', lower, upper, unit });

describe('alignBoundsDigits', () => {
    it('한 사다리 안에서 소수 자릿수가 다르면 가장 긴 자릿수로 맞춘다(3.9~4, 4~4.1)', () => {
        const aligned = alignBoundsDigits([
            bar('a', bounds(3.8, 3.9)),
            bar('b', bounds(3.9, 4)),
            bar('c', bounds(4, 4.1)),
            bar('d', bounds(4.1, null)),
        ]);

        expect(aligned.map(item => item.label)).toEqual([
            { kind: 'bounds', lower: 3.8, upper: 3.9, unit: '%', digits: 1 },
            { kind: 'bounds', lower: 3.9, upper: 4, unit: '%', digits: 1 },
            { kind: 'bounds', lower: 4, upper: 4.1, unit: '%', digits: 1 },
            { kind: 'bounds', lower: 4.1, upper: null, unit: '%', digits: 1 },
        ]);
    });

    it('이웃보다 한 자리 더 긴 경계가 하나라도 있으면 전부 그 자릿수다', () => {
        const aligned = alignBoundsDigits([
            bar('a', bounds(3.9, 4)),
            bar('b', bounds(4, 4.05)),
        ]);

        expect(
            aligned.map(item => (item.label as { digits: number }).digits)
        ).toEqual([2, 2]);
    });

    it('소수가 하나도 없으면 라벨을 그대로 둔다(옛 저장 글과 같은 모양)', () => {
        const input = [
            bar('a', bounds(30000, 35000, '$')),
            bar('b', bounds(35000, null, '$')),
        ];

        expect(alignBoundsDigits(input)).toEqual(input);
        expect(
            alignBoundsDigits(input).every(
                item => !('digits' in (item.label as object))
            )
        ).toBe(true);
    });

    it('구간이 아닌 결과는 건드리지 않는다', () => {
        const fed = bar('hold', { kind: 'fed', steps: 0, over: false });
        const [first, second] = alignBoundsDigits([
            fed,
            bar('a', bounds(3.9, 4)),
        ]);

        expect(first).toEqual(fed);
        expect(second?.label).toMatchObject({ digits: 1 });
    });

    it('소수 자릿수는 3자리까지만 센다', () => {
        const [first] = alignBoundsDigits([bar('a', bounds(1.123456, 2))]);

        expect(first?.label).toMatchObject({ digits: 3 });
    });
});

describe('plainBound', () => {
    it('자릿수가 있으면 그 자릿수로, 없으면 있는 그대로 쓴다', () => {
        expect(plainBound(4, 1)).toBe('4.0');
        expect(plainBound(3.9, 1)).toBe('3.9');
        expect(plainBound(4, undefined)).toBe('4');
    });
});
