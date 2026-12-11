import { describe, expect, it } from 'vitest';
import { MARKET_LINKS_ISSUES_MAX } from '@/entities/chat-conversation/lib/chartToolConstants';
import { buildMarketLinksBlock } from '@/features/agent-tools/server/data/marketLinksBlock';

const article = {
    title: '12월 9일 미국 증시 마감',
    url: 'https://siglens.io/market/daily/us/2026-12-09',
    publishedAt: '2026-12-10T00:30:00.000Z',
};
const issue = (n: number) => ({
    title: `이슈 ${n}`,
    summary: `요약 ${n}`,
    url: `https://siglens.io/market/issues/i-${n}`,
});

describe('buildMarketLinksBlock', () => {
    it('발행 시각과 요약은 떼고 제목과 주소만 싣는다', () => {
        expect(buildMarketLinksBlock(article, [issue(1)])).toEqual({
            version: 1,
            kind: 'market_links',
            article: { title: article.title, url: article.url },
            issues: [{ title: '이슈 1', url: issue(1).url }],
        });
    });

    it('이슈는 상한까지만 싣는다', () => {
        const block = buildMarketLinksBlock(null, [
            issue(1),
            issue(2),
            issue(3),
        ]);
        expect(block?.issues).toHaveLength(MARKET_LINKS_ISSUES_MAX);
    });

    it('글 없이 이슈만 있어도 블록을 만든다', () => {
        expect(buildMarketLinksBlock(null, [issue(1)])?.article).toBeNull();
    });

    it.each([
        ['둘 다 없음', null, null],
        ['이슈가 빈 배열', null, []],
    ])('%s이면 null이다', (_label, a, i) => {
        expect(buildMarketLinksBlock(a, i)).toBeNull();
    });
});
