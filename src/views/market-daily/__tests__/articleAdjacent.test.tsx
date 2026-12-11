/** 이전·다음 글 링크가 네 종류의 글 화면에 모두 붙는지 본다. 링크 자체의 모양은 `ArticleSiblingNav.test.tsx`가 본다. */
vi.mock('@/features/mail-alert/ui/MarketWrapMailCard', () => ({
    MarketWrapMailCard: () => <div data-testid="market-wrap-mail-card" />,
}));
vi.mock('@/features/ad-slot/hooks/useAdActivation', () => ({
    useAdActivation: () => ({ tier: 'pending', active: false }),
}));
vi.mock('@/features/ad-slot/hooks/useAdSensePush', () => ({
    useAdSensePush: vi.fn(),
}));

import { screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    krCloseArticleRecord,
    krPreopenArticleRecord,
    marketArticleRecord,
    preopenArticleRecord,
} from '@/__tests__/fixtures/marketArticleFixtures';
import type { MarketArticleAdjacent } from '@/entities/market-article/model';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { resolveAsyncServerTree } from '@/shared/test-utils/resolveAsyncServerTree';
import ko from '../../../../messages/ko.json';
import { MarketArticlePage } from '../MarketArticlePage';
import { MarketKrArticlePage } from '../MarketKrArticlePage';
import { MarketKrPreopenArticlePage } from '../MarketKrPreopenArticlePage';
import { MarketPreopenArticlePage } from '../MarketPreopenArticlePage';

const t = ko.views['market-daily'];

const ADJACENT_US: MarketArticleAdjacent = {
    previous: {
        kind: 'close',
        market: 'us',
        slug: '2026-12-08',
        sessionDate: '2026-12-08',
    },
    next: {
        kind: 'close',
        market: 'us',
        slug: '2026-12-10',
        sessionDate: '2026-12-10',
    },
};

const CASES = [
    {
        name: '미국 마감',
        render: (adjacent?: MarketArticleAdjacent) =>
            MarketArticlePage({
                locale: 'ko',
                article: marketArticleRecord(),
                adjacent,
            }),
        previous: t.adjacentPreviousClose,
        next: t.adjacentNextClose,
        adjacent: ADJACENT_US,
        hrefs: ['/market/daily/us/2026-12-08', '/market/daily/us/2026-12-10'],
    },
    {
        name: '미국 개장 전',
        render: (adjacent?: MarketArticleAdjacent) =>
            MarketPreopenArticlePage({
                locale: 'ko',
                article: preopenArticleRecord(),
                adjacent,
            }),
        previous: t.adjacentPreviousPreopen,
        next: t.adjacentNextPreopen,
        adjacent: {
            previous: {
                kind: 'preopen' as const,
                market: 'us' as const,
                slug: '2026-12-09',
                sessionDate: '2026-12-09',
            },
            next: null,
        },
        hrefs: ['/market/daily/us/2026-12-09/preopen'],
    },
    {
        name: '한국 마감',
        render: (adjacent?: MarketArticleAdjacent) =>
            MarketKrArticlePage({
                locale: 'ko',
                article: krCloseArticleRecord(),
                adjacent,
            }),
        previous: t.adjacentPreviousClose,
        next: t.adjacentNextClose,
        adjacent: {
            previous: null,
            next: {
                kind: 'close' as const,
                market: 'kr' as const,
                slug: '2026-12-12',
                sessionDate: '2026-12-12',
            },
        },
        hrefs: ['/market/daily/kr/2026-12-12'],
    },
    {
        name: '한국 개장 전',
        render: (adjacent?: MarketArticleAdjacent) =>
            MarketKrPreopenArticlePage({
                locale: 'ko',
                article: krPreopenArticleRecord(),
                adjacent,
            }),
        previous: t.adjacentPreviousPreopen,
        next: t.adjacentNextPreopen,
        adjacent: {
            previous: {
                kind: 'preopen' as const,
                market: 'kr' as const,
                slug: '2026-12-10',
                sessionDate: '2026-12-10',
            },
            next: null,
        },
        hrefs: ['/market/daily/kr/2026-12-10/preopen'],
    },
];

beforeEach(() => {
    vi.stubGlobal(
        'matchMedia',
        () =>
            ({
                matches: false,
                addEventListener: () => {},
                removeEventListener: () => {},
            }) as unknown as MediaQueryList
    );
});

async function renderCase(tree: Promise<ReactElement>) {
    return renderWithIntl(
        (await resolveAsyncServerTree(await tree)) as ReactElement
    );
}

describe.each(CASES)('이전·다음 글 링크: $name', testCase => {
    it('이웃 글이 있으면 같은 종류의 이전·다음 링크를 글 본문 안에 둔다', async () => {
        await renderCase(testCase.render(testCase.adjacent));

        const nav = screen.getByRole('navigation', { name: t.adjacentLabel });
        expect(nav.closest('article')).not.toBeNull();
        expect(
            [...nav.querySelectorAll('a')].map(link =>
                link.getAttribute('href')
            )
        ).toEqual(testCase.hrefs);
        expect(nav).toHaveTextContent(
            testCase.adjacent.previous === null
                ? testCase.next
                : testCase.previous
        );
    });

    it('이웃을 읽지 못했으면(adjacent 없음) 링크 구역이 없다', async () => {
        await renderCase(testCase.render(undefined));

        expect(
            screen.queryByRole('navigation', { name: t.adjacentLabel })
        ).not.toBeInTheDocument();
    });

    it('이웃이 하나도 없으면 링크 구역이 없다', async () => {
        await renderCase(testCase.render({ previous: null, next: null }));

        expect(
            screen.queryByRole('navigation', { name: t.adjacentLabel })
        ).not.toBeInTheDocument();
    });
});
