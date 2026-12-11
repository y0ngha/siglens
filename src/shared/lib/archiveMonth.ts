/**
 * 월별 보관함(`/market/daily/us/2026/12`, `/market/issues/2026/12`)이 같이 쓰는 달 계산 — 순수 함수.
 *
 * 시장 글 엔티티와 이슈 엔티티가 둘 다 보관함을 두는데 두 엔티티는 서로를 import하면 슬라이스 순환이 되므로(이미 시장 글이 이슈를
 * 읽는다) 공용 계산을 여기 둔다.
 */

/** 월별 보관함의 달. `month`는 1~12다. */
export interface ArchiveMonth {
    readonly year: number;
    readonly month: number;
}

function pad2(value: number): string {
    return String(value).padStart(2, '0');
}

/** `2026-12` 같은 달 키. 세션 날짜의 앞 7자와 같은 모양이라 사전순 비교가 시간순이다. */
export function archiveMonthKey({ year, month }: ArchiveMonth): string {
    return `${year}-${pad2(month)}`;
}

/** 보관함 경로의 끝(`2026/12`). 달은 두 자리로 맞춘다 — 한 자리 달은 정식 주소가 아니다. */
export function archiveMonthPathTail({ year, month }: ArchiveMonth): string {
    return `${year}/${pad2(month)}`;
}

/** ISO 날짜·시각 문자열(`YYYY-MM-DD…`)이 속한 달. 형식은 호출부가 보장한다(DB의 `date`·`timestamptz` 값). */
export function archiveMonthOfDate(isoDate: string): ArchiveMonth {
    return {
        year: Number(isoDate.slice(0, 4)),
        month: Number(isoDate.slice(5, 7)),
    };
}

const ARCHIVE_MONTH_KEY_PATTERN = /^(\d{4})-(\d{2})$/;
const ARCHIVE_YEAR_PATTERN = /^\d{4}$/;
const ARCHIVE_MONTH_PATTERN = /^\d{2}$/;

/** 달 키(`YYYY-MM`)를 달로 푼다. 모양이 틀리거나 달이 1~12가 아니면 `null`. */
export function parseArchiveMonthKey(key: string): ArchiveMonth | null {
    const match = ARCHIVE_MONTH_KEY_PATTERN.exec(key);
    if (!match) return null;
    const month = Number(match[2]);
    return month >= 1 && month <= 12 ? { year: Number(match[1]), month } : null;
}

/**
 * 경로의 연·월 조각을 달로 푼다. 연은 네 자리, 월은 두 자리 `01`~`12`여야 한다("2026/1"은 정식 주소가 아니라 없는 주소다).
 * 모양만 보고 미래·출시 전 판정은 하지 않는다 — 그 범위는 호출부(시장 글은 시장별 "오늘", 이슈는 UTC)가 정한다.
 */
export function parseArchiveMonthSegments(
    year: string,
    month: string
): ArchiveMonth | null {
    if (!ARCHIVE_YEAR_PATTERN.test(year) || !ARCHIVE_MONTH_PATTERN.test(month))
        return null;
    const archive = { year: Number(year), month: Number(month) };
    return archive.month >= 1 && archive.month <= 12 ? archive : null;
}

/** 달의 첫날(`YYYY-MM-01`)과 다음 달의 첫날(미포함 끝). 조회 범위(`>= start AND < end`)에 그대로 쓴다. */
export function archiveMonthRange({ year, month }: ArchiveMonth): {
    readonly start: string;
    readonly end: string;
} {
    const next =
        month === 12
            ? { year: year + 1, month: 1 }
            : { year, month: month + 1 };
    return {
        start: `${year}-${pad2(month)}-01`,
        end: `${next.year}-${pad2(next.month)}-01`,
    };
}
