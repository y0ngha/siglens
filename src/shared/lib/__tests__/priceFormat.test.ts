import { describe, it, expect } from 'vitest';
import type { PricePrecision } from '@/shared/config/marketProfile/types';
import {
    formatPrefixedMoney,
    formatUsdPrice,
    formatUsdCurrency,
    formatPriceChange,
    formatPrice,
    formatSignedUsd,
    dynamicDecimals,
    currencyFractionDigits,
    signColorClass,
    formatSignedPercent,
    quotePrefixFor,
} from '@/shared/lib/priceFormat';

describe('currencyFractionDigits', () => {
    it('KRW는 0자리다', () => {
        expect(currencyFractionDigits('KRW')).toBe(0);
    });

    it('KRW가 아니면 2자리다', () => {
        expect(currencyFractionDigits('USD')).toBe(2);
        expect(currencyFractionDigits('JPY')).toBe(2);
    });
});

describe('formatUsdPrice', () => {
    it('정수를 쉼표 포맷으로 반환한다', () => {
        expect(formatUsdPrice(1234)).toBe('1,234');
    });

    it('소수점 2자리까지 표시한다', () => {
        expect(formatUsdPrice(12.5)).toBe('12.5');
    });

    it('소수점 3자리 이상은 최대 2자리로 반올림한다', () => {
        expect(formatUsdPrice(1.234)).toBe('1.23');
    });

    it('0을 처리한다', () => {
        expect(formatUsdPrice(0)).toBe('0');
    });
});

describe('formatUsdCurrency', () => {
    it('달러 기호와 소수점 2자리 고정으로 포맷한다', () => {
        expect(formatUsdCurrency(123.45)).toBe('$123.45');
    });

    it('소수점 없는 정수에도 .00을 붙인다', () => {
        expect(formatUsdCurrency(100)).toBe('$100.00');
    });

    it('1000 이상에 쉼표를 추가한다', () => {
        expect(formatUsdCurrency(1234.56)).toBe('$1,234.56');
    });

    it('0을 처리한다', () => {
        expect(formatUsdCurrency(0)).toBe('$0.00');
    });
});

describe('signColorClass', () => {
    it('양수와 0은 성공 색이다', () => {
        expect(signColorClass(1.5)).toBe('text-ui-success-text');
        expect(signColorClass(0)).toBe('text-ui-success-text');
    });

    it('음수는 위험 색이다', () => {
        expect(signColorClass(-0.1)).toBe('text-ui-danger-text');
    });

    it('formatPriceChange의 colorClass와 같은 규칙을 쓴다', () => {
        expect(formatPriceChange(-2).colorClass).toBe(signColorClass(-2));
        expect(formatPriceChange(0).colorClass).toBe(signColorClass(0));
    });
});

describe('formatPriceChange', () => {
    describe('양수(상승)', () => {
        it('isUp이 true이고 + 부호를 반환한다', () => {
            const result = formatPriceChange(1.5);
            expect(result.isUp).toBe(true);
            expect(result.sign).toBe('+');
            expect(result.arrow).toBe('▲');
            expect(result.arrowLabelKey).toBe('up');
        });
    });

    describe('0(보합)', () => {
        it('isUp이 true로 처리된다', () => {
            const result = formatPriceChange(0);
            expect(result.isUp).toBe(true);
            expect(result.sign).toBe('+');
        });
    });

    describe('음수(하락)', () => {
        it('isUp이 false이고 부호가 없다', () => {
            const result = formatPriceChange(-2.3);
            expect(result.isUp).toBe(false);
            expect(result.sign).toBe('');
            expect(result.arrow).toBe('▼');
            expect(result.arrowLabelKey).toBe('down');
        });
    });
});

const usd = { currency: 'USD' as const, locale: 'en-US' };
const fixed2: PricePrecision = { kind: 'fixed', digits: 2 };
const integer: PricePrecision = { kind: 'integer' };
const dyn: PricePrecision = { kind: 'dynamic-by-magnitude' };

describe('dynamicDecimals', () => {
    it('clamps values >= 1000 to 2dp', () => {
        expect(dynamicDecimals(64192)).toBe(2);
    });

    it('uses 2dp for values in [1, 1000)', () => {
        expect(dynamicDecimals(123.4)).toBe(2);
    });

    it('treats exact zero as 2dp', () => {
        expect(dynamicDecimals(0)).toBe(2);
    });

    it('expands precision for sub-1 values by leading zeros', () => {
        // 0.058158 → 1 leading zero + 4 = 5dp
        expect(dynamicDecimals(0.058158)).toBe(5);
    });

    it('caps precision at 12dp', () => {
        expect(dynamicDecimals(1e-20)).toBe(12);
    });

    it('returns 2dp for non-finite input (NaN/Infinity guard)', () => {
        expect(dynamicDecimals(NaN)).toBe(2);
        expect(dynamicDecimals(Infinity)).toBe(2);
        expect(dynamicDecimals(-Infinity)).toBe(2);
    });
});

describe('formatSignedUsd', () => {
    it('prefixes a positive delta with +$', () => {
        expect(formatSignedUsd(300)).toBe('+$300.00');
    });

    it('prefixes a negative delta with -$ (magnitude, not double sign)', () => {
        expect(formatSignedUsd(-150)).toBe('-$150.00');
    });

    it('treats zero as positive (+$0.00)', () => {
        expect(formatSignedUsd(0)).toBe('+$0.00');
    });

    it('is sub-$1 safe via dynamicDecimals (does not flatten to $0.00)', () => {
        expect(formatSignedUsd(0.1)).toBe('+$0.10000');
    });

    it('adds thousands separators for large magnitudes', () => {
        expect(formatSignedUsd(1234.5)).toBe('+$1,234.50');
    });
});

