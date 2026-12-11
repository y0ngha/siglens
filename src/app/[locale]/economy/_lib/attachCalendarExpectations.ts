import {
    hintForCalendarRow,
    type CalendarHint,
} from '@/entities/market-expectations/lib/calendarHints';

/**
 * 캘린더 행에 시장 기대 한 줄을 붙인다. 행의 이름·시각이 시장 기대 항목과 이어지는(`hintForCalendarRow`) 것만 `expectationHint`를
 * 갖고, 나머지는 같은 객체 그대로다. `describe`가 문장을 만든다(화면 로케일 카탈로그). 힌트가 없으면 입력을 그대로 돌려준다.
 */
export function attachCalendarExpectations<
    T extends { readonly date: string; readonly event: string },
>(
    events: readonly T[],
    hints: readonly CalendarHint[],
    describe: (hint: CalendarHint) => string
): (T | (T & { expectationHint: string }))[] {
    if (hints.length === 0) return [...events];
    return events.map(event => {
        const hint = hintForCalendarRow(hints, {
            dateEt: event.date,
            event: event.event,
        });
        return hint === null
            ? event
            : { ...event, expectationHint: describe(hint) };
    });
}
