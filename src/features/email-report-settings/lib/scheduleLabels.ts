/**
 * @file 수신 설정 폼의 요일·시각 라벨을 `Intl`로 만든다.
 */

import type { Weekday } from '@/entities/email-report/model';
import { MS_PER_DAY } from '@/shared/config/time';

// 2024-01-07은 일요일 — `Date#getDay()`가 n인 날짜를 만들려고 n일을 더한다.
const SUNDAY_UTC = Date.UTC(2024, 0, 7);

/** 수신 설정 폼의 요일·시각 라벨 함수. */
export interface ScheduleLabelFormatters {
    /** `Date#getDay()` 값의 짧은 요일 이름(예: ko `월`, en `Mon`). */
    readonly weekday: (day: Weekday) => string;
    /** `Date#getDay()` 값의 긴 요일 이름(예: ko `월요일`, en `Monday`). 문장 안에서 쓴다. */
    readonly weekdayLong: (day: Weekday) => string;
    /** 0~23시의 정각을 분 없이(예: ko `오전 8시`, en `8 AM`). 문장 안에서 쓴다. */
    readonly hourOnly: (hour: number) => string;
    /** 0~23시의 정각 시각(예: ko `오전 8:00`, en `8:00 AM`). */
    readonly hour: (hour: number) => string;
    /**
     * IANA 시간대의 읽는 이름(예: ko `미 동부 시간`, en `Eastern Time`). 계절(서머타임)과 무관한 이름을 쓴다.
     * 엔진이 그 시간대를 모르면 IANA 이름 그대로 돌려준다.
     */
    readonly timeZoneName: (timeZone: string) => string;
}

/** 라벨을 만들 때 쓰는 고정 시각. 이름표는 날짜와 무관해서 어느 날이든 같다. */
const LABEL_REFERENCE_DATE = new Date(Date.UTC(2024, 0, 1));

function readTimeZoneName(intlLocale: string, timeZone: string): string {
    try {
        const part = new Intl.DateTimeFormat(intlLocale, {
            timeZone,
            timeZoneName: 'longGeneric',
        })
            .formatToParts(LABEL_REFERENCE_DATE)
            .find(({ type }) => type === 'timeZoneName');
        return part?.value ?? timeZone;
    } catch {
        return timeZone;
    }
}

/**
 * 로케일의 요일·시각 라벨 함수를 만든다. 라벨은 카탈로그 대신 `Intl`로 만든다 — 네
 * 로케일의 요일 이름을 손으로 옮기면 번역 드리프트만 생긴다. 사용자의 타임존과 무관한
 * 이름표라 UTC 기준 날짜로 포맷한다.
 */
export function createScheduleLabelFormatters(
    intlLocale: string
): ScheduleLabelFormatters {
    const weekday = new Intl.DateTimeFormat(intlLocale, {
        weekday: 'short',
        timeZone: 'UTC',
    });
    const weekdayLong = new Intl.DateTimeFormat(intlLocale, {
        weekday: 'long',
        timeZone: 'UTC',
    });
    // 12시간제를 명시한다: ja는 기본이 24시간제라 `8時`로만 나와 방침의 "午前8時"와 어긋난다.
    const hourOnly = new Intl.DateTimeFormat(intlLocale, {
        hour: 'numeric',
        hour12: true,
        timeZone: 'UTC',
    });
    const hour = new Intl.DateTimeFormat(intlLocale, {
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'UTC',
    });
    return {
        weekday: day => weekday.format(new Date(SUNDAY_UTC + day * MS_PER_DAY)),
        weekdayLong: day =>
            weekdayLong.format(new Date(SUNDAY_UTC + day * MS_PER_DAY)),
        // zh의 Intl은 `上午8时`로 쓰지만 방침과 일상 표기는 `上午8点`이다.
        hourOnly: h =>
            hourOnly
                .format(new Date(Date.UTC(2024, 0, 1, h)))
                .replace(/(\d)时$/, '$1点'),
        hour: h => hour.format(new Date(Date.UTC(2024, 0, 1, h))),
        timeZoneName: timeZone => readTimeZoneName(intlLocale, timeZone),
    };
}
