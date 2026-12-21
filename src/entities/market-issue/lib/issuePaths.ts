import type { MarketIssueMarket } from '@/shared/config/marketIssues';
import {
    archiveMonthPathTail,
    type ArchiveMonth,
} from '@/shared/lib/archiveMonth';

/** 주요 이슈 페이지. 사이트맵·llms.txt·JSON-LD·canonical·내부 링크가 이 상수 하나로 주소를 만든다. */
export const MARKET_ISSUES_PATH = '/market/issues';

/**
 * 시장 탭의 주소. 미국이 기본 탭이라 기존 주소(`/market/issues`)를 그대로 쓰고 한국만 `/market/issues/kr`이다 — 색인된 주소를
 * 옮기지 않는다(`/market`·`/economy`·`/fear-greed`의 미국 주소와 같은 방침). 이슈 주소(`marketIssuePath`)는 그대로다: 슬러그는 날짜가 붙어 `kr`과 겹치지 않는다.
 */
export function marketIssuesMarketPath(market: MarketIssueMarket): string {
    return market === 'kr' ? `${MARKET_ISSUES_PATH}/kr` : MARKET_ISSUES_PATH;
}

/**
 * 그 시장의 이슈 목록 주소(`issueMarket`은 `market_issues.market` 값, `kr`이 아니면 미국). 한국 목록은 한국 이슈 단계
 * (`isMarketIssuesKrEnabled`)가 꺼져 있으면 없는 주소(404)라 미국 목록으로 보낸다. 이 모듈은 환경 변수를 읽지 않으므로 호출부가 넘긴다.
 */
export function issueListPathOf(
    issueMarket: string,
    krListEnabled: boolean
): string {
    return marketIssuesMarketPath(
        issueMarket === 'kr' && krListEnabled ? 'kr' : 'us'
    );
}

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
