import {
    archiveMonthPathTail,
    type ArchiveMonth,
} from '@/shared/lib/archiveMonth';

/** 주요 이슈 페이지. 사이트맵·llms.txt·JSON-LD·canonical·내부 링크가 이 상수 하나로 주소를 만든다. */
export const MARKET_ISSUES_PATH = '/market/issues';

export function marketIssuePath(slug: string): string {
    return `${MARKET_ISSUES_PATH}/${slug}`;
}

/** 월별 이슈 보관함(`/market/issues/2026/12`)의 경로. 달은 두 자리로 맞춘다. */
export function marketIssuesMonthPath(archive: ArchiveMonth): string {
    return `${MARKET_ISSUES_PATH}/${archiveMonthPathTail(archive)}`;
}

/**
 * 슬러그의 모양: 소문자 ASCII와 숫자를 하이픈으로 이은 것(`issueSlug`가 만든다). 길이는 본체 60자에 날짜(9자)와
 * 충돌 접미사를 더한 값 안이다. 모양이 틀린 추측 주소는 DB를 읽지 않고 없는 이슈로 본다.
 */
const ISSUE_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ISSUE_SLUG_MAX_LENGTH = 90;

export function isValidIssueSlug(value: string): boolean {
    return (
        value.length > 0 &&
        value.length <= ISSUE_SLUG_MAX_LENGTH &&
        ISSUE_SLUG_PATTERN.test(value)
    );
}
