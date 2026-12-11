import { MARKET_LINKS_ISSUES_MAX } from '@/entities/chat-conversation/lib/chartToolConstants';
import type {
    ChatMarketLink,
    ChatMarketLinksBlock,
} from '@/entities/chat-conversation/types';
import type { ToolActivityItem } from '@/features/agent-chat/model/types';

export interface MessageMarketLinks {
    readonly article: ChatMarketLink | null;
    readonly issues: readonly ChatMarketLink[];
}

function isMarketLinksBlock(
    chart: ToolActivityItem['chart']
): chart is ChatMarketLinksBlock {
    return (
        chart !== undefined && 'kind' in chart && chart.kind === 'market_links'
    );
}

function escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * `target`이 본문에 "끝까지" 나오는가 — 뒤가 공백·문장부호(`)` 포함)·끝이어야 한다. 접두사만 같은 주소(`/i-1`과
 * `/i-10`)를 같은 링크로 보지 않으려는 경계다. `](target)` 형태는 `)`가 문장부호 경계로 걸린다.
 */
function containsDelimited(body: string, target: string): boolean {
    return new RegExp(`${escapeRegExp(target)}(?=[\\s.,;:!?)\\]>"']|$)`).test(
        body
    );
}

/** 답 본문이 이 링크를 이미 담고 있는가 — 절대 주소 또는 같은 사이트 경로(`](/market/...)`)로 적혀 있으면 참이다. */
function isLinkedInBody(body: string, link: ChatMarketLink): boolean {
    if (containsDelimited(body, link.url)) return true;
    const path = URL.canParse(link.url) ? new URL(link.url).pathname : null;
    return (
        path !== null &&
        path !== '/' &&
        containsDelimited(body, path) &&
        body.includes(`](${path}`)
    );
}

/**
 * 답변의 도구 칩에서 "관련 글" 링크를 고른다: 성공한 시장 개요 칩의 블록만, 글은 마지막 블록의 것, 이슈는 처음 나온
 * 순서로 {@link MARKET_LINKS_ISSUES_MAX}건. 모델이 본문에 이미 건넨 링크는 뺀다(같은 링크를 두 번 보이지
 * 않는다). 남은 것이 없으면 `null`.
 */
export function messageMarketLinks(
    tools: readonly ToolActivityItem[],
    body: string
): MessageMarketLinks | null {
    const blocks = tools.flatMap(t =>
        t.status === 'ok' && isMarketLinksBlock(t.chart) ? [t.chart] : []
    );
    if (blocks.length === 0) return null;
    const article = blocks.at(-1)?.article ?? null;
    const issueByUrl = new Map(
        blocks.flatMap(b => b.issues).map(issue => [issue.url, issue] as const)
    );
    const issues = [...issueByUrl.values()]
        .filter(issue => !isLinkedInBody(body, issue))
        .slice(0, MARKET_LINKS_ISSUES_MAX);
    const visibleArticle =
        article === null || isLinkedInBody(body, article) ? null : article;
    return visibleArticle === null && issues.length === 0
        ? null
        : { article: visibleArticle, issues };
}
