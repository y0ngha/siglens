// 검색 패널은 앱 라우터·검색 오버레이가 있어야 그려진다. 여기서는 끝 카드에 놓였는지만 본다.
vi.mock('@/features/ticker-search/ui/SymbolSearchPanel', () => ({
    SymbolSearchPanel: () => <div data-testid="symbol-search-panel" />,
}));
vi.mock('next-intl/server', () => ({
    getTranslations: vi.fn(
        async ({ namespace }: { locale: string; namespace: string }) =>
            createTranslator({ locale: 'ko', messages: ko, namespace } as never)
    ),
}));

import { screen, within } from '@testing-library/react';
import { createTranslator } from 'next-intl';
import type { ReactElement } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { BENCHMARK_FIXTURE } from '@/entities/benchmark/__tests__/fixtures/benchmarkFixture';
import { AI_SITE_URL } from '@/shared/config/aiHost';
import { HEADING_SUBSECTION } from '@/shared/lib/typographyStyles';
import { koMessage } from '@/shared/test-utils/koMessage';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { resolveAsyncServerTree } from '@/shared/test-utils/resolveAsyncServerTree';
import ko from '../../../../messages/ko.json';
import { AboutPage } from '../AboutPage';
import { EMPTY_SKILL_COUNTS, getAboutFaq } from '../lib/aboutContent';

const COUNTS = {
    ...EMPTY_SKILL_COUNTS,
    indicators: 39,
    candlesticks: 8,
    patterns: 17,
    strategies: 8,
};

async function renderPage() {
    renderWithIntl(
        await AboutPage({
            locale: 'ko',
            title: 'SIGLENS 소개',
            counts: COUNTS,
            faq: await getAboutFaq('ko'),
            updatedAt: '2026년 9월 24일',
        })
    );
}

