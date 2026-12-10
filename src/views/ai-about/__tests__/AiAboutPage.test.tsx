vi.mock('next-intl/server', () => ({
    getTranslations: vi.fn(
        async ({ namespace }: { locale: string; namespace: string }) =>
            createTranslator({ locale: 'ko', messages: ko, namespace } as never)
    ),
}));

import { render, screen, within } from '@testing-library/react';
import { createTranslator } from 'next-intl';
import type { ReactElement } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { BENCHMARK_FIXTURE } from '@/entities/benchmark/__tests__/fixtures/benchmarkFixture';
import type { BenchmarkRelease } from '@/entities/benchmark/types';
import { AI_SITE_URL } from '@/shared/config/aiHost';
import { koMessage } from '@/shared/test-utils/koMessage';
import { resolveAsyncServerTree } from '@/shared/test-utils/resolveAsyncServerTree';
import ko from '../../../../messages/ko.json';
import { AiAboutPage } from '../AiAboutPage';
import { getAboutFaq } from '../lib/aboutContent';

async function renderPage(
    localePrefix = '',
    benchmark: BenchmarkRelease | null = null
) {
    const locale = localePrefix === '/en' ? 'en' : 'ko';
    // 요약 위젯이 async 서버 컴포넌트라 트리를 먼저 풀어 준다.
    render(
        (await resolveAsyncServerTree(
            await AiAboutPage({
                locale,
                siteUrl: 'https://siglens.io',
                localePrefix,
                faq: await getAboutFaq(locale),
                benchmark,
            })
        )) as ReactElement
    );
}

describe('AiAboutPage', () => {
    beforeAll(() => {
        // ChatReplay checks this on mount; stay still so the rendered frame is stable.
        vi.stubGlobal(
            'matchMedia',
            vi.fn().mockReturnValue({
                matches: true,
                addEventListener: vi.fn(),
                removeEventListener: vi.fn(),
            })
        );
    });

    it('lays out the approved sections in order', async () => {
        await renderPage();
        expect(
            screen.getByRole('heading', {
                level: 1,
                name: koMessage('views.ai-about.hero.title'),
            })
        ).toBeInTheDocument();
        const h2s = screen
            .getAllByRole('heading', { level: 2 })
            .map(h => h.textContent);
        expect(h2s).toEqual([
            '이런 점이 답답했다면',
            '답할 때 이런 데이터를 분석해요',
            '자주 묻는 질문',
            '시그렌즈에서 더 보기',
            '물어볼 종목이 있나요?',
        ]);
    });

    it('plays a whole example conversation in the server HTML (first scenario, complete)', async () => {
        await renderPage();
        const region = screen.getByRole('region', {
            name: koMessage('views.ai-about.replay.region'),
        });
        expect(region).toHaveTextContent(koMessage('views.ai-about.samsung.q'));
        expect(region).toHaveTextContent('삼성전자의 가장 최근 종가');
        expect(region).toHaveTextContent('기준 최근 종가');
        expect(region).toHaveTextContent(
            '종목 검색, 시세, 차트와 지표 및 시그렌즈 분석 확인'
        );
        // Markup tags are parsed, never shown as text.
        expect(region.textContent).not.toMatch(/<\/?(b|up|down)>/);
    });

    it('shows none of the old made-up example figures, and says so', async () => {
        await renderPage();
        const text = document.body.textContent ?? '';
        [
            '71,800',
            '72,400',
            '69,950',
            '97,400',
            '98,100',
            '45배',
            '210달러',
            '182달러',
            '+56%',
            '2.9%',
            '+3.4%',
            '0.71',
            '41%',
            '2026-09-18',
            '2026-09-19',
            '09-18 종가',
            '뉴스 12건',
            '뉴스 40건',
            '웹 검색 3건',
            '3.0초',
            'RSI 지표는 54',
        ].forEach(literal => {
            expect(text).not.toContain(literal);
        });
        expect(text).toContain(ko.views['ai-about'].replay.note);
    });

    it('lists the eight data sources and the five complaints', async () => {
        await renderPage();
        expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(8);
        expect(
            screen.getAllByText(koMessage('views.ai-about.pain.wasLabel'))
        ).toHaveLength(5);
    });

    it('renders the same FAQ the JSON-LD is built from', async () => {
        await renderPage();
        const faq = await getAboutFaq('ko');
        expect(faq).toHaveLength(8);
        for (const { question, answer } of faq) {
            const summary = screen.getByText(question);
            expect(summary.closest('details')).toHaveTextContent(answer);
        }
        expect(faq.find(f => f.question === '돈이 드나요?')?.answer).toContain(
            '하루 10번'
        );
    });

    it('sends every CTA to the chat home of the page locale', async () => {
        await renderPage();
        for (const name of [
            '물어보기',
            '시그렌즈 AI에게 물어보기',
            '시그렌즈 AI 열기',
        ])
            expect(screen.getByRole('link', { name })).toHaveAttribute(
                'href',
                '/'
            );
        const more = screen.getByRole('navigation', {
            name: '시그렌즈에서 더 보기',
        });
        expect(
            within(more).getByRole('link', {
                name: koMessage('views.ai-about.more.marketKr'),
            })
        ).toHaveAttribute('href', 'https://siglens.io/market/kr');
    });

    it('keeps the locale on every link for a non-default locale', async () => {
        await renderPage('/en');
        for (const name of [
            '물어보기',
            '시그렌즈 AI에게 물어보기',
            '시그렌즈 AI 열기',
        ])
            expect(screen.getByRole('link', { name })).toHaveAttribute(
                'href',
                '/en'
            );
        const more = screen.getByRole('navigation', {
            name: '시그렌즈에서 더 보기',
        });
        expect(
            within(more).getByRole('link', {
                name: koMessage('views.ai-about.more.marketKr'),
            })
        ).toHaveAttribute('href', 'https://siglens.io/en/market/kr');
    });
});

describe('AiAboutPage benchmark summary', () => {
    it('renders no benchmark section or link while the gate is shut', async () => {
        await renderPage('', null);
        expect(
            screen.queryByRole('heading', {
                name: ko.widgets['benchmark-summary'].title,
            })
        ).not.toBeInTheDocument();
    });

    it('renders the centered result summary with an absolute link once published', async () => {
        await renderPage('', BENCHMARK_FIXTURE);
        expect(
            screen.getByRole('heading', {
                name: ko.widgets['benchmark-summary'].title,
            })
        ).toBeInTheDocument();
        expect(
            screen
                .getByRole('link', {
                    name: ko.widgets['benchmark-summary'].more,
                })
                .getAttribute('href')
        ).toBe(`${AI_SITE_URL}/benchmark`);
    });
});
