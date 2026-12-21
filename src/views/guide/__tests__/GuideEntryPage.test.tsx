vi.mock('../demos/registry', () => ({
    getGuideDemo: vi.fn((category: string, slug: string) =>
        category === 'indicators' && slug === 'rsi'
            ? { bars: [], overlays: [] }
            : null
    ),
}));
vi.mock('@/features/ticker-search/ui/SymbolSearchPanel', () => ({
    SymbolSearchPanel: () => <div data-testid="symbol-search-panel" />,
}));
vi.mock('@/features/ad-slot/ui/AdSlot', () => ({
    AdSlot: ({ placement }: { placement: string }) => (
        <div data-testid="ad-slot" data-placement={placement} />
    ),
}));
vi.mock('../ui/GuideDemoChart', () => ({
    GuideDemoChart: ({
        title,
        caption,
    }: {
        title: string;
        caption: string | null;
    }) => (
        <figure data-testid="demo-chart" aria-label={title}>
            {caption}
        </figure>
    ),
}));

import { screen, within } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { guideEntry } from '@/__tests__/fixtures/guideFixtures';
import type { GuideEntry } from '@/entities/guide/types';
import { aiAskUrl } from '@/shared/config/aiHost';
import type { Locale } from '@/shared/i18n/locales';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { resolveAsyncServerTree } from '@/shared/test-utils/resolveAsyncServerTree';
import en from '../../../../messages/en.json';
import ko from '../../../../messages/ko.json';
import { GuideEntryPage } from '../GuideEntryPage';
import type { LiveSymbolGroup } from '../lib/liveSymbols';

const g = ko.views.guide;

const RSI = guideEntry({
    slug: 'rsi',
    title: 'RSI',
    aliases: ['상대강도지수', 'RSI 14'],
    summary: '과열과 과매도를 가늠하는 지표예요.',
    demoCaption: '설명용으로 만든 가상의 봉이에요.',
    bodyMd: [
        '## 어떻게 계산하나',
        '',
        '평균 상승폭과 하락폭의 비율이에요. 자세한 내용은 [MACD](/guide/indicators/macd)를 보세요.',
        '',
        '| 구간 | 해석 |',
        '| --- | --- |',
        '| 70 위 | 과열 |',
        '',
        '## 무엇을 말해 주나',
        '',
        '- 70 위는 과열이에요.',
    ].join('\n'),
    faq: [
        {
            q: 'RSI가 70을 넘으면 팔아야 하나요?',
            a: '자동으로 하락 신호는 아니에요.',
        },
        { q: '기간은 얼마가 좋나요?', a: '14가 표준이에요.' },
    ],
    related: ['macd', 'ghost'],
});
const ADX = guideEntry({ slug: 'adx', order: 0 });
const MACD = guideEntry({ slug: 'macd', order: 2, title: 'MACD' });
const DOJI = guideEntry({
    slug: 'doji',
    category: 'candlesticks',
    title: '도지',
});
const CATALOG = [DOJI, ADX, RSI, MACD];

async function renderEntry(
    entry: GuideEntry = RSI,
    locale: Locale = 'ko',
    catalog: readonly GuideEntry[] = CATALOG,
    liveSymbols: readonly LiveSymbolGroup[] | null = null,
    signalRecords: readonly ReactNode[] = []
) {
    const tree = await GuideEntryPage({
        locale,
        entry,
        catalog,
        liveSymbols,
        signalRecords,
    });
    return renderWithIntl(
        (await resolveAsyncServerTree(tree)) as ReactElement,
        { locale }
    );
}

const HOWTO = guideEntry({
    slug: 'rsi-how-to-read',
    category: 'howto',
    title: 'RSI 보는 법',
    about: ['rsi'],
    signals: ['rsi_oversold'],
    demoFrom: 'rsi',
    bodyMd: [
        '## 이렇게 봐요',
        '',
        '첫째.',
        '',
        '## 시그렌즈에서 확인하는 법',
        '',
        '차트 탭.',
        '',
        '## 자주 틀리는 경우',
        '',
        '추세장.',
    ].join('\n'),
});
const LIVE: readonly LiveSymbolGroup[] = [
    {
        market: 'us',
        rows: [
            {
                symbol: 'NVDA',
                name: '엔비디아',
                changePercent: 1,
                basis: 'scanner',
                firstSeenSession: null,
                detectedOn: '2026-10-25T00:00:00.000Z',
                match: null,
            },
        ],
    },
];
const HOWTO_CATALOG = [HOWTO, RSI, MACD];

