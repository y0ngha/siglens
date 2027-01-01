/**
 * 펀드 화면의 비율 표기. 로케일은 호출부가 반드시 넘긴다(I18-13).
 */
import { INTL_LOCALE, type Locale } from '@/shared/i18n/locales';
import { cachedNumberFormat } from '@/shared/lib/intlFormatCache';
import { PERCENT_SCALE } from './displayConstants';

/** 보수는 0.0945%처럼 소수 넷째 자리까지 공시된다. */
const EXPENSE_RATIO_MAX_DIGITS = 4;

/** 총보수. 공급자의 자릿수를 살리고 최소 두 자리를 쓴다(`0.0945%`, `0.20%`). 값은 % 단위다. */
export function formatExpenseRatio(valuePct: number, locale: Locale): string {
    return cachedNumberFormat(INTL_LOCALE[locale], {
        style: 'percent',
        minimumFractionDigits: 2,
        maximumFractionDigits: EXPENSE_RATIO_MAX_DIGITS,
    }).format(valuePct / PERCENT_SCALE);
}

/** 비중, 소수 둘째 자리(`7.21%`). 값은 % 단위이고 하락에 건 몫은 음수다. */
export function formatFundWeight(valuePct: number, locale: Locale): string {
    return cachedNumberFormat(INTL_LOCALE[locale], {
        style: 'percent',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(valuePct / PERCENT_SCALE);
}
