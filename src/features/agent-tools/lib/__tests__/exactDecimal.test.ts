import {
    add,
    compare,
    divide,
    exact,
    floor,
    multiply,
    roundExact,
    subtract,
} from '@/features/agent-tools/lib/exactDecimal';

const round = (value: ReturnType<typeof exact>): number =>
    roundExact(value, 2, 6);

describe('exact', () => {
    it.each([
        [0.1, BigInt(1), BigInt(10)],
        [12, BigInt(12), BigInt(1)],
        [-1.25, BigInt(-125), BigInt(100)],
        [1e-7, BigInt(1), BigInt(10_000_000)],
        [1.5e21, BigInt('1500000000000000000000'), BigInt(1)],
        [0, BigInt(0), BigInt(1)],
    ])('%d를 보이는 십진수 그대로 읽는다', (value, num, den) => {
        expect(exact(value)).toEqual({ num, den });
    });

    it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
        '%d는 던진다',
        value => {
            expect(() => exact(value)).toThrow(RangeError);
        }
    );
});

describe('사칙연산', () => {
    it('0.1 + 0.2는 정확히 0.3이다', () => {
        expect(compare(add(exact(0.1), exact(0.2)), exact(0.3))).toBe(0);
        expect(0.1 + 0.2).not.toBe(0.3);
    });

    it('빼기, 곱하기, 나누기도 오차가 없다', () => {
        expect(compare(subtract(exact(0.3), exact(0.1)), exact(0.2))).toBe(0);
        expect(compare(multiply(exact(1.1), exact(1.1)), exact(1.21))).toBe(0);
        const third = divide(exact(1), exact(3));
        expect(compare(multiply(third, exact(3)), exact(1))).toBe(0);
    });

    it('음수로 나눠도 분모는 양수로 남는다', () => {
        const value = divide(exact(1), exact(-4));
        expect(value.den > BigInt(0)).toBe(true);
        expect(round(value)).toBe(-0.25);
    });

    it('0으로 나누면 던진다', () => {
        expect(() => divide(exact(1), exact(0))).toThrow(RangeError);
    });

    it('compare는 크기 순서를 부호로 준다', () => {
        expect(compare(exact(1.1), exact(1.2))).toBe(-1);
        expect(compare(exact(-1), exact(-2))).toBe(1);
        expect(compare(exact(2), exact(2.0))).toBe(0);
    });

    it('floor는 소수를 버린다', () => {
        expect(compare(floor(exact(2.999)), exact(2))).toBe(0);
        expect(compare(floor(exact(3)), exact(3))).toBe(0);
        expect(compare(floor(exact(0.5)), exact(0))).toBe(0);
    });
});

describe('roundExact', () => {
    it.each([
        // 2진 부동소수로는 1.00이 나오는 경계.
        [1.005, 1.01],
        [150.005, 150.01],
        [-150.005, -150.01],
        [2.344, 2.34],
        [2.345, 2.35],
        [1234567.891, 1234567.89],
        [9.999, 10],
        [1, 1],
    ])('%d → 소수 둘째 자리에서 %d(반은 0에서 먼 쪽)', (value, expected) => {
        expect(round(exact(value))).toBe(expected);
    });

    it.each([
        [0.0000123456789, 0.0000123457],
        [0.5, 0.5],
        [0.05, 0.05],
        [-0.0333333333, -0.0333333],
        [0.99999999, 1],
    ])(
        '1보다 작은 %d는 유효숫자 여섯 개를 남겨 %d가 된다',
        (value, expected) => {
            expect(round(exact(value))).toBe(expected);
        }
    );

    it('자릿수 차이만으로는 0의 개수를 알 수 없는 분수도 맞게 센다', () => {
        // 1/30 = 0.0333…, 9/10 = 0.9, 1/3 = 0.333…
        expect(roundExact(divide(exact(1), exact(30)), 2, 2)).toBe(0.033);
        expect(roundExact(divide(exact(9), exact(10)), 2, 2)).toBe(0.9);
        expect(roundExact(divide(exact(1), exact(3)), 2, 2)).toBe(0.33);
        expect(roundExact(divide(exact(1), exact(10)), 2, 2)).toBe(0.1);
    });

    it('정수 자리 반올림과 0', () => {
        expect(roundExact(exact(1234.5), 0, 6)).toBe(1235);
        expect(roundExact(exact(1234.4), 0, 6)).toBe(1234);
        expect(Object.is(round(exact(0)), 0)).toBe(true);
        expect(Object.is(round(exact(-0)), 0)).toBe(true);
    });
});
