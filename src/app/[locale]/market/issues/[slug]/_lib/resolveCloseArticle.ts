import {
    loadRecentKrArticlesStatic,
    loadRecentMarketArticlesStatic,
    MARKET_ARTICLE_LIST_LIMIT,
} from '@/entities/market-article/api/marketArticleStaticCache';
import {
    marketDailyArticlePath,
    marketDailyKrArticlePath,
} from '@/entities/market-article/lib/articlePaths';
import type { MarketIssueRecord } from '@/entities/market-issue/model';
import { zonedDate } from '@/shared/lib/marketSessionDate';

const ET_TIME_ZONE = 'America/New_York';
const KST_TIME_ZONE = 'Asia/Seoul';

/**
 * 이슈 페이지의 "마감 시황 보기"가 건너갈 글의 경로. 이슈의 마지막 기사 시각(미국은 ET, 한국은 KST 날짜) 이전에 발행된 가장
 * 최근 마감 글이다: 장 마감 뒤에 이어진 이슈면 그날 글이고, 장 시작 전에 이어진 이슈면 직전 거래일 글이다. 한국 이슈는 한국
 * 마감 글(`/market/daily/kr/<날짜>`)에 잇는다. 해당하는 글이 없거나 목록을 읽지 못하면 `null`이고, 화면은 미국은 허브
 * (`/market/daily`), 한국은 한국 증시(`/market/kr`)로 보낸다.
 *
 * 허브·`/market` 카드가 같이 읽는 목록 캐시(`loadRecentMarketArticlesStatic`)라 ISR 렌더를 동적으로 바꾸지 않는다. 읽지 못해도
 * 이슈 본문은 그대로 나가야 하므로 이 렌더의 재생성 주기를 낮추지 않는다(`src/app/CLAUDE.md#AP-1`).
 */
export async function resolveIssueCloseArticlePath(
    issue: MarketIssueRecord
): Promise<string | null> {
    const isKr = issue.market === 'kr';
    const load = await (isKr
        ? loadRecentKrArticlesStatic(MARKET_ARTICLE_LIST_LIMIT)
        : loadRecentMarketArticlesStatic(MARKET_ARTICLE_LIST_LIMIT));
    if (load.status !== 'found') return null;
    // 글의 slug는 `YYYY-MM-DD`(미국은 ET, 한국은 KST 거래일)라 문자열 비교가 곧 날짜 비교다. 0 패딩이 고정이라 사전순과 시간순이 같다.
    // 읽는 목록은 최근 `MARKET_ARTICLE_LIST_LIMIT`개뿐이라, 그보다 오래전에 끝난 이슈는 해당 글이 목록 밖이어서
    // `null`(허브로 보냄)이 된다. 일부러 받아들인 한계다: 오래된 이슈를 위해 전체 목록을 읽지 않는다.
    const issueDate = zonedDate(
        new Date(issue.lastSeen),
        isKr ? KST_TIME_ZONE : ET_TIME_ZONE
    );
    const slugs = load.value
        .filter(
            article =>
                article.status === 'published' && article.slug <= issueDate
        )
        .map(article => article.slug)
        .toSorted();
    const latest = slugs.at(-1);
    if (latest === undefined) return null;
    return isKr
        ? marketDailyKrArticlePath(latest)
        : marketDailyArticlePath(latest);
}