describe('AboutPage', () => {
    beforeAll(() => {
        // ReportReplay checks this on mount; stay still so the frame is stable.
        vi.stubGlobal(
            'matchMedia',
            vi.fn().mockReturnValue({
                matches: true,
                addEventListener: vi.fn(),
                removeEventListener: vi.fn(),
            })
        );
    });

    it('lays out one h1 and the sections in order', async () => {
        await renderPage();
        expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
        expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
            ko.views.about.hero.title
        );
        expect(
            screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent)
        ).toEqual([
            ko.views.about.replay.title,
            ko.views.about.pain.title,
            ko.views.about.data.title,
            ko.views.about.method.title,
            ko.views.about.operator.title,
            ko.views.about.limits.title,
            ko.views.about.faq.title,
            ko.views.about.more.title,
            ko.views.about.end.title,
        ]);
        // The header already has search; the hero is headline and lede only.
        expect(screen.queryByRole('searchbox')).toBeNull();
    });

    it('ends with the ticker search, not a button to one fixed ticker', async () => {
        await renderPage();
        const end = screen
            .getByRole('heading', { level: 2, name: ko.views.about.end.title })
            .closest('section') as HTMLElement;

        expect(
            within(end).getByTestId('symbol-search-panel')
        ).toBeInTheDocument();
        expect(within(end).queryByRole('link')).toBeNull();
        expect(screen.getAllByTestId('symbol-search-panel')).toHaveLength(1);
    });

    it('interpolates the live skill counts', async () => {
        await renderPage();
        expect(
            screen.getByText(
                '가격과 거래량으로 이동평균, RSI, MACD 같은 보조지표 39종을 계산해요.'
            )
        ).toBeInTheDocument();
        expect(document.body.textContent).not.toMatch(/\{\w+\}/);
    });

    it('server-renders a whole example report', async () => {
        await renderPage();
        const region = screen.getByRole('region', {
            name: ko.views.about.replay.region,
        });
        expect(region).toHaveTextContent('siglens.io/AAPL');
        expect(region).toHaveTextContent(
            koMessage('widgets.backtesting.record.levelFamily.ma')
        );
        expect(region).toHaveTextContent(
            ko.views.about.replay.aapl.a1.replace(/<\/?b>/g, '')
        );
    });

    it('shows none of the old made-up example figures, and says so', async () => {
        await renderPage();
        const region = screen.getByRole('region', {
            name: ko.views.about.replay.region,
        });
        const text = region.textContent ?? '';
        [
            '+6.2%',
            '$221',
            '$238',
            'RSI는 64',
            '-4.1%',
            '70,000원',
            '$68,500',
            '$63,200',
            '+1.3%',
        ].forEach(literal => {
            expect(text).not.toContain(literal);
        });
        expect(text).toContain(ko.views.about.replay.badge);
        expect(document.body).toHaveTextContent(ko.views.about.replay.note);
    });

    it('keeps the E-E-A-T content: operator links, method, limits, disclaimer', async () => {
        await renderPage();
        expect(
            screen.getByRole('link', { name: ko.views.about.operator.email })
        ).toHaveAttribute('href', 'mailto:dev.y0ngha@gmail.com');
        expect(
            screen.getByRole('link', { name: ko.views.about.operator.github })
        ).toHaveAttribute('href', 'https://github.com/y0ngha');
        expect(
            screen.getByRole('link', { name: ko.views.about.operator.coreRepo })
        ).toHaveAttribute('href', 'https://github.com/y0ngha/siglens-core');
        expect(
            screen.getByText(ko.views.about.method.freshQuote)
        ).toBeInTheDocument();
        expect(
            screen.getByText(ko.views.about.limits.levels)
        ).toBeInTheDocument();
        expect(
            screen.getByText(ko.views.about.limits.disclaimer, { exact: false })
        ).toBeInTheDocument();
        expect(
            screen.getByRole('link', { name: ko.views.about.limits.terms })
        ).toHaveAttribute('href', '/terms');
    });

    it('links the method section to the methodology page', async () => {
        await renderPage();
        const methodSection = screen
            .getByRole('heading', { name: ko.views.about.method.title })
            .closest('section')!;
        expect(
            within(methodSection).getByRole('link', {
                name: ko.views.about.method.methodology,
            })
        ).toHaveAttribute('href', '/methodology');
        // The existing backtesting link stays next to it.
        expect(
            within(methodSection).getByRole('link', {
                name: ko.views.about.method.backtest,
            })
        ).toHaveAttribute('href', '/backtesting');
    });

    it('lists eight data tiles, each linking into a real ticker tab', async () => {
        await renderPage();
        const tiles = screen.getAllByRole('heading', { level: 3 });
        // 8 data tiles + 3 method steps + the freshness box.
        expect(tiles).toHaveLength(12);
        expect(
            screen.getByRole('link', { name: '삼성전자 재무제표 보기' })
        ).toHaveAttribute('href', '/005930.KS/financials');
        expect(
            screen.getByRole('link', { name: '엔비디아 옵션 보기' })
        ).toHaveAttribute('href', '/NVDA/options');
    });

    it('draws every h3 with the subsection token, a step below its h2', async () => {
        await renderPage();
        const h3s = screen.getAllByRole('heading', { level: 3 });
        for (const heading of h3s) {
            for (const token of HEADING_SUBSECTION.split(' ')) {
                expect(heading).toHaveClass(token);
            }
        }
    });

    it('renders the same FAQ the JSON-LD is built from', async () => {
        await renderPage();
        const faq = await getAboutFaq('ko');
        const section = screen
            .getByRole('heading', { name: ko.views.about.faq.title })
            .closest('section')!;
        for (const { question, answer } of faq) {
            expect(within(section).getByText(question)).toBeInTheDocument();
            expect(within(section).getByText(answer)).toBeInTheDocument();
        }
    });

    it('links across to the SIGLENS AI about page', async () => {
        await renderPage();
        expect(
            screen.getByRole('link', { name: ko.views.about.more.ai })
        ).toHaveAttribute('href', 'https://ai.siglens.io/about');
    });
});

describe('AboutPage benchmark summary', () => {
    async function renderWithBenchmark(
        benchmark: Parameters<typeof AboutPage>[0]['benchmark']
    ) {
        // 요약 위젯이 async 서버 컴포넌트라 트리를 먼저 풀어 준다.
        renderWithIntl(
            (await resolveAsyncServerTree(
                await AboutPage({
                    locale: 'ko',
                    title: 'SIGLENS 소개',
                    counts: COUNTS,
                    faq: await getAboutFaq('ko'),
                    updatedAt: '2026년 9월 24일',
                    benchmark,
                })
            )) as ReactElement
        );
    }

    it('renders no benchmark section or link while the gate is shut', async () => {
        await renderWithBenchmark(null);
        expect(
            screen.queryByRole('heading', {
                name: ko.widgets['benchmark-summary'].title,
            })
        ).toBeNull();
        expect(
            screen.queryByRole('link', {
                name: ko.widgets['benchmark-summary'].more,
            })
        ).toBeNull();
    });

    it('renders the result summary linking to the ai host once published', async () => {
        await renderWithBenchmark(BENCHMARK_FIXTURE);
        expect(
            screen.getByRole('heading', {
                name: ko.widgets['benchmark-summary'].title,
            })
        ).toBeTruthy();
        expect(
            screen
                .getByRole('link', {
                    name: ko.widgets['benchmark-summary'].more,
                })
                .getAttribute('href')
        ).toBe(`${AI_SITE_URL}/benchmark`);
    });
});
