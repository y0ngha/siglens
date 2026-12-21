import { screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { guideEntry } from '@/__tests__/fixtures/guideFixtures';
import { AI_SITE_URL } from '@/shared/config/aiHost';
import type { Locale } from '@/shared/i18n/locales';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { resolveAsyncServerTree } from '@/shared/test-utils/resolveAsyncServerTree';
import ja from '../../../../messages/ja.json';
import ko from '../../../../messages/ko.json';
import { GuideCategoryPage } from '../GuideCategoryPage';
import { GuideHubPage } from '../GuideHubPage';
import { GuideUnavailablePage } from '../GuideUnavailablePage';

const g = ko.views.guide;

const ENTRIES = [
    guideEntry({ slug: 'doji', category: 'candlesticks', title: '도지' }),
    guideEntry({ slug: 'rsi', title: 'RSI', bodyMd: '무거운 본문' }),
    guideEntry({ slug: 'macd', title: 'MACD', order: 2 }),
    guideEntry({
        slug: 'fibonacci',
        category: 'strategies',
        title: '피보나치',
    }),
];

async function renderServer(
    tree: Promise<React.JSX.Element>,
    locale: Locale = 'ko'
) {
    return renderWithIntl(
        (await resolveAsyncServerTree(await tree)) as ReactElement,
        { locale }
    );
}

describe('GuideHubPage', () => {
    it('h1과 소개 문장을 보여 준다', async () => {
        await renderServer(GuideHubPage({ locale: 'ko', entries: ENTRIES }));

        expect(
            screen.getByRole('heading', { level: 1, name: g.hubTitle })
        ).toBeInTheDocument();
        expect(screen.getByText(g.hubIntro)).toBeInTheDocument();
    });

    it('브레드크럼의 마지막 마디가 현재 위치다', async () => {
        await renderServer(GuideHubPage({ locale: 'ko', entries: ENTRIES }));

        const nav = screen.getByRole('navigation', {
            name: /경로|breadcrumb/i,
        });
        expect(within(nav).getByText(g.hubTitle)).toHaveAttribute(
            'aria-current',
            'page'
        );
    });

    it('모든 항목을 분류 섹션 아래 링크로 싣는다(크롤 가능)', async () => {
        await renderServer(GuideHubPage({ locale: 'ko', entries: ENTRIES }));

        for (const entry of ENTRIES) {
            expect(
                screen.getByRole('link', { name: new RegExp(entry.title) })
            ).toHaveAttribute('href', `/guide/${entry.category}/${entry.slug}`);
        }
    });

    it('끝에 분석 방법과 기록 묶음(분석 방법, 백테스트, 벤치마크, 소개)을 둔다', async () => {
        await renderServer(GuideHubPage({ locale: 'ko', entries: ENTRIES }));

        const nav = screen.getByRole('navigation', { name: g.trustHeading });
        expect(
            within(nav)
                .getAllByRole('link')
                .map(link => link.getAttribute('href'))
        ).toEqual([
            '/methodology',
            '/backtesting',
            `${AI_SITE_URL}/benchmark`,
            '/about',
        ]);
        expect(
            within(nav).getByRole('link', { name: g.trustBenchmark })
        ).toHaveAttribute('href', `${AI_SITE_URL}/benchmark`);
    });

    it('일본어 로케일은 일본어 문구와 접두사 링크를 쓴다', async () => {
        await renderServer(
            GuideHubPage({ locale: 'ja', entries: ENTRIES }),
            'ja'
        );

        expect(
            screen.getByRole('heading', {
                level: 1,
                name: ja.views.guide.hubTitle,
            })
        ).toBeInTheDocument();
        expect(screen.getByRole('link', { name: /RSI/ })).toHaveAttribute(
            'href',
            '/ja/guide/indicators/rsi'
        );
    });
});

describe('GuideCategoryPage', () => {
    async function renderCategory() {
        return renderServer(
            GuideCategoryPage({
                locale: 'ko',
                category: 'indicators',
                entries: ENTRIES,
            })
        );
    }

    it('h1은 분류 이름이고 소개 단락이 있다', async () => {
        await renderCategory();

        expect(
            screen.getByRole('heading', {
                level: 1,
                name: g.categoryIndicators,
            })
        ).toBeInTheDocument();
        expect(screen.getByText(g.categoryIntroIndicators)).toBeInTheDocument();
    });

    it('브레드크럼은 가이드 허브로 되돌아가는 링크를 가진다', async () => {
        await renderCategory();

        const nav = screen.getByRole('navigation', {
            name: /경로|breadcrumb/i,
        });
        expect(
            within(nav).getByRole('link', { name: g.hubTitle })
        ).toHaveAttribute('href', '/guide');
    });

    it('시장 용어 해설 분류의 브레드크럼에는 차트 가이드 마디가 없다', async () => {
        await renderServer(
            GuideCategoryPage({
                locale: 'ko',
                category: 'macro',
                entries: [guideEntry({ slug: 'pce', category: 'macro' })],
            })
        );

        const nav = screen.getByRole('navigation', {
            name: /경로|breadcrumb/i,
        });
        expect(
            within(nav).queryByRole('link', { name: g.hubTitle })
        ).toBeNull();
        expect(within(nav).getByText(g.categoryMacro)).toBeInTheDocument();
    });

    it('그 분류의 카드만 보여 준다', async () => {
        await renderCategory();

        expect(
            screen.getAllByRole('heading', { level: 3 }).map(h => h.textContent)
        ).toEqual(['RSI', 'MACD']);
    });

    it('다른 분류 네 곳으로 가는 타일을 보여 준다(자기 자신은 뺀다)', async () => {
        await renderServer(
            GuideCategoryPage({
                locale: 'ko',
                category: 'indicators',
                entries: [
                    ...ENTRIES,
                    guideEntry({
                        slug: 'rsi-how-to-read',
                        category: 'howto',
                        title: 'RSI 보는 법',
                    }),
                    guideEntry({
                        slug: 'double-bottom',
                        category: 'chart-patterns',
                        title: '이중바닥',
                    }),
                ],
            })
        );

        const nav = screen.getByRole('navigation', { name: g.otherCategories });
        expect(
            within(nav)
                .getAllByRole('link')
                .map(a => a.getAttribute('href'))
        ).toEqual([
            '/guide/howto',
            '/guide/candlesticks',
            '/guide/chart-patterns',
            '/guide/strategies',
        ]);
        expect(
            within(nav).getByRole('link', { name: /전략과 이론/ })
        ).toHaveTextContent('1개 항목');
    });

    it('항목이 없는 분류는 "0개" 타일로 보이지 않게 뺀다', async () => {
        await renderCategory();

        const nav = screen.getByRole('navigation', { name: g.otherCategories });
        expect(
            within(nav)
                .getAllByRole('link')
                .map(a => a.getAttribute('href'))
        ).toEqual(['/guide/candlesticks', '/guide/strategies']);
        expect(nav).not.toHaveTextContent('0개');
    });
});

describe('GuideUnavailablePage', () => {
    it('빈 화면이 아니라 안내와 홈으로 가는 길을 낸다', async () => {
        await renderServer(GuideUnavailablePage({ locale: 'ko' }));

        expect(
            screen.getByRole('heading', { level: 1, name: g.hubTitle })
        ).toBeInTheDocument();
        expect(screen.getByText(g.unavailableTitle)).toBeInTheDocument();
        expect(screen.getByText(g.unavailableBody)).toBeInTheDocument();
        expect(
            screen.getByRole('link', { name: g.unavailableHome })
        ).toHaveAttribute('href', '/');
    });
});
