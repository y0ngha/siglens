/** 카드 자체(열림 판정·버튼)는 `MarketWrapMailCard.test.tsx`가 본다. 여기서는 자리와 로케일 조건만 본다. */
vi.mock('@/features/mail-alert/ui/MarketWrapMailCard', () => ({
    MarketWrapMailCard: () => <div data-testid="market-wrap-mail-card" />,
}));

import { screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import {
    krCloseArticleDbRow,
    krPreopenArticleDbRow,
    marketArticleListItem,
} from '@/__tests__/fixtures/marketArticleFixtures';
import { toArticleListItem } from '@/entities/market-article/lib/mapArticleRow';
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

    describe('장 시작 전 글', () => {
        const PREOPEN = marketArticleListItem({
            kind: 'preopen',
            slug: '2026-12-10',
            sessionDate: '2026-12-10',
            title: '12월 10일 미국 증시 개장 전: S&P 500 선물 0.30% 상승',
        });
        const PREOPEN_TABLES_ONLY = marketArticleListItem({
            kind: 'preopen',
            slug: '2026-12-11',
            sessionDate: '2026-12-11',
            title: '12월 11일 미국 증시 개장 전',
            status: 'data_only',
            narrative: null,
            summary: null,
            indexable: false,
            publishedAt: null,
        });

        const NEWEST_CLOSE = marketArticleListItem({
            slug: '2026-12-12',
            sessionDate: '2026-12-12',
            title: '12월 12일 미국 증시 마감: S&P 500 보합',
        });

        it('목록에 /preopen 주소로 함께 보이고 날짜 옆에 "개장 전"을 붙여 마감 글과 가른다', async () => {
            await renderHub([NEWEST_CLOSE, PREOPEN, LATEST, EARLIER]);

            const list = screen
                .getByRole('heading', { name: t.hubListHeading })
                .closest('section') as HTMLElement;
            expect(
                within(list).getByRole('link', {
                    name: new RegExp(PREOPEN.title),
                })
            ).toHaveAttribute('href', '/market/daily/us/2026-12-10/preopen');
            expect(
                screen.getByText(
                    t.hubItemPreopen.replace('{date}', '2026년 12월 10일')
                )
            ).toBeInTheDocument();
        });

        it('카드는 두 종류를 합친 가장 최신 글이다: 장 시작 전 글이 더 새로우면 그 글이 카드가 된다', async () => {
            await renderHub([PREOPEN, LATEST, EARLIER]);

            expect(
                screen.getByRole('heading', { level: 2, name: PREOPEN.title })
            ).toBeInTheDocument();
            expect(
                screen.getByRole('link', {
                    name: new RegExp(
                        ko.widgets['market-article'].card.readPreopen
                    ),
                })
            ).toHaveAttribute('href', '/market/daily/us/2026-12-10/preopen');
            expect(
                screen.queryByRole('heading', {
                    level: 2,
                    name: LATEST.title,
                })
            ).not.toBeInTheDocument();
        });

        it('마감 글이 하나도 없고 장 시작 전 글만 있어도 빈 화면이 아니라 그 글이 카드가 된다', async () => {
            await renderHub([PREOPEN]);

            expect(screen.queryByText(t.hubEmpty)).not.toBeInTheDocument();
            expect(
                screen.getByRole('heading', { level: 2, name: PREOPEN.title })
            ).toBeInTheDocument();
            expect(
                screen.getByText(
                    ko.widgets['market-article'].card.eyebrowPreopen
                )
            ).toBeInTheDocument();
        });

        it('표만 있는 장 시작 전 글은 그렇다고 밝힌다', async () => {
            await renderHub([NEWEST_CLOSE, PREOPEN_TABLES_ONLY, LATEST]);

            expect(
                screen.getByText(
                    t.hubItemPreopenDataOnly.replace(
                        '{date}',
                        '2026년 12월 11일'
                    )
                )
            ).toBeInTheDocument();
        });

        it('같은 날짜의 두 글은 목록에서 키가 겹치지 않는다(경고 없이 그린다)', async () => {
            const sameDayPreopen = marketArticleListItem({
                kind: 'preopen',
                slug: '2026-12-08',
                sessionDate: '2026-12-08',
                title: '12월 8일 미국 증시 개장 전',
            });
            const errors = vi
                .spyOn(console, 'error')
                .mockImplementation(() => {});

            await renderHub([LATEST, EARLIER, sameDayPreopen]);

            expect(errors).not.toHaveBeenCalled();
            errors.mockRestore();
        });
    });

    describe('한국 글', () => {
        const KR_CLOSE = toArticleListItem(krCloseArticleDbRow());
        const KR_PREOPEN = toArticleListItem(krPreopenArticleDbRow());

        it('가장 최근 글이 한국 글이면 카드가 한국 글 주소로 이어진다', async () => {
            await renderHub([KR_CLOSE, LATEST]);

            const card = screen
                .getByRole('heading', { level: 2, name: KR_CLOSE.title })
                .closest('section') as HTMLElement;
            expect(
                within(card).getByRole('link', {
                    name: new RegExp(ko.widgets['market-article'].card.read),
                })
            ).toHaveAttribute('href', '/market/daily/kr/2026-12-11');
        });

        it('지난 글 목록은 한국 마감·개장 전 글을 /kr/ 주소로 잇는다', async () => {
            await renderHub([LATEST, KR_CLOSE, KR_PREOPEN]);

            const list = screen
                .getByRole('heading', { name: t.hubListHeading })
                .closest('section') as HTMLElement;
            expect(
                within(list)
                    .getAllByRole('link')
                    .map(link => link.getAttribute('href'))
            ).toEqual([
                '/market/daily/kr/2026-12-11',
                '/market/daily/kr/2026-12-11/preopen',
            ]);
        });

        it('한국 개장 전 글 줄에는 개장 전 문구가 붙는다', async () => {
            await renderHub([LATEST, KR_PREOPEN]);

            expect(
                screen.getByText(
                    t.hubItemPreopen.replace('{date}', '2026년 12월 11일')
                )
            ).toBeInTheDocument();
        });

        it('같은 세션 날짜의 한국 글과 미국 글은 키가 겹치지 않는다(경고 없이 그린다)', async () => {
            const sameDayKr = toArticleListItem(
                krCloseArticleDbRow({
                    slug: '2026-12-09',
                    sessionDate: '2026-12-09',
                })
            );
            const errors = vi
                .spyOn(console, 'error')
                .mockImplementation(() => {});

            await renderHub([LATEST, sameDayKr, EARLIER]);

            expect(errors).not.toHaveBeenCalled();
            errors.mockRestore();
        });
    });

    describe('시장별 시황 모음 링크', () => {
        function marketLinks() {
            const nav = screen
                .queryByRole('heading', { name: t.hubMarketsHeading })
                ?.closest('nav');
            return nav === null || nav === undefined
                ? []
                : within(nav as HTMLElement)
                      .getAllByRole('link')
                      .map(link => [
                          link.textContent,
                          link.getAttribute('href'),
                      ]);
        }

        it('글이 있는 시장마다 시장 허브로 가는 링크를 둔다(미국, 한국 순서)', async () => {
            await renderHub([LATEST, toArticleListItem(krCloseArticleDbRow())]);

            expect(marketLinks()).toEqual([
                ['미국 증시 마감 시황 모음', '/market/daily/us'],
                ['코스피 마감 시황 모음', '/market/daily/kr'],
            ]);
        });

        it('글이 없는 시장 허브로는 잇지 않는다(빈 화면 noindex 페이지로 보내지 않는다)', async () => {
            await renderHub([LATEST, EARLIER]);

            expect(marketLinks()).toEqual([
                ['미국 증시 마감 시황 모음', '/market/daily/us'],
            ]);
        });

        it('글이 하나도 없으면 시장별 구역도 없다', async () => {
            await renderHub([]);

            expect(marketLinks()).toEqual([]);
        });
    });
});
