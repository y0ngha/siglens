import { screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import type { MarketArticleAdjacent } from '@/entities/market-article/model';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { resolveAsyncServerTree } from '@/shared/test-utils/resolveAsyncServerTree';
import ko from '../../../../messages/ko.json';
import { ArticleSiblingNav } from '../ui/ArticleSiblingNav';

const t = ko.views['market-daily'];

const PREVIOUS = {
    kind: 'close' as const,
    market: 'us' as const,
    slug: '2026-12-08',
    sessionDate: '2026-12-08',
};
const NEXT = {
    kind: 'close' as const,
    market: 'us' as const,
    slug: '2026-12-10',
    sessionDate: '2026-12-10',
};

async function renderNav(
    adjacent: MarketArticleAdjacent,
    kind: 'close' | 'preopen' = 'close'
) {
    const tree = await ArticleSiblingNav({ adjacent, kind });
    return renderWithIntl((await resolveAsyncServerTree(tree)) as ReactElement);
}

describe('ArticleSiblingNav', () => {
    it('이전과 다음 글로 가는 링크를 날짜와 함께 그린다', async () => {
        await renderNav({ previous: PREVIOUS, next: NEXT });

        const nav = screen.getByRole('navigation', { name: t.adjacentLabel });
        const [previous, next] = within(nav).getAllByRole('link');
        expect(previous).toHaveAttribute('href', '/market/daily/us/2026-12-08');
        expect(previous).toHaveTextContent(t.adjacentPreviousClose);
        expect(previous).toHaveTextContent('2026년 12월 8일');
        expect(previous).toHaveAttribute('rel', 'prev');
        expect(next).toHaveAttribute('href', '/market/daily/us/2026-12-10');
        expect(next).toHaveTextContent(t.adjacentNextClose);
        expect(next).toHaveTextContent('2026년 12월 10일');
        expect(next).toHaveAttribute('rel', 'next');
    });

    it('개장 전 글은 개장 전 문구와 /preopen 주소로 잇는다', async () => {
        await renderNav(
            {
                previous: { ...PREVIOUS, kind: 'preopen' },
                next: { ...NEXT, kind: 'preopen' },
            },
            'preopen'
        );

        const [previous, next] = screen.getAllByRole('link');
        expect(previous).toHaveAttribute(
            'href',
            '/market/daily/us/2026-12-08/preopen'
        );
        expect(previous).toHaveTextContent(t.adjacentPreviousPreopen);
        expect(next).toHaveAttribute(
            'href',
            '/market/daily/us/2026-12-10/preopen'
        );
        expect(next).toHaveTextContent(t.adjacentNextPreopen);
    });

    it('한국 글은 /kr/ 주소로 잇는다', async () => {
        await renderNav({
            previous: { ...PREVIOUS, market: 'kr' },
            next: null,
        });

        expect(screen.getByRole('link')).toHaveAttribute(
            'href',
            '/market/daily/kr/2026-12-08'
        );
    });

    it('한쪽만 있으면 그쪽만 그린다(첫 글은 이전이, 마지막 글은 다음이 없다)', async () => {
        const first = await renderNav({ previous: null, next: NEXT });
        expect(screen.getAllByRole('link')).toHaveLength(1);
        expect(
            screen.queryByText(t.adjacentPreviousClose)
        ).not.toBeInTheDocument();
        first.unmount();

        await renderNav({ previous: PREVIOUS, next: null });
        expect(screen.getAllByRole('link')).toHaveLength(1);
        expect(screen.queryByText(t.adjacentNextClose)).not.toBeInTheDocument();
    });

    it('이웃이 하나도 없으면 아무것도 그리지 않는다', async () => {
        const { container } = await renderNav({ previous: null, next: null });

        expect(container).toBeEmptyDOMElement();
    });
});
