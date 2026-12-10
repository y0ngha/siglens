/** 카드 자체(열림 판정·버튼)는 `MarketWrapMailCard.test.tsx`가 본다. 여기서는 자리와 로케일 조건만 본다. */
vi.mock('@/features/mail-alert/ui/MarketWrapMailCard', () => ({
    MarketWrapMailCard: () => <div data-testid="market-wrap-mail-card" />,
}));

import { screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { marketArticleListItem } from '@/__tests__/fixtures/marketArticleFixtures';
import type { Locale } from '@/shared/i18n/locales';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { resolveAsyncServerTree } from '@/shared/test-utils/resolveAsyncServerTree';
import ko from '../../../../messages/ko.json';
import { MarketDailyHubPage } from '../MarketDailyHubPage';

const t = ko.views['market-daily'];

async function renderHub(
    items: ReturnType<typeof marketArticleListItem>[],
    locale: Locale = 'ko'
) {
    const tree = await MarketDailyHubPage({ locale, items });
    return renderWithIntl(
        (await resolveAsyncServerTree(tree)) as ReactElement,
        {
            locale,
        }
    );
}

const LATEST = marketArticleListItem();
const EARLIER = marketArticleListItem({
    slug: '2026-12-08',
    sessionDate: '2026-12-08',
    title: '12월 8일 미국 증시 마감: S&P 500 0.21% 하락, 나스닥 0.40% 하락',
});
const TABLES_ONLY = marketArticleListItem({
    slug: '2026-12-07',
    sessionDate: '2026-12-07',
    title: '12월 7일 미국 증시 마감',
    status: 'data_only',
    narrative: null,
    summary: null,
    indexable: false,
    publishedAt: null,
});

describe('MarketDailyHubPage', () => {
    it('h1 하나와 소개, 최신 글 카드, 지난 글 목록을 그린다', async () => {
        await renderHub([LATEST, EARLIER, TABLES_ONLY]);

        expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
        expect(
            screen.getByRole('heading', { level: 1, name: t.hubTitle })
        ).toBeInTheDocument();
        expect(screen.getByText(t.hubIntro)).toBeInTheDocument();
        // 최신 글은 카드(요약 포함)로 앞에 있고
        expect(
            screen.getByRole('heading', { level: 2, name: LATEST.title })
        ).toBeInTheDocument();
        expect(screen.getByText(LATEST.summary ?? '')).toBeInTheDocument();
        // 나머지는 목록이다.
        const list = screen
            .getByRole('heading', { name: t.hubListHeading })
            .closest('section') as HTMLElement;
        expect(within(list).getAllByRole('listitem')).toHaveLength(2);
        expect(
            within(list).getByRole('link', { name: new RegExp(EARLIER.title) })
        ).toHaveAttribute('href', '/market/daily/us/2026-12-08');
    });

    it('표만 있는 글은 목록에서 그렇다고 밝힌다', async () => {
        await renderHub([LATEST, TABLES_ONLY]);

        expect(
            screen.getByText(
                t.hubItemDataOnly.replace('{date}', '2026년 12월 7일')
            )
        ).toBeInTheDocument();
    });

    it('글이 하나면 지난 글 목록 제목을 그리지 않는다', async () => {
        await renderHub([LATEST]);

        expect(
            screen.queryByRole('heading', { name: t.hubListHeading })
        ).not.toBeInTheDocument();
    });

    it('글이 없으면 한 문장과 /market 링크 하나로 끝난다(UX-4)', async () => {
        await renderHub([]);

        expect(screen.getByText(t.hubEmpty)).toBeInTheDocument();
        const body = within(
            screen.getByText(t.hubEmpty).closest('[lang="ko"]') as HTMLElement
        );
        const links = body.getAllByRole('link');
        expect(links).toHaveLength(1);
        expect(links[0]).toHaveAttribute('href', '/market');
        expect(links[0]).toHaveTextContent(t.hubEmptyLink);
        expect(body.queryByRole('list')).not.toBeInTheDocument();
    });

    it('최신 글 카드는 lang="ko" 영역 밖에 있어 화면 로케일 라벨이 ko 안에 섞이지 않는다', async () => {
        await renderHub([LATEST, EARLIER]);

        const card = screen
            .getByRole('heading', { level: 2, name: LATEST.title })
            .closest('section') as HTMLElement;
        expect(card.closest('[lang="ko"]')).toBeNull();
        // 제목과 요약은 한국어 원문이라 스스로 ko를 단다.
        expect(
            screen.getByRole('heading', { level: 2, name: LATEST.title })
        ).toHaveAttribute('lang', 'ko');
        expect(
            screen.getByRole('heading', { level: 1 }).closest('[lang="ko"]')
        ).not.toBeNull();
    });

    it('광고가 없다(목록 화면)', async () => {
        await renderHub([LATEST, EARLIER]);

        expect(
            screen.queryByRole('complementary', { name: '광고' })
        ).not.toBeInTheDocument();
    });

    it('아침 메일 카드가 최신 글 카드 뒤, 지난 글 목록 앞에 있다(첫 화면 밖, 늦게 열려도 레이아웃이 밀리지 않는다)', async () => {
        await renderHub([LATEST, EARLIER]);

        const card = screen.getByTestId('market-wrap-mail-card');
        expect(
            screen
                .getByRole('heading', { level: 2, name: LATEST.title })
                .compareDocumentPosition(card) &
                Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();
        expect(
            card.compareDocumentPosition(
                screen.getByRole('heading', {
                    level: 2,
                    name: t.hubListHeading,
                })
            ) & Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();
    });

    it('글이 없는 화면에는 카드를 두지 않는다(그 화면의 한 가지는 /market 링크다)', async () => {
        await renderHub([]);

        expect(
            screen.queryByTestId('market-wrap-mail-card')
        ).not.toBeInTheDocument();
    });

    it.each(['en', 'ja', 'zh'] as const)(
        '%s 화면에는 카드를 두지 않는다(메일 항목이 한국어다)',
        async locale => {
            await renderHub([LATEST, EARLIER], locale);

            expect(
                screen.queryByTestId('market-wrap-mail-card')
            ).not.toBeInTheDocument();
        }
    );

    it('화면에 채움 버튼이 없다(카드 안의 버튼이 유일한 주 버튼이 된다)', async () => {
        await renderHub([LATEST, EARLIER]);

        expect(screen.queryAllByRole('button')).toHaveLength(0);
    });
});
