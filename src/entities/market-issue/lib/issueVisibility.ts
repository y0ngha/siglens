import { MARKET_ISSUE_THRESHOLDS } from '@y0ngha/siglens-core';
import { MS_PER_DAY } from '@/shared/config/time';
import type { MarketIssueRecord } from '../model';

/**
 * 이슈 페이지가 색인을 받으려면 기사가 이만큼 있어야 한다(매체 수는 core의 판정 기준과 같은 값을 쓴다). 기사 수 5는
 * 얇은 페이지를 막으려는 siglens 쪽 기준이다(plan §5).
 */
export const ISSUE_INDEX_MIN_ARTICLES = 5;

/** 화면이 읽는 이슈의 모양. 전체 기록에서 필요한 열만이라 DB 행이든 테스트 픽스처든 그대로 맞는다. */
type VisibilitySource = Pick<
    MarketIssueRecord,
    'status' | 'summaryKo' | 'verification'
>;

type IndexabilitySource = VisibilitySource &
    Pick<MarketIssueRecord, 'outletCount' | 'articleCount'>;

/**
 * 독자에게 보여도 되는 이슈인가. **판정을 통과해 발행됐고(`published`, 또는 발행됐다가 내려간 `retired`) 브리프(제목과
 * 요약)의 검사·검토까지 통과한** 이슈만이다. 브리프가 없거나 검증에 못 미친 이슈는 화면·사이트맵·메타 어디에도
 * 올리지 않는다(fail-closed). 후보(`candidate`)는 브리프를 쓰지 않으니 여기서 걸러진다.
 */
export function isIssuePublic(issue: VisibilitySource): boolean {
    return (
        (issue.status === 'published' || issue.status === 'retired') &&
        issue.verification.briefVerified &&
        issue.summaryKo !== null &&
        issue.summaryKo.trim() !== ''
    );
}

/**
 * 색인 대상인가: 공개 이슈이면서 서로 다른 매체 3곳 이상, 기사 5건 이상이고, 브리프 검증 때의 SEO 자가 점검
 * (`verification.seo`: 제목·설명 길이, 근접 중복)에 걸린 이유가 없다. 페이지의 robots, 사이트맵, JSON-LD가 모두 이 한
 * 판정을 쓴다. 못 채우면 페이지는 열려 있되 noindex이고 사이트맵에 없다.
 */
export function isIssueIndexable(issue: IndexabilitySource): boolean {
    return (
        isIssuePublic(issue) &&
        issue.outletCount >= MARKET_ISSUE_THRESHOLDS.minOutlets &&
        issue.articleCount >= ISSUE_INDEX_MIN_ARTICLES &&
        (issue.verification.seo?.reasons.length ?? 0) === 0
    );
}

/** 사이트맵에 싣는 이슈의 기간(일): 마지막 기사가 이 안에 있는 이슈. */
export const ISSUE_SITEMAP_DAYS = 90;

/** 사이트맵 조회의 시작 날짜(`YYYY-MM-DD`, UTC). */
export function issueSitemapSinceDate(now: Date): string {
    return new Date(now.getTime() - ISSUE_SITEMAP_DAYS * MS_PER_DAY)
        .toISOString()
        .slice(0, 10);
}
