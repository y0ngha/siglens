import { MARKET_LINKS_ISSUES_MAX } from '@/entities/chat-conversation/lib/chartToolConstants';
import type {
    ChatMarketLinksBlock,
    ChatMarketLink,
} from '@/entities/chat-conversation/types';
import type {
    ActiveIssueField,
    LatestArticleField,
} from '@/features/agent-tools/server/data/marketContentLinks';

const toLink = (item: { title: string; url: string }): ChatMarketLink => ({
    title: item.title,
    url: item.url,
});

/**
 * 시장 개요가 읽은 글·이슈를 답 아래 링크 블록으로 만든다. 둘 다 없으면 `null`이라 블록을 내지 않는다. 모델 컨텍스트에는
 * 가지 않는 표시 전용 값이다(모델이 링크를 빠뜨려도 화면이 덧붙인다).
 */
export function buildMarketLinksBlock(
    article: LatestArticleField | null,
    issues: readonly ActiveIssueField[] | null
): ChatMarketLinksBlock | null {
    const issueLinks = (issues ?? [])
        .slice(0, MARKET_LINKS_ISSUES_MAX)
        .map(toLink);
    if (article === null && issueLinks.length === 0) return null;
    return {
        version: 1,
        kind: 'market_links',
        article: article === null ? null : toLink(article),
        issues: issueLinks,
    };
}
