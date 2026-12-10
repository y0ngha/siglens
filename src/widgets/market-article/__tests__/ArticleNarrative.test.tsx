import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FIXTURE_NARRATIVE } from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import type { MarketArticleNarrative } from '@/entities/market-article/model';
import { ArticleNarrative } from '../ArticleNarrative';

const TWO_LINE_BODY =
    '로이터는 근원 물가가 예상을 웃돌았다고 보도했어요.\n지수 반응은 제한적이었어요.';

const NARRATIVE: MarketArticleNarrative = {
    summary: '대형주는 보합이었어요.\n소형주는 강했어요.',
    paragraphs: [
        { topic: 'drivers', body: TWO_LINE_BODY, sourceIds: ['news-1'] },
        {
            topic: 'macro',
            body: '금리 기대가 이어졌어요.',
            sourceIds: [],
        },
        {
            topic: 'next_session',
            body: '다음 거래일에는 실적 발표가 있어요.',
            sourceIds: [],
        },
    ],
};

describe('ArticleNarrative', () => {
    it('요약과 단락을 각각 하나의 <p>로 그린다(단락 사이는 별개 블록이라 한 줄이 빈다)', () => {
        const { container } = render(
            <ArticleNarrative narrative={NARRATIVE} />
        );

        const paragraphs = container.querySelectorAll('p');
        expect(paragraphs).toHaveLength(1 + NARRATIVE.paragraphs.length);
        // 단락 사이 간격은 부모의 `space-y-*`가 만든다 — 단락마다 <br>이나 빈 <p>로 흉내 내지 않는다.
        expect(container.firstElementChild?.className).toMatch(/space-y-\d/);
        expect(container.querySelectorAll('br')).toHaveLength(0);
    });

    it('단락 안의 \\n은 줄바꿈으로 보인다: 원문을 그대로 두고 whitespace-pre-line을 단다', () => {
        render(<ArticleNarrative narrative={NARRATIVE} />);

        const body = screen.getByText(
            (_, element) =>
                element?.tagName === 'P' &&
                element.textContent === TWO_LINE_BODY
        );
        expect(body.textContent).toContain('\n');
        expect(body).toHaveClass('whitespace-pre-line');
        const summary = screen.getByText(
            (_, element) =>
                element?.tagName === 'P' &&
                element.textContent === NARRATIVE.summary
        );
        expect(summary).toHaveClass('whitespace-pre-line');
    });

    it('줄바꿈이 없는 단락도 같은 클래스라 한 줄로 흐른다', () => {
        render(<ArticleNarrative narrative={FIXTURE_NARRATIVE} />);

        for (const paragraph of FIXTURE_NARRATIVE.paragraphs) {
            expect(screen.getByText(paragraph.body)).toHaveClass(
                'whitespace-pre-line'
            );
        }
    });

    it('단락 순서를 지킨다', () => {
        render(<ArticleNarrative narrative={NARRATIVE} />);

        const text = screen.getAllByText(/./).map(node => node.textContent);
        expect(text.indexOf(TWO_LINE_BODY)).toBeLessThan(
            text.indexOf('금리 기대가 이어졌어요.')
        );
        expect(text.indexOf('금리 기대가 이어졌어요.')).toBeLessThan(
            text.indexOf('다음 거래일에는 실적 발표가 있어요.')
        );
    });
});