describe('formatPrice', () => {
    it('fixed-2 renders equity prices to 2 decimals', () => {
        expect(formatPrice(123.456, { ...usd, precision: fixed2 })).toBe(
            '$123.46'
        );
    });

    it('integer precision renders whole-unit prices', () => {
        expect(formatPrice(1234.56, { ...usd, precision: integer })).toBe(
            '$1,235'
        );
    });

    it('non-finite value falls back to 2dp without throwing', () => {
        // dynamicDecimals NaN-guard prevents Intl RangeError; value renders as $NaN
        expect(() =>
            formatPrice(NaN, { ...usd, precision: dyn })
        ).not.toThrow();
    });

    it('dynamic keeps 2dp for large crypto prices', () => {
        expect(formatPrice(64192, { ...usd, precision: dyn })).toBe(
            '$64,192.00'
        );
    });

    it('dynamic preserves sub-cent precision', () => {
        // MIOTAUSD ~0.058158 must not collapse to 0.06
        expect(formatPrice(0.058158, { ...usd, precision: dyn })).toMatch(
            /0\.0581/
        );
        // SHIB-scale must not collapse to 0.00
        expect(formatPrice(0.00001234, { ...usd, precision: dyn })).toMatch(
            /0\.00001/
        );
    });
});

describe('quotePrefixFor', () => {
    it('지수(^…)는 포인트라 통화 기호를 붙이지 않는다', () => {
        expect(quotePrefixFor('^GSPC', '$')).toBe('');
        expect(quotePrefixFor('^VIX', '$')).toBe('');
        expect(quotePrefixFor('^KS11', '₩')).toBe('');
        expect(quotePrefixFor('^KQ11', '₩')).toBe('');
    });

    it('환율(…=X)은 시장 통화 기호를 유지한다', () => {
        expect(quotePrefixFor('KRW=X', '₩')).toBe('₩');
        expect(quotePrefixFor('EURUSD=X', '$')).toBe('$');
    });

    it('ETF·종목은 시장 통화 기호를 쓴다', () => {
        expect(quotePrefixFor('SPY', '$')).toBe('$');
        expect(quotePrefixFor('091160.KS', '₩')).toBe('₩');
    });

    it('^가 앞이 아니라 중간에 있으면 지수가 아니다', () => {
        expect(quotePrefixFor('A^B', '$')).toBe('$');
    });

    it('빈 접두를 그대로 돌려준다(통화 기호가 빈 시장)', () => {
        expect(quotePrefixFor('SPY', '')).toBe('');
    });
});

describe('formatSignedPercent', () => {
    it('기본은 소수 한 자리다', () => {
        expect(formatSignedPercent(0.36)).toBe('+0.4%');
        expect(formatSignedPercent(-4.52)).toBe('-4.5%');
    });

    it('fractionDigits로 자릿수를 고른다', () => {
        expect(formatSignedPercent(0.36, 2)).toBe('+0.36%');
        expect(formatSignedPercent(-0.3, 2)).toBe('-0.30%');
        expect(formatSignedPercent(5, 0)).toBe('+5%');
    });

    it('0은 + 부호를 붙인다', () => {
        expect(formatSignedPercent(0, 2)).toBe('+0.00%');
        expect(formatSignedPercent(0)).toBe('+0.0%');
    });

    it('반올림해서 0이 되는 음수도 0과 같이 낸다(음의 0 금지)', () => {
        expect(formatSignedPercent(-0.001, 2)).toBe('+0.00%');
        expect(formatSignedPercent(-0.04)).toBe('+0.0%');
        expect(formatSignedPercent(0.004, 2)).toBe('+0.00%');
        expect(formatSignedPercent(-0, 2)).toBe('+0.00%');
    });

    it('반올림 후에도 음수면 - 부호를 유지한다', () => {
        expect(formatSignedPercent(-0.006, 2)).toBe('-0.01%');
    });
});

describe('formatPrefixedMoney', () => {
    it('소수 둘째 자리로 맞춘다', () => {
        expect(formatPrefixedMoney(154.2, '$')).toBe('$154.20');
        expect(formatPrefixedMoney(3745.8, '$')).toBe('$3,745.80');
    });

    it('음수 부호는 기호 앞에 둔다', () => {
        expect(formatPrefixedMoney(-0.03, '$')).toBe('-$0.03');
    });

    it('반올림해서 0이 되면 부호를 떼고 0을 그대로 쓴다', () => {
        expect(formatPrefixedMoney(-0.001, '$')).toBe('$0.00');
        expect(formatPrefixedMoney(0, '$')).toBe('$0.00');
    });

    it('센트 경계는 위로 반올림한다(부동소수 오차로 1센트 어긋나지 않는다)', () => {
        expect(formatPrefixedMoney(150.005, '$')).toBe('$150.01');
        expect(formatPrefixedMoney(10.005, '$')).toBe('$10.01');
        expect(formatPrefixedMoney(-150.005, '$')).toBe('-$150.01');
    });

    it('기호가 비어 있으면 숫자만 최대 둘째 자리로 낸다', () => {
        expect(formatPrefixedMoney(2650.3, '')).toBe('2,650.3');
    });
});
