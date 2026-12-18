import { screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import {
    PREOPEN_ARTICLE_TITLE,
    dataOnlyPreopenRecord,
    preopenArticleRecord,
} from '@/__tests__/fixtures/marketArticleFixtures';
import { FIXTURE_ACTIVE_ISSUES } from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import {
    FIXTURE_FUTURES,
    FIXTURE_PREOPEN_NARRATIVE,
    buildUsPreopenSnapshot,
} from '@/entities/market-article/__tests__/fixtures/usPreopenSnapshot';
import { AI_SITE_URL } from '@/shared/config/aiHost';
import type { Locale } from '@/shared/i18n/locales';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { resolveAsyncServerTree } from '@/shared/test-utils/resolveAsyncServerTree';
import ko from '../../../../messages/ko.json';
import { MarketPreopenArticlePage } from '../MarketPreopenArticlePage';

/** 화면의 "시그렌즈 AI에게 물어보기" 질문 칩(ai.siglens.io 링크) 주소들. */
function askHrefs(): string[] {
    return [...document.querySelectorAll('a')]
        .map(anchor => anchor.getAttribute('href') ?? '')
        .filter(href => href.startsWith(AI_SITE_URL));
}

const questionOf = (href: string): string | null =>
    new URL(href).searchParams.get('q');

/** 카드 자체(열림 판정·버튼)는 `MarketWrapMailCard.test.tsx`가 본다. 여기서는 자리와 로케일 조건만 본다. */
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
    article = preopenArticleRecord(),
    locale: Locale = 'ko',
    relatedGuides?: readonly { slug: string; title: string }[]
) {
    const tree = await MarketPreopenArticlePage({
        locale,
        article,
        relatedGuides,
    });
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

describe('MarketPreopenArticlePage - 본문', () => {
    it('제목은 h1 하나이고 서술(요약과 단락)이 본문에 있다', async () => {
        await renderPage();

        expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
        expect(
            screen.getByRole('heading', {
                level: 1,
                name: PREOPEN_ARTICLE_TITLE,
            })
        ).toBeInTheDocument();
        expect(
            screen.getByText(FIXTURE_PREOPEN_NARRATIVE.summary)
        ).toBeInTheDocument();
        for (const paragraph of FIXTURE_PREOPEN_NARRATIVE.paragraphs) {
            expect(screen.getByText(paragraph.body)).toBeInTheDocument();
        }
    });

    it('본문 영역은 lang="ko"이고 다른 로케일 주소에서도 같은 한국어 본문을 보인다', async () => {
        const { container } = await renderPage(preopenArticleRecord(), 'en');

        expect(container.querySelector('article')).toHaveAttribute(
            'lang',
            'ko'
        );
        expect(
            screen.getByText(FIXTURE_PREOPEN_NARRATIVE.summary)
        ).toBeInTheDocument();
        expect(
            screen.getByRole('heading', { name: t.futuresHeading })
        ).toBeInTheDocument();
    });

    it('발행 시각을 <time>으로 보인다', async () => {
        const { container } = await renderPage();

        expect(container.querySelector('header time')).toHaveAttribute(
            'dateTime',
            '2026-12-10T13:21:07.123Z'
        );
    });

    it('지수 선물 표는 네 줄이고 가격은 달러 기호 없이 포인트로, 등락률은 부호와 함께 보인다', async () => {
        await renderPage();

        const table = screen.getByRole('table', { name: t.futuresCaption });
        expect(
            within(table)
                .getAllByRole('columnheader')
                .map(h => h.textContent)
        ).toEqual([t.colName, t.colPrice, t.colChange]);
        const rows = within(table).getAllByRole('row').slice(1);
        expect(rows).toHaveLength(FIXTURE_FUTURES.length);
        // 6080.2500000001 → 6,080.25, 0.3012345 → +0.30%
        expect(rows[0]).toHaveTextContent('S&P 500 선물');
        expect(rows[0]).toHaveTextContent('6,080.25');
        expect(rows[0]).not.toHaveTextContent('$');
        expect(rows[0]).toHaveTextContent('+0.30%');
        expect(rows[2]).toHaveTextContent('-0.03%');
    });

    it('선물이 비어 있으면 선물 구역이 없다', async () => {
        await renderPage(
            preopenArticleRecord({}, buildUsPreopenSnapshot({ futures: [] }))
        );

        expect(
            screen.queryByRole('heading', { name: t.futuresHeading })
        ).not.toBeInTheDocument();
    });
});

describe('MarketPreopenArticlePage - 프리마켓 특징 종목', () => {
    const MOVERS = [
        {
            symbol: 'NVDA',
            nameKo: '엔비디아',
            price: 140.12,
            changePct: -3.4,
            asOf: '2026-12-10T13:15:00.000Z',
        },
        {
            symbol: 'TSLA',
            nameKo: '테슬라',
            price: 300.5,
            changePct: 2.1,
            asOf: '2026-12-10T13:15:00.000Z',
        },
    ];

    it('선물 뒤에 종목 표가 있고 가격은 달러, 등락률은 부호와 함께 보이며 종목 페이지로 이어진다', async () => {
        await renderPage(
            preopenArticleRecord(
                {},
                buildUsPreopenSnapshot({ premarketMovers: MOVERS })
            )
        );

        const heading = screen.getByRole('heading', {
            name: t.premarketHeading,
        });
        expect(
            isBefore(
                screen.getByRole('heading', { name: t.futuresHeading }),
                heading
            )
        ).toBe(true);
        const table = screen.getByRole('table', { name: t.premarketCaption });
        const rows = within(table).getAllByRole('row').slice(1);
        expect(rows).toHaveLength(2);
        expect(rows[0]).toHaveTextContent('엔비디아');
        expect(rows[0]).toHaveTextContent('$140.12');
        expect(rows[0]).toHaveTextContent('-3.40%');
        expect(rows[1]).toHaveTextContent('+2.10%');
        expect(
            within(table)
                .getAllByRole('link')
                .map(link => link.getAttribute('href'))
        ).toEqual(['/NVDA', '/TSLA']);
    });

    it('특징 종목이 없는 글(필드 없음)은 구역이 없다', async () => {
        await renderPage();

        expect(
            screen.queryByRole('heading', { name: t.premarketHeading })
        ).not.toBeInTheDocument();
    });
});

describe('MarketPreopenArticlePage - 관련 용어 해설', () => {
    it('넘겨받은 해설을 가이드 macro 링크로 그리고, 일정 뒤 아침 메일 카드 앞에 놓인다', async () => {
        await renderPage(preopenArticleRecord(), 'ko', [
            { slug: 'nonfarm-payrolls', title: '비농업 고용지표' },
        ]);

        const heading = screen.getByRole('heading', {
            name: t.relatedGuidesHeading,
        });
        const link = within(
            heading.closest('section') as HTMLElement
        ).getByRole('link');
        expect(link).toHaveAttribute('href', '/guide/macro/nonfarm-payrolls');
        expect(
            isBefore(
                screen.getByRole('heading', { name: t.todayHeading }),
                heading
            )
        ).toBe(true);
        expect(
            isBefore(heading, screen.getByTestId('market-wrap-mail-card'))
        ).toBe(true);
    });

    it('해설이 없으면 구역이 없다', async () => {
        await renderPage();

        expect(
            screen.queryByRole('heading', { name: t.relatedGuidesHeading })
        ).not.toBeInTheDocument();
    });
});

describe('MarketPreopenArticlePage - 오늘 일정', () => {
    it('경제지표 표와 실적, 배당락이 오늘 일정 구역에 있다', async () => {
        await renderPage();

        expect(
            screen.getByRole('heading', { name: t.todayHeading })
        ).toBeInTheDocument();
        expect(
            screen.getByText(t.todayIntro.replace('{date}', '2026년 12월 10일'))
        ).toBeInTheDocument();
        expect(
            screen.getByRole('table', { name: t.upcomingCaption })
        ).toHaveTextContent('신규 실업수당 청구 건수');
        const earnings = screen.getByRole('table', {
            name: t.preopenEarningsCaption,
        });
        expect(earnings).toHaveTextContent('오라클');
        expect(earnings).toHaveTextContent(t.timingBmo);
    });

    it('마감 글의 "다음 거래일" 문구가 아니라 오늘 일정 문구를 쓴다', async () => {
        await renderPage();

        expect(
            screen.queryByRole('heading', { name: t.nextHeading })
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole('table', { name: t.earningsCaption })
        ).not.toBeInTheDocument();
    });

    it('일정이 하나도 없으면 한 문장으로 알린다', async () => {
        await renderPage(
            preopenArticleRecord(
                {},
                buildUsPreopenSnapshot({
                    today: {
                        date: '2026-12-10',
                        economic: [],
                        earnings: [],
                        exDividends: [],
                    },
                })
            )
        );

        expect(
            screen.getByText(t.noSchedule.replace('{date}', '2026년 12월 10일'))
        ).toBeInTheDocument();
    });
});

describe('MarketPreopenArticlePage - 시장 기대', () => {
    it('시장 기대가 있으면 표로 그리고 /market/expectations로 잇는다', async () => {
        await renderPage();

        expect(
            screen.getByRole('table', { name: t.expectationsCaption })
        ).toBeInTheDocument();
        expect(
            screen.getByRole('link', { name: new RegExp(t.linkExpectations) })
        ).toHaveAttribute('href', '/market/expectations');
    });

    it('없으면(null) 구역도 링크도 없다', async () => {
        await renderPage(
            preopenArticleRecord(
                {},
                buildUsPreopenSnapshot({ expectations: null })
            )
        );

        expect(
            screen.queryByRole('heading', { name: t.expectationsHeading })
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole('link', {
                name: new RegExp(t.linkExpectations),
            })
        ).not.toBeInTheDocument();
    });
});

describe('MarketPreopenArticlePage - 못 받은 자료', () => {
    it('자료가 빠졌어도 내부 상태 문장을 화면에 싣지 않는다', async () => {
        await renderPage(
            preopenArticleRecord(
                {},
                buildUsPreopenSnapshot({ missing: ['futuresDow', 'premarket'] })
            )
        );

        expect(
            screen.queryByText(/받지 못한 자료|표에서 뺐어요/)
        ).not.toBeInTheDocument();
    });
});

describe('MarketPreopenArticlePage - 링크', () => {
    it('전 거래일 마감 글, /market, /economy, /news로 잇는다(내부 링크 수와 같은 목록)', async () => {
        await renderPage();

        const nav = within(
            screen.getByRole('navigation', { name: t.linksLabel })
        ).getAllByRole('link');
        expect(nav.map(link => link.getAttribute('href'))).toEqual([
            '/market/daily/us/2026-12-09',
            '/market',
            '/economy',
            '/news',
        ]);
        expect(nav[0]).toHaveTextContent(t.linkPreviousClose);
    });

    it('전 거래일 마감 글이 없으면 그 링크도 없다', async () => {
        await renderPage(
            preopenArticleRecord(
                {},
                buildUsPreopenSnapshot({ previousClose: null })
            )
        );

        expect(
            within(screen.getByRole('navigation', { name: t.linksLabel }))
                .getAllByRole('link')
                .map(link => link.getAttribute('href'))
        ).toEqual(['/market', '/economy', '/news']);
    });

    it('허브로 가는 빵부스러기가 있다', async () => {
        const { container } = await renderPage();

        expect(
            Array.from(container.querySelectorAll('a')).map(a =>
                a.getAttribute('href')
            )
        ).toContain('/market/daily/us');
    });

    it('"시그렌즈 AI에게 물어보기"는 그날 날짜가 든 개장 질문과 다음 FOMC 질문이 채워진다', async () => {
        await renderPage();

        expect(askHrefs().map(questionOf)).toEqual([
            t.preopenAskQuestion.replace('{date}', '2026년 12월 10일'),
            t.askFomc,
        ]);
        expect(document.querySelector('button')).toBeNull();
    });

    it('프리마켓 특징 종목이 있으면 가장 큰 움직임의 종목을 묻는 질문이 더해진다', async () => {
        await renderPage(
            preopenArticleRecord(
                {},
                buildUsPreopenSnapshot({
                    premarketMovers: [
                        {
                            symbol: 'NVDA',
                            nameKo: '엔비디아',
                            price: 140.12,
                            changePct: -3.4,
                            asOf: '2026-12-10T13:15:00.000Z',
                        },
                    ],
                })
            )
        );

        expect(askHrefs().map(questionOf)).toContain(
            t.askPremarketMover.replace('{name}', '엔비디아')
        );
    });

    it('영어 주소에서는 질문 칩이 영어 홈(/en)으로 간다', async () => {
        await renderPage(preopenArticleRecord(), 'en');

        expect(askHrefs().length).toBeGreaterThan(0);
        for (const href of askHrefs()) expect(href).toContain('/en?q=');
    });
});

describe('MarketPreopenArticlePage - 광고', () => {
    function adBox(): HTMLElement | null {
        return screen.queryByRole('complementary', { name: '광고' });
    }

    it('한 칸이고 서술 뒤, 오늘 일정 앞에 있다', async () => {
        await renderPage();

        expect(
            screen.getAllByRole('complementary', { name: '광고' })
        ).toHaveLength(1);
        const box = adBox() as HTMLElement;
        expect(
            isBefore(screen.getByText(FIXTURE_PREOPEN_NARRATIVE.summary), box)
        ).toBe(true);
        expect(
            isBefore(box, screen.getByRole('heading', { name: t.todayHeading }))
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

    it('광고 상자는 화면 로케일 lang을 달아 lang="ko" 본문 안에서도 언어가 맞다', async () => {
        await renderPage(preopenArticleRecord(), 'en');

        const box = screen.getByRole('complementary');
        expect(box.closest('[lang]')).toHaveAttribute('lang', 'en');
        expect(box.closest('article')).toHaveAttribute('lang', 'ko');
    });

    it('표만 있는 글(data_only)에는 광고를 두지 않는다', async () => {
        await renderPage(dataOnlyPreopenRecord());

        expect(adBox()).toBeNull();
    });
});

describe('MarketPreopenArticlePage - 표만 있는 글(data_only)', () => {
    it('서술 없이 표만 그리고 한 문장으로 알린다(발행 시각도 없다)', async () => {
        const { container } = await renderPage(dataOnlyPreopenRecord());

        expect(
            screen.getByText(
                t.preopenDataOnlyNotice.replace('{date}', '2026년 12월 10일')
            )
        ).toBeInTheDocument();
        expect(
            screen.queryByText(FIXTURE_PREOPEN_NARRATIVE.summary)
        ).not.toBeInTheDocument();
        expect(
            screen.getByRole('table', { name: t.futuresCaption })
        ).toBeInTheDocument();
        expect(container.querySelector('header time')).toBeNull();
    });

    it('서술이 저장돼 있어도 data_only면 보이지 않는다', async () => {
        await renderPage(
            preopenArticleRecord({ status: 'data_only', indexable: false })
        );

        expect(
            screen.queryByText(FIXTURE_PREOPEN_NARRATIVE.summary)
        ).not.toBeInTheDocument();
    });
});

describe('MarketPreopenArticlePage - 아침 메일 카드와 참고한 기사', () => {
    it('오늘 일정 뒤, 참고한 기사 앞에 있다', async () => {
        await renderPage();

        const card = screen.getByTestId('market-wrap-mail-card');
        expect(
            isBefore(
                screen.getByRole('heading', { name: t.todayHeading }),
                card
            )
        ).toBe(true);
        expect(
            isBefore(
                card,
                screen.getByRole('heading', { name: t.sourcesHeading })
            )
        ).toBe(true);
    });

    it.each(['en', 'ja', 'zh'] as const)(
        '%s 화면에는 두지 않는다(메일 항목이 한국어다)',
        async locale => {
            await renderPage(preopenArticleRecord(), locale);

            expect(
                screen.queryByTestId('market-wrap-mail-card')
            ).not.toBeInTheDocument();
        }
    );

    it('서술이 인용한 기사만 참고한 기사에 싣는다', async () => {
        await renderPage();

        const heading = screen.getByRole('heading', { name: t.sourcesHeading });
        expect(
            within(heading.parentElement as HTMLElement).getAllByRole('link')
        ).toHaveLength(1);
        expect(
            screen.getByText(/미국 선물, 고용 지표 앞두고 소폭 상승/)
        ).toBeInTheDocument();
    });
});

describe('MarketPreopenArticlePage - 주요 이슈', () => {
    const issuesHeading = t.issuesHeading;

    function renderWithIssues() {
        return renderPage(
            preopenArticleRecord(
                {},
                buildUsPreopenSnapshot({ activeIssues: FIXTURE_ACTIVE_ISSUES })
            )
        );
    }

    it('박제된 이슈를 제목과 한 줄 요약으로 이슈 페이지에 잇는다', async () => {
        await renderWithIssues();

        const section = screen
            .getByRole('heading', { name: issuesHeading })
            .closest('section');
        if (section === null) throw new Error('issues section');
        const links = within(section).getAllByRole('link');
        // 이슈 줄들 뒤에 인덱스로 가는 "주요 이슈 전체 보기" 링크가 하나 붙는다.
        expect(links.map(link => link.getAttribute('href'))).toEqual([
            ...FIXTURE_ACTIVE_ISSUES.map(
                issue => `/market/issues/${issue.slug}`
            ),
            '/market/issues',
        ]);
        expect(links[0]).toHaveTextContent(FIXTURE_ACTIVE_ISSUES[0].title);
        expect(links[0]).toHaveTextContent(FIXTURE_ACTIVE_ISSUES[0].summary);
    });

    it('시장 기대 구역 뒤, 오늘 일정 앞에 있다', async () => {
        await renderWithIssues();

        const expectations = screen.getByRole('heading', {
            name: t.expectationsHeading,
        });
        const issues = screen.getByRole('heading', { name: issuesHeading });
        const today = screen.getByRole('heading', { name: t.todayHeading });
        expect(
            expectations.compareDocumentPosition(issues) &
                Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();
        expect(
            issues.compareDocumentPosition(today) &
                Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();
    });

    it('이슈가 없는 스냅샷이면 구역도 링크도 없다', async () => {
        await renderPage();

        expect(
            screen.queryByRole('heading', { name: issuesHeading })
        ).not.toBeInTheDocument();
        expect(document.querySelector('a[href^="/market/issues/"]')).toBeNull();
    });
});

describe('MarketPreopenArticlePage - 옵션 만기', () => {
    it('오늘이 월물 만기일이면 일정 구역에 만기 안내를 그리고, 아니면 그리지 않는다', async () => {
        const base = buildUsPreopenSnapshot();
        await renderPage(
            preopenArticleRecord(
                {},
                buildUsPreopenSnapshot({
                    today: { ...base.today, optionExpiry: 'monthly' },
                })
            )
        );

        expect(screen.getByText(t.optionExpiryUsMonthly)).toBeInTheDocument();
    });

    it('만기일이 아니면 안내가 없다', async () => {
        await renderPage();

        expect(
            screen.queryByText(t.optionExpiryUsMonthly)
        ).not.toBeInTheDocument();
        expect(
            screen.queryByText(t.optionExpiryUsQuarterly)
        ).not.toBeInTheDocument();
    });
});
