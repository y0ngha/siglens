import { describe, expect, it } from 'vitest';
import { MARKET_LINKS_ISSUES_MAX } from '@/entities/chat-conversation/lib/chartToolConstants';
import type { ChatMarketLinksBlock } from '@/entities/chat-conversation/types';
import type { ToolActivityItem } from '@/features/agent-chat/model/types';
import { messageMarketLinks } from '@/widgets/agent-chat/utils/messageMarketLinks';

const ARTICLE = {
    title: '12월 9일 미국 증시 마감',
    url: 'https://siglens.io/market/daily/us/2026-12-09',
};
const issue = (n: number) => ({
    title: `이슈 ${n}`,
    url: `https://siglens.io/market/issues/i-${n}`,
});

const block = (
    patch: Partial<Omit<ChatMarketLinksBlock, 'version' | 'kind'>> = {}
): ChatMarketLinksBlock => ({
    version: 1,
    kind: 'market_links',
    article: ARTICLE,
    issues: [issue(1), issue(2)],
    ...patch,
});

const tool = (
    chart: ToolActivityItem['chart'],
    status: ToolActivityItem['status'] = 'ok'
): ToolActivityItem => ({
    id: 't',
    name: 'get_market_overview',
    args: {},
    status,
    ...(chart ? { chart } : {}),
});

describe('messageMarketLinks', () => {
    it('글과 이슈를 돌려준다', () => {
        expect(messageMarketLinks([tool(block())], '요약이에요.')).toEqual({
            article: ARTICLE,
            issues: [issue(1), issue(2)],
        });
    });

    it('시장 링크 블록이 없으면 null이다', () => {
        expect(messageMarketLinks([tool(undefined)], '요약')).toBeNull();
        expect(messageMarketLinks([], '요약')).toBeNull();
    });

    it('실패한 도구 칩의 블록은 쓰지 않는다', () => {
        expect(messageMarketLinks([tool(block(), 'error')], '요약')).toBeNull();
    });

    it('이슈는 상한까지만, 같은 주소는 한 번만 센다', () => {
        const links = messageMarketLinks(
            [
                tool(block({ issues: [issue(1), issue(2), issue(3)] })),
                tool(block({ issues: [issue(1), issue(4)] })),
            ],
            '요약'
        );
        expect(links?.issues).toHaveLength(MARKET_LINKS_ISSUES_MAX);
        expect(links?.issues.map(i => i.url)).toEqual([
            issue(1).url,
            issue(2).url,
        ]);
    });

    it('글이 없는 블록은 이슈만 돌려준다', () => {
        expect(
            messageMarketLinks([tool(block({ article: null }))], '요약')
        ).toEqual({ article: null, issues: [issue(1), issue(2)] });
    });

    it('본문에 절대 주소로 이미 있는 링크는 뺀다', () => {
        const body = `[${ARTICLE.title}](${ARTICLE.url}) 를 읽어 보세요.`;
        expect(messageMarketLinks([tool(block())], body)).toEqual({
            article: null,
            issues: [issue(1), issue(2)],
        });
    });

    it('본문에 같은 사이트 경로로 이미 있는 링크도 뺀다', () => {
        const body = '[이슈 1](/market/issues/i-1)';
        expect(messageMarketLinks([tool(block())], body)?.issues).toEqual([
            issue(2),
        ]);
    });

    it('접두사만 같은 주소(i-1과 i-10)는 같은 링크로 보지 않는다', () => {
        const ten = issue(10);
        const one = issue(1);
        const tools = [tool(block({ article: null, issues: [one, ten] }))];
        expect(
            messageMarketLinks(
                tools,
                `[x](${ten.url}) 와 [y](/market/issues/i-10)`
            )?.issues
        ).toEqual([one]);
        expect(
            messageMarketLinks(tools, '[x](/market/issues/i-10)')?.issues
        ).toEqual([one]);
        expect(
            messageMarketLinks(tools, '[x](/market/issues/i-1)')?.issues
        ).toEqual([ten]);
    });

    it('주소 뒤가 공백·문장부호·끝이면 이미 있는 링크로 본다', () => {
        expect(
            messageMarketLinks(
                [tool(block({ article: null }))],
                `${issue(1).url}, 그리고 ${issue(2).url}.`
            )
        ).toBeNull();
    });

    it('남는 것이 없으면 null이다', () => {
        const body = [ARTICLE, issue(1), issue(2)]
            .map(l => `[x](${l.url})`)
            .join(' ');
        expect(messageMarketLinks([tool(block())], body)).toBeNull();
    });
});
