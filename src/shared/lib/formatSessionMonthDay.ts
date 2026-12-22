import { INTL_LOCALE, type Locale } from '@/shared/i18n/locales';
import { cachedDateTimeFormat } from '@/shared/lib/intlFormatCache';

/**
 * 거래일(`YYYY-MM-DD`)을 "12월 9일"처럼 월과 일로만 적는다. 며칠 안의 세션을 말하는 좁은 자리에 쓴다.
 *
 * 거래일은 시각이 없는 날짜 그 자체라 UTC 자정으로 읽고 UTC로 찍는다 — 보는 사람의 시간대가 하루를 바꾸지 않는다.
 */
export function formatSessionMonthDay(date: string, locale: Locale): string {
    return cachedDateTimeFormat(INTL_LOCALE[locale], {
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
    }).format(new Date(`${date}T00:00:00Z`));
}