describe('GuideEntryPage', () => {
    it('h1은 하나이고 항목 제목이다', async () => {
        await renderEntry();

        expect(
            screen.getAllByRole('heading', { level: 1 }).map(h => h.textContent)
        ).toEqual(['RSI']);
    });

    it('브레드크럼은 홈 › 가이드 › 분류 › 항목이다', async () => {
        await renderEntry();

        const nav = screen.getByRole('navigation', {
            name: /breadcrumb|경로|브레드/i,
        });
        const items = within(nav)
            .getAllByRole('listitem')
            .map(li => li.textContent)
            .filter(text => text !== '/');
        expect(items).toEqual([
            '시그렌즈',
            g.hubTitle,
            g.categoryIndicators,
            'RSI',
        ]);
        expect(
            within(nav).getByRole('link', { name: g.hubTitle })
        ).toHaveAttribute('href', '/guide');
        expect(
            within(nav).getByRole('link', { name: g.categoryIndicators })
        ).toHaveAttribute('href', '/guide/indicators');
    });

    it('다른 이름·요약·업데이트 날짜를 보여 준다', async () => {
        await renderEntry();

        expect(screen.getByText('상대강도지수')).toBeInTheDocument();
        expect(screen.getByText('RSI 14')).toBeInTheDocument();
        expect(screen.getByText(RSI.summary)).toBeInTheDocument();
        const time = screen.getByText(/마지막 업데이트/);
        expect(time.tagName).toBe('TIME');
        expect(time).toHaveAttribute('datetime', RSI.updatedAt);
        expect(time).toHaveTextContent('2026년 10월 10일');
    });

    it('업데이트 날짜는 로케일 형식이고 KST 기준 같은 날이다', async () => {
        // 2026-10-09T15:00Z는 KST로 10월 10일이다 — UTC 날짜(9일)가 새면 실패한다.
        await renderEntry(RSI, 'en');

        const time = screen.getByText(/Last updated/i);
        expect(time).toHaveAttribute('datetime', RSI.updatedAt);
        expect(time).toHaveTextContent('October 10, 2026');
        expect(time).not.toHaveTextContent('2026년');
    });

    it('howto는 다른 이름(검색 전용 별칭)을 화면에 그리지 않는다', async () => {
        const howtoWithAliases = guideEntry({
            ...HOWTO,
            aliases: ['RSI 지표 보는법', 'RSI 활용법'],
        });
        await renderEntry(howtoWithAliases, 'ko', [
            howtoWithAliases,
            RSI,
            MACD,
        ]);

        expect(screen.queryByText(g.aliasesLabel)).toBeNull();
        expect(screen.queryByText('RSI 지표 보는법')).toBeNull();
    });

    it('스냅샷 행에는 맞은 차트 패턴의 가이드 제목을 적는다', async () => {
        const doubleBottom = guideEntry({
            slug: 'double-bottom',
            category: 'chart-patterns',
            title: '이중바닥',
        });
        await renderEntry(
            HOWTO,
            'ko',
            [HOWTO, RSI, doubleBottom],
            [
                {
                    market: 'us',
                    rows: [
                        {
                            symbol: 'TSLA',
                            name: null,
                            changePercent: null,
                            basis: 'snapshot',
                            firstSeenSession: null,
                            detectedOn: '2026-10-24T21:00:00.000Z',
                            match: {
                                kind: 'pattern',
                                guidePath:
                                    '/guide/chart-patterns/double-bottom',
                            },
                        },
                    ],
                },
            ]
        );

        const live = screen.getByRole('region', { name: g.liveHeading });
        expect(within(live).getByText('이중바닥')).toBeInTheDocument();
    });

    it('다른 이름이 없으면 그 줄을 그리지 않는다', async () => {
        await renderEntry(MACD);

        expect(screen.queryByText(g.aliasesLabel)).toBeNull();
    });

    it('데모가 있으면 차트를 제목·캡션과 함께 그린다', async () => {
        await renderEntry();

        const chart = screen.getByTestId('demo-chart');
        expect(chart).toHaveAttribute('aria-label', 'RSI');
        expect(chart).toHaveTextContent('설명용으로 만든 가상의 봉이에요.');
    });

    it('데모가 없으면 차트 자리를 비운다', async () => {
        await renderEntry(MACD);

        expect(screen.queryByTestId('demo-chart')).toBeNull();
    });

    it('본문이 나뉘지 않는 글에는 광고를 넣지 않는다', async () => {
        await renderEntry();
        expect(screen.queryByTestId('ad-slot')).toBeNull();
    });

    it('본문은 서버에서 진짜 h2와 표로 그린다', async () => {
        await renderEntry();

        expect(
            screen.getByRole('heading', { level: 2, name: '어떻게 계산하나' })
        ).toHaveAttribute('id', '어떻게-계산하나');
        const table = screen.getByRole('table');
        expect(
            within(table).getByRole('columnheader', { name: '구간' })
        ).toBeInTheDocument();
        expect(
            within(table).getByRole('cell', { name: '과열' })
        ).toBeInTheDocument();
    });

    it('본문 속 /guide 링크는 내부 링크다', async () => {
        await renderEntry();

        const hrefs = screen
            .getAllByRole('link', { name: 'MACD' })
            .map(a => a.getAttribute('href'));
        expect(hrefs).toContain('/guide/indicators/macd');
    });

    it('본문 h2로 만든 차례가 같은 id를 가리킨다', async () => {
        await renderEntry();

        const toc = screen.getByRole('navigation', { name: g.tocLabel });
        expect(
            within(toc).getByRole('link', { name: '어떻게 계산하나' })
        ).toHaveAttribute('href', '#어떻게-계산하나');
        expect(
            within(toc).getByRole('link', { name: '무엇을 말해 주나' })
        ).toHaveAttribute('href', '#무엇을-말해-주나');
    });

    describe('FAQ', () => {
        it('질문마다 접히는 details이고 답변은 HTML에 있다', async () => {
            const { container } = await renderEntry();

            const items = container.querySelectorAll('details');
            expect(items).toHaveLength(2);
            expect(items[0]).toHaveTextContent(
                'RSI가 70을 넘으면 팔아야 하나요?'
            );
            expect(items[0]).toHaveTextContent(
                '자동으로 하락 신호는 아니에요.'
            );
            expect(items[0]).not.toHaveAttribute('open');
        });

        it('FAQ가 없으면 섹션도 없다', async () => {
            await renderEntry(MACD);

            expect(
                screen.queryByRole('heading', { level: 2, name: g.faqHeading })
            ).toBeNull();
        });
    });

    describe('이어 보기', () => {
        it('related는 존재하는 항목만 카드로 보여 준다', async () => {
            await renderEntry();

            const section = screen
                .getByRole('heading', { level: 2, name: g.relatedHeading })
                .closest('section') as HTMLElement;
            const cards = within(section).getAllByRole('heading', { level: 3 });
            expect(cards.map(c => c.textContent)).toEqual(['MACD']);
            expect(
                within(section).getByRole('link', { name: /MACD/ })
            ).toHaveAttribute('href', '/guide/indicators/macd');
        });

        it('같은 분류의 이전·다음 항목으로 가는 링크를 둔다', async () => {
            await renderEntry();

            const pager = screen.getByRole('navigation', {
                name: g.paginationLabel,
            });
            expect(
                within(pager).getByRole('link', {
                    name: new RegExp(g.previousLabel),
                })
            ).toHaveAttribute('href', '/guide/indicators/adx');
            expect(
                within(pager).getByRole('link', {
                    name: new RegExp(g.nextLabel),
                })
            ).toHaveAttribute('href', '/guide/indicators/macd');
        });

        it('분류의 처음 항목에는 이전 링크가 없다', async () => {
            await renderEntry(ADX);

            const pager = screen.getByRole('navigation', {
                name: g.paginationLabel,
            });
            expect(
                within(pager).queryByRole('link', {
                    name: new RegExp(g.previousLabel),
                })
            ).toBeNull();
        });

        it('이웃도 related도 없는 항목은 둘 다 그리지 않는다', async () => {
            await renderEntry(DOJI);

            expect(
                screen.queryByRole('navigation', { name: g.paginationLabel })
            ).toBeNull();
            expect(
                screen.queryByRole('heading', {
                    level: 2,
                    name: g.relatedHeading,
                })
            ).toBeNull();
        });
    });

    describe('howto·라이브 종목·역참조', () => {
        it('howto는 demoFrom 항목의 데모를 빌려 쓰고, 라이브 모듈을 앵커 절 아래에 둔다', async () => {
            await renderEntry(HOWTO, 'ko', HOWTO_CATALOG, LIVE);

            expect(screen.getByTestId('demo-chart')).toBeInTheDocument();
            const headings = screen
                .getAllByRole('heading', { level: 2 })
                .map(h => h.textContent);
            const anchor = headings.indexOf('시그렌즈에서 확인하는 법');
            const live = headings.indexOf(g.liveHeading);
            const next = headings.indexOf('자주 틀리는 경우');
            expect(anchor).toBeGreaterThan(-1);
            expect(live).toBe(anchor + 1);
            expect(next).toBe(live + 1);
        });

        it('본문이 앞뒤로 나뉘면 앞부분 다음, 실시간 종목 예시 앞에 광고를 둔다', async () => {
            await renderEntry(HOWTO, 'ko', HOWTO_CATALOG, LIVE);

            const ad = screen.getByTestId('ad-slot');
            expect(ad).toHaveAttribute('data-placement', 'guide');
            const anchorHeading = screen.getByRole('heading', {
                name: '시그렌즈에서 확인하는 법',
            });
            const liveHeading = screen.getByRole('heading', {
                name: g.liveHeading,
            });
            expect(
                anchorHeading.compareDocumentPosition(ad) &
                    Node.DOCUMENT_POSITION_FOLLOWING
            ).toBeTruthy();
            expect(
                ad.compareDocumentPosition(liveHeading) &
                    Node.DOCUMENT_POSITION_FOLLOWING
            ).toBeTruthy();
        });

        it('분할된 본문에서도 차례의 모든 #id가 정확히 한 요소로 풀린다', async () => {
            const { container } = await renderEntry(
                HOWTO,
                'ko',
                HOWTO_CATALOG,
                LIVE
            );

            const hrefs = Array.from(
                container.querySelectorAll('aside nav a[href^="#"]')
            ).map(a => (a.getAttribute('href') ?? '').slice(1));
            expect(hrefs).toHaveLength(3);
            for (const id of hrefs) {
                expect(
                    container.ownerDocument.querySelectorAll(`[id="${id}"]`)
                ).toHaveLength(1);
            }
        });

        it('둘째 조각은 h2 위 여백을 되돌려 주는 래퍼 안에 있다', async () => {
            await renderEntry(HOWTO, 'ko', HOWTO_CATALOG, LIVE);

            const wrapper = screen
                .getByRole('heading', { level: 2, name: '자주 틀리는 경우' })
                .closest('div.mt-12');
            expect(wrapper).not.toBeNull();
        });

        it('빌린 데모에도 howto 자신의 캡션을 쓴다', async () => {
            const withCaption = guideEntry({
                ...HOWTO,
                demoCaption: 'howto가 직접 쓴 캡션이에요.',
            });
            await renderEntry(
                withCaption,
                'ko',
                [withCaption, RSI, MACD],
                null
            );

            expect(screen.getByTestId('demo-chart')).toHaveTextContent(
                'howto가 직접 쓴 캡션이에요.'
            );
            expect(screen.getByTestId('demo-chart')).not.toHaveTextContent(
                RSI.demoCaption ?? ''
            );
        });

        it('"답하는 질문" 섹션이 "관련 항목" 섹션보다 DOM에서 앞선다', async () => {
            const rsiWithRelated = guideEntry({ ...RSI, related: ['macd'] });
            await renderEntry(
                rsiWithRelated,
                'ko',
                [HOWTO, rsiWithRelated, MACD],
                null
            );

            const answered = screen.getByRole('heading', {
                level: 2,
                name: g.answeredByIndicator,
            });
            const related = screen.getByRole('heading', {
                level: 2,
                name: g.relatedHeading,
            });
            expect(
                answered.compareDocumentPosition(related) &
                    Node.DOCUMENT_POSITION_FOLLOWING
            ).toBeTruthy();
        });

        it('앵커 절이 없는 용어 항목은 라이브 모듈을 본문 뒤·FAQ 앞에 둔다', async () => {
            await renderEntry(RSI, 'ko', HOWTO_CATALOG, LIVE);

            const headings = screen
                .getAllByRole('heading', { level: 2 })
                .map(h => h.textContent);
            expect(headings.indexOf(g.liveHeading)).toBeGreaterThan(
                headings.indexOf('무엇을 말해 주나')
            );
            expect(headings.indexOf(g.liveHeading)).toBeLessThan(
                headings.indexOf(g.faqHeading)
            );
        });

        it('지표 항목에 "이 지표를 다루는 실전 가이드" 섹션이 howto 링크와 함께 나온다', async () => {
            await renderEntry(RSI, 'ko', HOWTO_CATALOG, null);

            const section = screen.getByRole('region', {
                name: g.answeredByIndicator,
            });
            expect(
                within(section).getByRole('link', { name: /RSI 보는 법/ })
            ).toHaveAttribute('href', '/guide/howto/rsi-how-to-read');
        });

        it('답하는 질문이 없는 항목에는 그 섹션이 없다', async () => {
            await renderEntry(MACD, 'ko', HOWTO_CATALOG, null);

            expect(
                screen.queryByRole('heading', { name: g.answeredByIndicator })
            ).toBeNull();
        });

        it('liveSymbols가 null이면 모듈 헤딩이 없다', async () => {
            await renderEntry(MACD, 'ko', HOWTO_CATALOG, null);

            expect(
                screen.queryByRole('heading', { name: g.liveHeading })
            ).toBeNull();
        });
    });

    describe('신호 기록 슬롯', () => {
        it('넘긴 표를 본문 안에 그린다', async () => {
            await renderEntry(RSI, 'ko', CATALOG, null, [
                <section key="a" data-testid="signal-record-a" />,
                <section key="b" data-testid="signal-record-b" />,
            ]);

            expect(screen.getByTestId('signal-record-a')).toBeInTheDocument();
            expect(screen.getByTestId('signal-record-b')).toBeInTheDocument();
        });

        it('라이브 종목 모듈 자리(확인하는 법 절)와 그 뒤 절 사이에 놓인다', async () => {
            await renderEntry(HOWTO, 'ko', HOWTO_CATALOG, null, [
                <section key="a" data-testid="signal-record-a" />,
            ]);

            const record = screen.getByTestId('signal-record-a');
            const anchor = screen.getByRole('heading', {
                name: '시그렌즈에서 확인하는 법',
            });
            const later = screen.getByRole('heading', {
                name: '자주 틀리는 경우',
            });
            expect(
                anchor.compareDocumentPosition(record) &
                    Node.DOCUMENT_POSITION_FOLLOWING
            ).toBeTruthy();
            expect(
                record.compareDocumentPosition(later) &
                    Node.DOCUMENT_POSITION_FOLLOWING
            ).toBeTruthy();
        });
    });

    it('종목 검색 안내는 홈으로 보내지 않고 그 자리에 검색 패널을 둔다', async () => {
        await renderEntry();

        const cta = screen.getByRole('region', { name: g.ctaHeading });
        expect(
            within(cta).getByTestId('symbol-search-panel')
        ).toBeInTheDocument();
        expect(within(cta).queryByRole('link')).toBeNull();
    });

    describe('시장 용어 해설(macro)', () => {
        const PCE = guideEntry({
            slug: 'pce',
            category: 'macro',
            title: 'PCE 물가지수',
        });

        it('브레드크럼에 차트 가이드 마디가 없다', async () => {
            await renderEntry(PCE, 'ko', [PCE]);

            const nav = screen.getByRole('navigation', {
                name: /breadcrumb|경로|브레드/i,
            });
            const items = within(nav)
                .getAllByRole('listitem')
                .map(li => li.textContent)
                .filter(text => text !== '/');
            expect(items).toEqual([
                '시그렌즈',
                g.categoryMacro,
                'PCE 물가지수',
            ]);
            expect(
                within(nav).queryByRole('link', { name: g.hubTitle })
            ).toBeNull();
        });

        const SECTIONS = (extra: string[] = []) =>
            [
                '## 첫째 절',
                '',
                '첫째 본문이에요.',
                '',
                ...extra,
                '## 둘째 절',
                '',
                '둘째 본문이에요.',
                '',
                '## 셋째 절',
                '',
                '셋째 본문이에요.',
            ].join('\n');

        function headingPrecedes(first: HTMLElement, second: HTMLElement) {
            return Boolean(
                first.compareDocumentPosition(second) &
                Node.DOCUMENT_POSITION_FOLLOWING
            );
        }

        it('앵커 절이 없는 해설은 둘째 본문 절과 셋째 본문 절 사이에 광고를 둔다', async () => {
            const entry = guideEntry({
                slug: 'pce',
                category: 'macro',
                title: 'PCE 물가지수',
                bodyMd: SECTIONS(),
            });

            await renderEntry(entry, 'ko', [entry]);

            const ad = screen.getByTestId('ad-slot');
            const second = screen.getByRole('heading', { name: '둘째 절' });
            const third = screen.getByRole('heading', { name: '셋째 절' });
            expect(headingPrecedes(second, ad)).toBe(true);
            expect(headingPrecedes(ad, third)).toBe(true);
        });

        it('앵커 절이 있는 해설은 앵커 절 바로 뒤에 광고를 둔다(둘째 절 뒤가 아니다)', async () => {
            const entry = guideEntry({
                slug: 'pce',
                category: 'macro',
                title: 'PCE 물가지수',
                bodyMd: [
                    '## 시그렌즈에서 확인하는 법',
                    '',
                    '앵커 본문이에요.',
                    '',
                    '## 둘째 절',
                    '',
                    '둘째 본문이에요.',
                    '',
                    '## 셋째 절',
                    '',
                    '셋째 본문이에요.',
                ].join('\n'),
            });

            await renderEntry(entry, 'ko', [entry]);

            const ad = screen.getByTestId('ad-slot');
            const second = screen.getByRole('heading', { name: '둘째 절' });
            expect(headingPrecedes(ad, second)).toBe(true);
        });

        it('앵커 절이 없는 차트 가이드는 본문 절이 셋이어도 광고를 넣지 않는다', async () => {
            const entry = guideEntry({
                slug: 'rsi',
                category: 'indicators',
                title: 'RSI',
                bodyMd: SECTIONS(),
            });

            await renderEntry(entry, 'ko', [entry]);

            expect(screen.queryByTestId('ad-slot')).toBeNull();
        });

        it('출구는 종목 검색 패널이 아니라 시장 기대와 경제 캘린더로 가는 글자 링크다', async () => {
            await renderEntry(PCE, 'ko', [PCE]);

            expect(screen.queryByTestId('symbol-search-panel')).toBeNull();
            const cta = screen.getByRole('region', {
                name: g.ctaHeadingMacro,
            });
            expect(
                within(cta).getByRole('link', {
                    name: new RegExp(g.ctaLinkExpectationsMacro),
                })
            ).toHaveAttribute('href', '/market/expectations');
            expect(
                within(cta).getByRole('link', {
                    name: new RegExp(g.ctaLinkEconomyMacro),
                })
            ).toHaveAttribute('href', '/economy');
        });
    });

    it('투자 고지 문구는 본문에 두 번 싣지 않는다(전 페이지 푸터가 싣는다)', async () => {
        await renderEntry();

        expect(
            screen.queryByText(ko.shared.lib.legal.investmentDisclaimer)
        ).toBeNull();
    });

    describe('AI 플로팅 버튼', () => {
        it('가이드 질문을 담아 ai.siglens.io로 보내고, 누른 질문이라 바로 보내게 한다', async () => {
            await renderEntry();

            const fab = document.querySelector('[data-ask-ai-fab]');
            expect(fab).toHaveAttribute(
                'href',
                aiAskUrl(
                    '/',
                    ko.widgets['ask-ai-fab'].guideQuestion.replace(
                        '{title}',
                        'RSI'
                    ),
                    { sendOnArrival: true }
                )
            );
        });

        it('비-ko 로케일은 접두 경로와 그 로케일 문구를 쓴다', async () => {
            await renderEntry(RSI, 'en');

            const fab = document.querySelector('[data-ask-ai-fab]');
            const href = new URL(fab?.getAttribute('href') ?? '');
            expect(href.pathname).toBe('/en');
            expect(href.searchParams.get('q')).toBe(
                en.widgets['ask-ai-fab'].guideQuestion.replace('{title}', 'RSI')
            );
        });
    });

    it('비-ko 로케일은 그 로케일 문구로 렌더하고 링크에 접두사를 붙인다', async () => {
        await renderEntry(RSI, 'en');

        expect(
            screen.getByRole('heading', { name: en.views.guide.ctaHeading })
        ).toBeInTheDocument();
        const categoryLinks = screen.getAllByRole('link', {
            name: en.views.guide.categoryIndicators,
        });
        expect(categoryLinks.length).toBeGreaterThan(0);
        for (const link of categoryLinks) {
            expect(link).toHaveAttribute('href', '/en/guide/indicators');
        }
    });
});
