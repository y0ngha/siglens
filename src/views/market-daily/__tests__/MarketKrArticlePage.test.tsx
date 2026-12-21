import { screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import {
    KR_ARTICLE_TITLE,
    dataOnlyKrCloseRecord,
    krCloseArticleRecord,
} from '@/__tests__/fixtures/marketArticleFixtures';
import {
    KR_FIXTURE_FLOWS,
    KR_FIXTURE_FUTURES,
    KR_FIXTURE_SECTORS,
    KR_FIXTURE_US_OVERNIGHT,
    KR_LONG_NARRATIVE,
    buildKrCloseSnapshot,
} from '@/entities/market-article/__tests__/fixtures/krSnapshots';
import { AI_SITE_URL } from '@/shared/config/aiHost';
import type { Locale } from '@/shared/i18n/locales';
import { defined } from '@/shared/test-utils/defined';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { resolveAsyncServerTree } from '@/shared/test-utils/resolveAsyncServerTree';
import ko from '../../../../messages/ko.json';
import { MarketKrArticlePage } from '../MarketKrArticlePage';

/** 화면의 "시그렌즈 AI에게 물어보기" 질문 칩(ai.siglens.io 링크) 주소들. */
function askHrefs(): string[] {
    return [...document.querySelectorAll('a')]
        .map(anchor => anchor.getAttribute('href') ?? '')
        .filter(href => href.startsWith(AI_SITE_URL));
}

const questionOf = (href: string): string | null =>
    new URL(href).searchParams.get('q');

/** 미국 시황 메일 카드는 한국 글에 두지 않는다. 있으면 이 표지가 DOM에 생겨 테스트가 잡는다. */
vi.mock('@/features/mail-alert/ui/MarketWrapMailCard', () => ({
    MarketWrapMailCard: () => <div data-testid="market-wrap-mail-card" />,
}));

const adState = vi.hoisted(() => ({
    activation: { tier: 'pending', active: false } as {
        tier: 'pending' | 'show' | 'hide';
        active: boolean;
    },
}));
vi.mock('@/shared/lib/adsense', () => ({
    ADSENSE_ENABLED: true,
    ADSENSE_PUBLISHER_ID: 'ca-pub-1234567890',
    ADSENSE_SCRIPT_SRC:
        'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1234567890',
    ADSENSE_SLOTS: {
        SYMBOL_BOTTOM: 'slot-bottom',
        FEAR_GREED: 'slot-fg',
        NEWS: 'slot-news',
        GUIDE: 'slot-guide',
    },
}));
vi.mock('@/features/ad-slot/hooks/useAdActivation', () => ({
    useAdActivation: () => adState.activation,
}));
vi.mock('@/features/ad-slot/hooks/useAdSensePush', () => ({
    useAdSensePush: vi.fn(),
}));
vi.mock('next/script', () => ({
    default: ({ id }: { id: string }) => <script data-testid={id} />,
}));

const t = ko.views['market-daily'];

async function renderPage(
    article = krCloseArticleRecord(),
    locale: Locale = 'ko',
    relatedGuides?: readonly { slug: string; title: string }[]
) {
    const tree = await MarketKrArticlePage({ locale, article, relatedGuides });
    return renderWithIntl(
        (await resolveAsyncServerTree(tree)) as ReactElement,
        { locale }
    );
}

beforeEach(() => {
    adState.activation = { tier: 'pending', active: false };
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
afterEach(() => {
    vi.unstubAllGlobals();
});

function isBefore(first: Node, second: Node): boolean {
    return Boolean(
        first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING
    );
}

describe('MarketKrArticlePage - 본문', () => {
    it('제목은 h1 하나이고 서술(요약과 단락)이 본문에 있다', async () => {
        await renderPage();

        expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
        expect(
            screen.getByRole('heading', { level: 1, name: KR_ARTICLE_TITLE })
        ).toBeInTheDocument();
        expect(screen.getByText(KR_LONG_NARRATIVE.summary)).toBeInTheDocument();
        for (const paragraph of KR_LONG_NARRATIVE.paragraphs) {
            expect(screen.getByText(paragraph.body)).toBeInTheDocument();
        }
    });

    it('본문 영역은 lang="ko"이고 다른 로케일 주소에서도 같은 한국어 본문을 보인다', async () => {
        const { container } = await renderPage(krCloseArticleRecord(), 'en');

        expect(container.querySelector('article')).toHaveAttribute(
            'lang',
            'ko'
        );
        expect(screen.getByText(KR_LONG_NARRATIVE.summary)).toBeInTheDocument();
    });

    it('발행 시각을 <time>으로 보인다', async () => {
        const { container } = await renderPage();

        expect(container.querySelector('header time')).toHaveAttribute(
            'datetime',
            '2026-12-11T06:56:07.123Z'
        );
    });

    it('브레드크럼은 허브에서 이 글로 이어진다', async () => {
        await renderPage();

        expect(screen.getByRole('link', { name: t.hubTitle })).toHaveAttribute(
            'href',
            '/market/daily/kr'
        );
    });

    it('받지 못한 자료가 있어도 내부 상태 문장을 화면에 싣지 않는다', async () => {
        await renderPage(
            krCloseArticleRecord({}, buildKrCloseSnapshot({ missing: ['fx'] }))
        );

        expect(
            screen.queryByText(/받지 못한 자료|표에서 뺐어요/)
        ).not.toBeInTheDocument();
    });
});

describe('MarketKrArticlePage - 표', () => {
    it('지수 카드에 코스피와 코스닥이 있다', async () => {
        await renderPage();

        const section = screen
            .getByRole('heading', { name: t.indicesHeading })
            .closest('section') as HTMLElement;
        expect(section).toHaveTextContent('코스피');
        expect(section).toHaveTextContent('코스닥');
        // 내부 코드(`KS11`)는 독자에게 뜻이 없어 카드에 보이지 않는다.
        expect(section).not.toHaveTextContent(/KS11|KQ11/);
    });

    it('환율 표는 원화 가격과 부호 있는 등락률을 보인다', async () => {
        await renderPage();

        const table = screen.getByRole('table', { name: t.fxCaption });
        const row = within(table).getAllByRole('row')[1];
        expect(row).toHaveTextContent('원/달러');
        expect(row).not.toHaveTextContent('USDKRW');
        expect(row).toHaveTextContent('₩1,452.3');
        expect(row).toHaveTextContent('+0.31%');
    });

    it('섹터 표는 원화 종가와 등락률을 보이고 종목 페이지로 잇지 않는다', async () => {
        await renderPage();

        const table = screen.getByRole('table', { name: t.sectorsCaption });
        expect(table).toHaveTextContent('반도체');
        // 코스피 업종 ETF 코드(`.KS`)는 독자에게 뜻이 없고 가격은 원 단위로 소수가 없다.
        expect(table).not.toHaveTextContent('.KS');
        expect(table).not.toHaveTextContent('₩41,250.00');
        expect(table).toHaveTextContent('₩41,250');
        expect(table).toHaveTextContent('+2.15%');
        expect(within(table).queryAllByRole('link')).toEqual([]);
    });

    it('간밤 미국 장은 지수 카드와 그 글로 가는 링크를 보인다', async () => {
        await renderPage();

        const section = screen
            .getByRole('heading', { name: t.usOvernightHeading })
            .closest('section') as HTMLElement;
        expect(section).toHaveTextContent('나스닥');
        expect(
            within(section).getByRole('link', {
                name: new RegExp(t.usOvernightLink),
            })
        ).toHaveAttribute('href', '/market/daily/us/2026-12-10');
    });

    it('간밤 미국 장이 없으면 그 구역이 없다', async () => {
        await renderPage(
            krCloseArticleRecord(
                {},
                buildKrCloseSnapshot({ usOvernight: null })
            )
        );

        expect(
            screen.queryByRole('heading', { name: t.usOvernightHeading })
        ).not.toBeInTheDocument();
    });

    it('미국 글 없이 시세로 만든 간밤 미국 장은 지수 카드만 보이고 링크는 없다', async () => {
        await renderPage(
            krCloseArticleRecord(
                {},
                buildKrCloseSnapshot({
                    usOvernight: { ...KR_FIXTURE_US_OVERNIGHT, path: null },
                })
            )
        );

        const section = screen
            .getByRole('heading', { name: t.usOvernightHeading })
            .closest('section') as HTMLElement;
        expect(section).toHaveTextContent('나스닥');
        expect(
            within(section).queryByRole('link', {
                name: new RegExp(t.usOvernightLink),
            })
        ).not.toBeInTheDocument();
    });

    it('환율이 없으면 환율 구역이 없다', async () => {
        await renderPage(
            krCloseArticleRecord({}, buildKrCloseSnapshot({ fx: [] }))
        );

        expect(
            screen.queryByRole('heading', { name: t.fxHeading })
        ).not.toBeInTheDocument();
    });

    it('발표된 지표 표가 있다', async () => {
        await renderPage();

        expect(
            screen.getByRole('table', { name: t.releasedCaption })
        ).toHaveTextContent('실업률');
    });

    it('발표된 지표가 없으면 그 구역이 없다', async () => {
        await renderPage(
            krCloseArticleRecord(
                {},
                buildKrCloseSnapshot({ releasedToday: [] })
            )
        );

        expect(
            screen.queryByRole('heading', { name: t.releasedHeading })
        ).not.toBeInTheDocument();
    });

    it('국채·미국 실적 구역은 한국 글에 없다', async () => {
        await renderPage();

        expect(
            screen.queryByRole('heading', { name: t.treasuryHeading })
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole('heading', { name: t.earningsHeading })
        ).not.toBeInTheDocument();
    });

    it('순매수와 선물이 스냅샷에 없으면 두 구역이 없다', async () => {
        await renderPage();

        expect(
            screen.queryByRole('heading', { name: t.investorFlowsHeading })
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole('heading', { name: t.krFuturesHeading })
        ).not.toBeInTheDocument();
    });

    it('지수가 비어 있으면 지수 구역이 없다', async () => {
        await renderPage(
            krCloseArticleRecord({}, buildKrCloseSnapshot({ indices: [] }))
        );

        expect(
            screen.queryByRole('heading', { name: t.indicesHeading })
        ).not.toBeInTheDocument();
    });

    it('섹터가 비어 있으면 섹터 구역이 없다', async () => {
        await renderPage(
            krCloseArticleRecord({}, buildKrCloseSnapshot({ sectors: [] }))
        );

        expect(
            screen.queryByRole('heading', { name: t.sectorsHeading })
        ).not.toBeInTheDocument();
    });

    it('순매수와 선물이 빈 배열이어도 두 구역이 없다', async () => {
        await renderPage(
            krCloseArticleRecord(
                {},
                buildKrCloseSnapshot({ investorFlows: [], futures: [] })
            )
        );

        expect(
            screen.queryByRole('heading', { name: t.investorFlowsHeading })
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole('heading', { name: t.krFuturesHeading })
        ).not.toBeInTheDocument();
    });

    it('체결 시각을 모르는 선물은 카드만 보이고 시각·출처 안내는 없다', async () => {
        await renderPage(
            krCloseArticleRecord(
                {},
                buildKrCloseSnapshot({
                    futures: [{ ...KR_FIXTURE_FUTURES[0], asOf: null }],
                })
            )
        );

        const section = defined(
            screen
                .getByRole('heading', { name: t.krFuturesHeading })
                .closest('section')
        );
        expect(section).toHaveTextContent('코스피 200 선물');
        expect(section).not.toHaveTextContent(t.sourceNaverFinance);
    });

    describe('투자자별 순매수와 코스피 200 선물', () => {
        const withExtras = () =>
            krCloseArticleRecord(
                {},
                buildKrCloseSnapshot({
                    investorFlows: KR_FIXTURE_FLOWS,
                    futures: KR_FIXTURE_FUTURES,
                })
            );

        it('시장별 외국인·기관·개인 순매수를 부호와 함께 표로 보인다', async () => {
            await renderPage(withExtras());

            const table = screen.getByRole('table', {
                name: t.investorFlowsCaption,
            });
            const kospi = within(table).getByRole('row', { name: /코스피/ });
            expect(
                within(kospi)
                    .getAllByRole('cell')
                    .map(cell => cell.textContent)
            ).toEqual(['-1조 7,931억 원', '-4,418억 원', '+1조 6,843억 원']);
            const kosdaq = within(table).getByRole('row', { name: /코스닥/ });
            expect(
                within(kosdaq)
                    .getAllByRole('cell')
                    .map(cell => cell.textContent)
            ).toEqual(['+512억 원', '-230억 원', '-310억 원']);
        });

        it('열 제목은 외국인, 기관, 개인이다', async () => {
            await renderPage(withExtras());

            const table = screen.getByRole('table', {
                name: t.investorFlowsCaption,
            });
            expect(
                within(table)
                    .getAllByRole('columnheader')
                    .map(cell => cell.textContent)
            ).toEqual([
                t.colMarket,
                t.colForeign,
                t.colInstitution,
                t.colIndividual,
            ]);
        });

        it('순매수 안내는 기준일과 단위(억원)를 알린다', async () => {
            await renderPage(withExtras());

            expect(
                screen.getByText(
                    `${t.investorFlowsIntroClose.replace(
                        '{date}',
                        '2026년 12월 11일'
                    )} ${t.sourceNaverFinance}`
                )
            ).toBeInTheDocument();
        });

        it('선물은 지수 카드로 보이고 마지막 체결 시각을 안내한다', async () => {
            await renderPage(withExtras());

            const section = screen
                .getByRole('heading', { name: t.krFuturesHeading })
                .closest('section');
            expect(section).toHaveTextContent('코스피 200 선물');
            expect(section).toHaveTextContent('773.80');
            expect(section).not.toHaveTextContent('KS200FUT');
            expect(section).toHaveTextContent(
                `${t.krFuturesIntro.replace('{time}', '2026년 12월 11일 15시 45분')} ${t.sourceNaverFinance}`
            );
        });

        it('구역은 지수, 순매수, 선물, 환율 순서다', async () => {
            await renderPage(withExtras());

            const headings = [
                t.indicesHeading,
                t.investorFlowsHeading,
                t.krFuturesHeading,
                t.fxHeading,
            ].map(name => screen.getByRole('heading', { name }));
            expect(
                headings.every(
                    (heading, index) =>
                        index === 0 || isBefore(headings[index - 1], heading)
                )
            ).toBe(true);
        });
    });

    it('구역은 지수, 환율, 섹터, 간밤 미국 장 순서다', async () => {
        await renderPage();

        const headings = [
            t.indicesHeading,
            t.fxHeading,
            t.sectorsHeading,
            t.usOvernightHeading,
        ].map(name => screen.getByRole('heading', { name }));
        expect(
            headings.every(
                (heading, index) =>
                    index === 0 || isBefore(headings[index - 1], heading)
            )
        ).toBe(true);
    });
});

describe('MarketKrArticlePage - 다음 거래일', () => {
    it('다음 거래일의 경제지표를 한국 장 문구와 함께 보인다', async () => {
        await renderPage();

        expect(
            screen.getByText(
                t.krScheduleIntro.replace('{date}', '2026년 12월 14일')
            )
        ).toBeInTheDocument();
        expect(
            screen.getByRole('table', { name: t.upcomingCaption })
        ).toHaveTextContent('무역수지');
    });

    it('일정이 없으면 한 문장으로 알린다', async () => {
        await renderPage(
            krCloseArticleRecord(
                {},
                buildKrCloseSnapshot({
                    nextSession: { date: '2026-12-14', economic: [] },
                })
            )
        );

        expect(
            screen.getByText(t.noSchedule.replace('{date}', '2026년 12월 14일'))
        ).toBeInTheDocument();
    });
});

describe('MarketKrArticlePage - 관련 용어 해설', () => {
    it('넘겨받은 해설을 가이드 macro 링크로 그린다', async () => {
        await renderPage(krCloseArticleRecord(), 'ko', [
            { slug: 'unemployment-rate', title: '실업률' },
        ]);

        const heading = screen.getByRole('heading', {
            name: t.relatedGuidesHeading,
        });
        expect(
            within(heading.closest('section') as HTMLElement).getByRole('link')
        ).toHaveAttribute('href', '/guide/macro/unemployment-rate');
    });

    it('해설이 없으면 구역이 없다', async () => {
        await renderPage();

        expect(
            screen.queryByRole('heading', { name: t.relatedGuidesHeading })
        ).not.toBeInTheDocument();
    });
});

describe('MarketKrArticlePage - 참고한 기사와 링크', () => {
    it('서술이 근거로 삼은 기사만 보인다', async () => {
        await renderPage();

        const heading = screen.getByRole('heading', { name: t.sourcesHeading });
        const section = heading.closest('section') as HTMLElement;
        expect(section).toHaveTextContent('연합뉴스');
        expect(section).toHaveTextContent('한국경제');
    });

    it('다른 화면 링크는 한국 시장과 한국 경제 캘린더, 한국 뉴스다(미국 화면이나 세 지역 허브가 아니다)', async () => {
        await renderPage();

        const nav = screen.getByRole('navigation', { name: t.linksLabel });
        expect(
            within(nav)
                .getAllByRole('link')
                .map(link => link.getAttribute('href'))
        ).toEqual(['/market/kr', '/economy/kr', '/news/kr']);
    });

    it('미국 시황 메일 카드는 두지 않는다(미국 시황 메일이다)', async () => {
        await renderPage();

        expect(
            screen.queryByTestId('market-wrap-mail-card')
        ).not.toBeInTheDocument();
    });
});

describe('MarketKrArticlePage - 시그렌즈 AI 질문', () => {
    it('그날 한국 장 질문과 가장 크게 움직인 섹터, 다음 거래일 지표 질문이 채워진다', async () => {
        await renderPage();

        expect(askHrefs().map(questionOf)).toEqual([
            '2026년 12월 11일 코스피가 왜 그렇게 움직였는지 알려줘',
            '2026년 12월 11일 반도체 섹터가 왜 올랐는지 알려줘',
            '무역수지 발표가 시장에 어떤 의미인지 알려줘',
        ]);
    });

    it('가장 크게 움직인 섹터가 내렸으면 빠진 이유를 묻는다', async () => {
        await renderPage(
            krCloseArticleRecord(
                {},
                buildKrCloseSnapshot({
                    sectors: [
                        { ...KR_FIXTURE_SECTORS[0], changePct: 0.6 },
                        { ...KR_FIXTURE_SECTORS[1], changePct: -3.2 },
                    ],
                })
            )
        );

        expect(askHrefs().map(questionOf)).toContain(
            '2026년 12월 11일 은행 섹터가 왜 빠졌는지 알려줘'
        );
    });

    it('다른 로케일에서는 그 로케일 AI 주소로 간다', async () => {
        await renderPage(krCloseArticleRecord(), 'en');

        expect(askHrefs().length).toBeGreaterThan(0);
        for (const href of askHrefs()) expect(href).toContain('/en?q=');
    });
});

describe('MarketKrArticlePage - 광고', () => {
    function adBox(): HTMLElement | null {
        return screen.queryByRole('complementary', { name: '광고' });
    }

    it('한 칸이고 서술 뒤, 다음 거래일 일정 앞에 있다', async () => {
        await renderPage();

        expect(
            screen.getAllByRole('complementary', { name: '광고' })
        ).toHaveLength(1);
        const box = adBox() as HTMLElement;
        expect(isBefore(screen.getByText(KR_LONG_NARRATIVE.summary), box)).toBe(
            true
        );
        expect(
            isBefore(box, screen.getByRole('heading', { name: t.nextHeading }))
        ).toBe(true);
    });

    it('활성화되면 news 자리의 슬롯 ID로 광고 단위가 들어간다', async () => {
        adState.activation = { tier: 'show', active: true };
        const { container } = await renderPage();

        expect(container.querySelector('ins')).toHaveAttribute(
            'data-ad-slot',
            'slot-news'
        );
    });

    it('Pro 회원에게는 광고 상자가 없다', async () => {
        adState.activation = { tier: 'hide', active: false };
        await renderPage();

        expect(adBox()).toBeNull();
    });

    it('표만 있는 글(data_only)에는 광고를 두지 않는다', async () => {
        await renderPage(dataOnlyKrCloseRecord());

        expect(adBox()).toBeNull();
    });
});

describe('MarketKrArticlePage - 표만 있는 글(data_only)', () => {
    it('서술 없이 표만 그리고 한 문장으로 알린다(발행 시각도 없다)', async () => {
        const { container } = await renderPage(dataOnlyKrCloseRecord());

        expect(
            screen.getByText(
                t.dataOnlyNotice.replace('{date}', '2026년 12월 11일')
            )
        ).toBeInTheDocument();
        expect(
            screen.queryByText(KR_LONG_NARRATIVE.summary)
        ).not.toBeInTheDocument();
        expect(
            screen.getByRole('table', { name: t.sectorsCaption })
        ).toBeInTheDocument();
        expect(container.querySelector('header time')).toBeNull();
    });

    it('참고한 기사가 없으면 기사 구역이 없다', async () => {
        await renderPage(dataOnlyKrCloseRecord());

        expect(
            screen.queryByRole('heading', { name: t.sourcesHeading })
        ).not.toBeInTheDocument();
    });

    it('서술이 저장돼 있어도 data_only면 보이지 않는다', async () => {
        await renderPage(
            krCloseArticleRecord({
                status: 'data_only',
                indexable: false,
            })
        );

        expect(
            screen.queryByText(KR_LONG_NARRATIVE.summary)
        ).not.toBeInTheDocument();
    });
});

describe('MarketKrArticlePage - 코스피200 옵션 만기', () => {
    it('다음 거래일이 동시 만기일이면 경제지표가 없어도 만기 안내를 그린다', async () => {
        const base = buildKrCloseSnapshot();
        await renderPage(
            krCloseArticleRecord(
                {},
                buildKrCloseSnapshot({
                    nextSession: {
                        ...base.nextSession,
                        economic: [],
                        optionExpiry: 'quarterly',
                    },
                })
            )
        );

        expect(screen.getByText(t.optionExpiryKrQuarterly)).toBeInTheDocument();
        expect(
            screen.queryByRole('heading', { name: t.nextEconomicHeading })
        ).not.toBeInTheDocument();
    });
});
