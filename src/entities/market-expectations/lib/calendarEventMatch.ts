import { MS_PER_DAY } from '@/shared/config/time';

/** 경제 캘린더에서 읽어 오는 발표 한 건의 최소 모양(`AnnouncedEventPoint`의 부분집합). */
export interface AnnouncedCalendarEvent {
    /** FMP 원본 `YYYY-MM-DD HH:mm:ss`(존 표시 없는 UTC 벽시계). */
    readonly dateEt: string;
    readonly event: string;
    readonly actual: number;
    readonly unit: string;
}

/** FMP 이름 끝의 기준 기간 `(Nov)`·`(Q3)`. 기간이 없는 이름(`CPI`처럼 지수 수준 항목)과 구분하려고 요구한다. */
const PERIOD = String.raw`\([^)]+\)$`;

/**
 * Kalshi 시리즈의 `subject` 접두사 → 같은 발표를 가리키는 캘린더 이벤트 이름. 2026-12-10 FMP 경제 캘린더(stable)에서
 * 본 실제 이름이다. 이름은 시작에 고정하고 괄호 기간(`(Nov)`)까지 요구해 비슷한 다른 지표를 거른다:
 * `Nonfarm Payrolls Private`·`Government Payrolls`·`U-6 Unemployment Rate`·`GDP Price Index QoQ`·`GDP Sales QoQ`·
 * `Atlanta Fed GDPNow`, 그리고 지수 수준인 `CPI (Nov)`·`Core CPI (Nov)`는 맞지 않는다.
 * GDP는 `Adv`·`2nd`·`Final` 같은 단계 단어가 기간 앞에 붙을 수 있다. 연준 결정(`fomc`)은 결과가 금리 수준이라 분포 구간과
 * 대응하지 않아 제외한다.
 */
const CALENDAR_EVENT_PATTERNS: Readonly<Record<string, RegExp>> = {
    cpi: new RegExp(`^Inflation Rate MoM ${PERIOD}`),
    'cpi-yoy': new RegExp(`^Inflation Rate YoY ${PERIOD}`),
    'core-cpi-yoy': new RegExp(`^Core Inflation Rate YoY ${PERIOD}`),
    payrolls: new RegExp(`^Non Farm Payrolls ${PERIOD}`),
    gdp: new RegExp(`^GDP Growth Rate QoQ(?: [\\w-]+)* ${PERIOD}`),
    unemployment: new RegExp(`^Unemployment Rate ${PERIOD}`),
};

/** 캘린더 발표와 결과 기록 대상을 맞추는 허용 거리. 정산 시각은 발표일에서 하루 안팎으로 어긋난다. */
const MATCH_TOLERANCE_MS = 2 * MS_PER_DAY;

/** `subject`(`cpi:2026-11`)의 접두사. */
export function subjectPrefix(subject: string): string {
    return subject.split(':')[0] ?? subject;
}

/** 이 접두사의 결과 기록을 지원하는가. */
export function isRecordableSubject(subject: string): boolean {
    return subjectPrefix(subject) in CALENDAR_EVENT_PATTERNS;
}

/** FMP 캘린더 일시(UTC 벽시계) → Date. 모양이 다르면 `null`. */
function parseCalendarInstant(dateEt: string): Date | null {
    const parsed = new Date(`${dateEt.replace(' ', 'T')}Z`);
    return Number.isFinite(parsed.getTime()) ? parsed : null;
}

/** 이름·시각으로 맞출 수 있는 캘린더 행의 최소 모양. 발표된 행(`actual`)과 예정 행(`estimate`)이 같은 맞춤을 쓴다. */
export interface CalendarRowKey {
    readonly dateEt: string;
    readonly event: string;
}

export interface MatchedCalendarEvent<
    T extends CalendarRowKey = AnnouncedCalendarEvent,
> {
    readonly event: T;
    readonly at: Date;
}

/**
 * `subject`가 기다리는 발표를 캘린더에서 찾는다: 이름이 맞고 `resolvesAt`에서 이틀 안인 발표 중 가장 가까운 것.
 * 발표 전(`actual`이 비어 있어 목록에 없음)이거나 맞는 이름이 없으면 `null`.
 */
export function matchCalendarEvent<
    T extends CalendarRowKey = AnnouncedCalendarEvent,
>(
    subject: string,
    resolvesAt: Date,
    events: readonly T[]
): MatchedCalendarEvent<T> | null {
    const pattern = CALENDAR_EVENT_PATTERNS[subjectPrefix(subject)];
    if (pattern === undefined) return null;
    const candidates = events.flatMap((event): MatchedCalendarEvent<T>[] => {
        const at = parseCalendarInstant(event.dateEt);
        return at !== null &&
            pattern.test(event.event) &&
            Math.abs(at.getTime() - resolvesAt.getTime()) <= MATCH_TOLERANCE_MS
            ? [{ event, at }]
            : [];
    });
    return (
        candidates.toSorted(
            (a, b) =>
                Math.abs(a.at.getTime() - resolvesAt.getTime()) -
                Math.abs(b.at.getTime() - resolvesAt.getTime())
        )[0] ?? null
    );
}
