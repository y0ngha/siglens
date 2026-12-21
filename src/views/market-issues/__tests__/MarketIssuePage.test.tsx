import { cleanup, screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import {
    ISSUE_SUMMARY,
    ISSUE_TITLE,
    issueRecord,
    timelineArticles,
} from '@/__tests__/fixtures/marketIssueFixtures';
import { fullInput } from '@/entities/market-expectations/__tests__/fixtures/displayFixtures';
import { buildExpectationsDisplay } from '@/entities/market-expectations/lib/buildExpectationsDisplay';
import type { ExpectationRowModel } from '@/entities/market-expectations/lib/displayModel';
import { pickRelatedExpectationRow } from '@/entities/market-issue/lib/issueRelated';
import { AI_SITE_URL } from '@/shared/config/aiHost';
import type { Locale } from '@/shared/i18n/locales';
import { defined } from '@/shared/test-utils/defined';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { resolveAsyncServerTree } from '@/shared/test-utils/resolveAsyncServerTree';
import en from '../../../../messages/en.json';
import ko from '../../../../messages/ko.json';
import { MarketIssuePage } from '../MarketIssuePage';

/** 화면의 "시그렌즈 AI에게 물어보기" 질문 칩(ai.siglens.io 링크)과 채워진 질문. */
function askQuestions(): { href: string; question: string | null }[] {
    return [...document.querySelectorAll('a')]
        .map(anchor => anchor.getAttribute('href') ?? '')
        .filter(href => href.startsWith(AI_SITE_URL))
        .map(href => ({
            href,
            question: new URL(href).searchParams.get('q'),
        }));
}

/** 카드 자체(열림 판정·버튼)는 `MarketWrapMailCard.test.tsx`가 본다. 여기서는 자리와 로케일 조건만 본다. */
vi.mock('@/features/mail-alert/ui/MarketWrapMailCard', () => ({
    MarketWrapMailCard: () => <div data-testid="market-wrap-mail-card" />,
}));

/** 광고는 실물 `AdSlot`을 쓰고 환경(퍼블리셔·슬롯 ID)과 활성화 훅만 바꾼다. */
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
    useAdActivation: () => ({ tier: 'pending', active: false }),
}));
vi.mock('@/features/ad-slot/hooks/useAdSensePush', () => ({
    useAdSensePush: vi.fn(),
}));
vi.mock('next/script', () => ({
    default: ({ id }: { id: string }) => <script data-testid={id} />,
}));

const t = ko.views['market-issues'];
// FOMC 질문은 시장 글과 한 키를 같이 쓴다.
const tDaily = ko.views['market-daily'];

const FOMC_ROW = pickRelatedExpectationRow(
    'monetary_policy',
    buildExpectationsDisplay(fullInput())
);

const SHUTDOWN_ROW: ExpectationRowModel = {
    id: 'kalshi:event-shutdown:2026-12-12',
    meaning: { kind: 'event', topic: 'shutdown', date: '2026-12-12' },
    tip: 'prediction',
    sourceKind: 'prediction_market',
    thin: false,
    reflection: null,
    value: {
        kind: 'outcomes',
        bars: [
            {
                id: 'no',
                label: { kind: 'yesNo', yes: false },
                pct: 90,
                weekAgoPct: null,
            },
            {
                id: 'yes',
                label: { kind: 'yesNo', yes: true },
                pct: 10,
                weekAgoPct: null,
            },
        ],
    },
    asOf: '2026-12-10T11:00:00.000Z',
    question: 'Government shutdown on Dec 12, 2026?',
};

async function renderPage(
    issue = issueRecord(),
    locale: Locale = 'ko',
    articles = timelineArticles(7),
    related: {
        expectation?: typeof FOMC_ROW;
        eventOdds?: readonly ExpectationRowModel[];
        guide?: { slug: string; title: string } | null;
        closeArticlePath?: string | null;
    } = {}
) {
    const tree = await MarketIssuePage({
        locale,
        issue,
        articles,
        expectation: related.expectation ?? null,
        eventOdds: related.eventOdds ?? [],
        guide: related.guide ?? null,
        closeArticlePath: related.closeArticlePath ?? null,
    });
    return renderWithIntl(
        (await resolveAsyncServerTree(tree)) as ReactElement,
        { locale }
    );
}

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
afterEach(() => {
    vi.unstubAllGlobals();
    cleanup();
});

function isBefore(first: Node, second: Node): boolean {
    return Boolean(
        first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING
    );
}

describe('MarketIssuePage - 본문', () => {
    it('제목은 h1 하나이고 요약의 세 줄이 본문에 줄바꿈 그대로 있다', async () => {
        const { container } = await renderPage();

        expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
        expect(
            screen.getByRole('heading', { level: 1, name: ISSUE_TITLE })
        ).toBeInTheDocument();
        const summary = screen.getByText(
            (_, node) =>
                node?.tagName === 'P' && node.textContent === ISSUE_SUMMARY
        );
        expect(summary).toHaveClass('whitespace-pre-line');
        expect(container.querySelector('article')).toHaveAttribute(
            'lang',
            'ko'
        );
    });

    it('마지막 기사 시각을 한국 시각으로 밝힌다', async () => {
        await renderPage();

        // 2026-12-10T15:40Z = 한국 12월 11일 00시 40분
        expect(
            screen.getByText(
                t.updatedAt.replace('{time}', '2026년 12월 11일 00시 40분')
            )
        ).toBeInTheDocument();
    });

    it('AI가 기사로 정리한 글이라는 한 줄과 투자 참고 문구를 밝힌다', async () => {
        await renderPage();

        expect(screen.getByText(t.aiNote)).toBeInTheDocument();
    });

    describe('한국 투자자에게 주는 의미', () => {
        const KOREA = '원/달러 환율에 부담이 될 수 있어요.';
        const withKorea = (
            koreaImplication?: string,
            scope: { topic?: 'macro_surprise'; market?: 'kr' } = {}
        ) => {
            const base = issueRecord();
            return {
                ...base,
                topic: 'market_structure' as const,
                ...scope,
                verification: {
                    ...base.verification,
                    ...(koreaImplication === undefined
                        ? {}
                        : { koreaImplication }),
                },
            };
        };

        it('값이 있으면 요약 뒤 시장 반응 앞에 소제목과 문장을 보인다', async () => {
            await renderPage(withKorea(KOREA));

            const heading = screen.getByRole('heading', {
                name: t.koreaHeading,
            });
            expect(heading).toBeInTheDocument();
            expect(
                within(heading.closest('section') as HTMLElement).getByText(
                    KOREA
                )
            ).toBeInTheDocument();
            expect(
                isBefore(
                    screen.getByText(
                        (_, node) =>
                            node?.tagName === 'P' &&
                            node.textContent === ISSUE_SUMMARY
                    ),
                    heading
                )
            ).toBe(true);
            expect(
                isBefore(
                    heading,
                    screen.getByRole('heading', { name: t.reactionHeading })
                )
            ).toBe(true);
        });

        it.each<[string, { topic?: 'macro_surprise'; market?: 'kr' }]>([
            ['미국 매크로 이슈', { topic: 'macro_surprise' }],
            ['한국 시장 구조 이슈', { market: 'kr' }],
        ])(
            '%s는 저장된 문장이 있어도 구역을 그리지 않는다',
            async (_, scope) => {
                await renderPage(withKorea(KOREA, scope));

                expect(
                    screen.queryByRole('heading', { name: t.koreaHeading })
                ).not.toBeInTheDocument();
                expect(screen.queryByText(KOREA)).not.toBeInTheDocument();
            }
        );

        it('값이 없는 이슈는 구역을 그리지 않는다', async () => {
            await renderPage(withKorea());

            expect(
                screen.queryByRole('heading', { name: t.koreaHeading })
            ).not.toBeInTheDocument();
        });
    });

    describe('공식 문서 해설', () => {
        const EXPLAINER = {
            titleKo: '거래 시간 변경 해설',
            summaryKo: '거래소가 정규장 시간을 바꿨어요.',
            sections: [
                {
                    heading: '무엇이 바뀌나요',
                    body: '정규장 시간이 달라져요.\n시행일은 공지에 있어요.',
                    sourceIds: ['s1'],
                },
            ],
            sources: [
                {
                    id: 's1',
                    publisher: '미국 증권거래위원회',
                    url: 'https://www.sec.gov/news/1',
                    title: '거래 시간 공지',
                },
            ],
            generatedAt: '2026-12-10T12:00:00.000Z',
            model: 'deepseek-v4.1-pro',
            promptVersions: 'w1/v1',
        };
        const withExplainer = (explainer?: typeof EXPLAINER) => {
            const base = issueRecord();
            return {
                ...base,
                verification: {
                    ...base.verification,
                    ...(explainer === undefined ? {} : { explainer }),
                },
            };
        };

        it('해설이 있으면 소제목, 요약, 구역 본문, 출처 링크를 보이고 출처는 새 창으로 연다', async () => {
            await renderPage(withExplainer(EXPLAINER));

            const heading = screen.getByRole('heading', {
                name: t.explainerHeading,
            });
            const section = heading.closest('section') as HTMLElement;
            expect(
                within(section).getByText(EXPLAINER.summaryKo)
            ).toBeInTheDocument();
            expect(
                within(section).getByRole('heading', {
                    name: '무엇이 바뀌나요',
                })
            ).toBeInTheDocument();
            const body = within(section).getByText(
                (_, node) =>
                    node?.tagName === 'P' &&
                    node.textContent === EXPLAINER.sections[0]?.body
            );
            expect(body).toHaveClass('whitespace-pre-line');
            const link = within(section).getByRole('link', {
                name: new RegExp('거래 시간 공지'),
            });
            expect(link).toHaveAttribute('href', 'https://www.sec.gov/news/1');
            expect(link).toHaveAttribute('target', '_blank');
            expect(link).toHaveAttribute(
                'rel',
                expect.stringContaining('noopener')
            );
        });

        it('http가 아닌 출처 주소는 링크로 걸지 않고 글자만 보인다', async () => {
            await renderPage(
                withExplainer({
                    ...EXPLAINER,
                    sources: [
                        {
                            ...defined(EXPLAINER.sources[0]),
                            url: 'javascript:alert(1)',
                        },
                    ],
                })
            );

            expect(
                screen.queryByRole('link', { name: /거래 시간 공지/ })
            ).not.toBeInTheDocument();
            expect(screen.getByText(/거래 시간 공지/)).toBeInTheDocument();
        });

        it('해설이 없는 이슈는 구역을 그리지 않는다', async () => {
            await renderPage(withExplainer());

            expect(
                screen.queryByRole('heading', { name: t.explainerHeading })
            ).not.toBeInTheDocument();
        });
    });

    it('다른 로케일 주소에서도 같은 한국어 본문과 한국어 구역 제목을 보인다', async () => {
        await renderPage(issueRecord(), 'en');

        expect(
            screen.getByRole('heading', { name: t.reactionHeading })
        ).toBeInTheDocument();
        expect(
            screen.queryByRole('heading', {
                name: en.views['market-issues'].reactionHeading,
            })
        ).not.toBeInTheDocument();
    });
});

describe('MarketIssuePage - 브레드크럼', () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    function crumbLinks() {
        const nav = screen.getByRole('navigation', {
            name: /경로|breadcrumb/i,
        });
        return within(nav)
            .getAllByRole('link')
            .map(link => [link.textContent, link.getAttribute('href')]);
    }

    it('미국 이슈는 미국 시장과 미국 이슈 목록을 거친다', async () => {
        await renderPage(issueRecord({ market: 'us' }));

        expect(crumbLinks().slice(-2)).toEqual([
            [ko.views['market-issues'].breadcrumbMarketUs, '/market'],
            [ko.views['market-issues'].breadcrumbIssues, '/market/issues'],
        ]);
    });

    it('한국 이슈는 한국 시장과 한국 이슈 목록을 거친다', async () => {
        vi.stubEnv('MARKET_ISSUES_ENABLED', 'true');
        vi.stubEnv('MARKET_ISSUES_KR_ENABLED', 'true');
        await renderPage(issueRecord({ market: 'kr' }));

        expect(crumbLinks().slice(-2)).toEqual([
            [ko.views['market-issues'].breadcrumbMarketKr, '/market/kr'],
            [ko.views['market-issues'].breadcrumbIssues, '/market/issues/kr'],
        ]);
    });

    it('한국 이슈 목록이 꺼져 있으면(없는 주소) 이슈 마디는 미국 목록으로 간다', async () => {
        await renderPage(issueRecord({ market: 'kr' }));

        expect(crumbLinks().at(-1)).toEqual([
            ko.views['market-issues'].breadcrumbIssues,
            '/market/issues',
        ]);
    });
});

describe('MarketIssuePage - 시장 반응 표', () => {
    it('지표 이름과 운영 형태 값(반올림 전 실수)을 읽기 좋게 그린다', async () => {
        await renderPage();

        const table = screen.getByRole('table', { name: t.reactionCaption });
        // -0.8923417 → -0.9%, 8.299999bp → +8bp, 11.04 → +11.0%
        const rows = within(table).getAllByRole('row').slice(1);
        expect(rows.map(row => row.textContent)).toEqual([
            'S&P 500 선물-0.9%',
            'VIX+11.0%',
            '미국 10년물 금리+8bp',
        ]);
    });

    it('표 머리글은 지표와 변화다', async () => {
        await renderPage();

        const table = screen.getByRole('table', { name: t.reactionCaption });
        expect(
            within(table)
                .getAllByRole('columnheader')
                .map(th => th.textContent)
        ).toEqual([t.colMetric, t.colChange]);
    });

    it('반응이 없는 이슈(예정 일정 통과)는 구역을 그리지 않는다', async () => {
        await renderPage(issueRecord({ reaction: [] }));

        expect(
            screen.queryByRole('heading', { name: t.reactionHeading })
        ).not.toBeInTheDocument();
        expect(screen.queryByRole('table')).not.toBeInTheDocument();
    });

    it('모르는 지표(옛 행)만 있으면 표 없이 구역도 접는다', async () => {
        await renderPage(
            issueRecord({ reaction: [{ metric: 'legacy', value: 3 }] })
        );

        expect(screen.queryByRole('table')).not.toBeInTheDocument();
    });
});

describe('MarketIssuePage - 기사 흐름', () => {
    it('기사를 발행 시각 순으로, 한국 시각과 매체와 제목으로 싣는다', async () => {
        await renderPage();

        const section = screen
            .getByRole('heading', { name: t.timelineHeading })
            .closest('section') as HTMLElement;
        const items = within(section).getAllByRole('listitem');
        expect(items).toHaveLength(7);
        // 13:20Z = 한국 22시 20분
        expect(items[0]?.textContent).toContain('22시 20분');
        expect(items[0]?.textContent).toContain('CNBC Television');
        expect(items[0]?.textContent).toContain('도매 물가 관련 기사 제목 1번');
        expect(items[6]?.textContent).toContain('도매 물가 관련 기사 제목 7번');
    });

    it('기사가 40건을 넘으면 가장 최근 40건만 싣는다', async () => {
        await renderPage(issueRecord(), 'ko', timelineArticles(45));

        const section = screen
            .getByRole('heading', { name: t.timelineHeading })
            .closest('section') as HTMLElement;
        const items = within(section).getAllByRole('listitem');
        expect(items).toHaveLength(40);
        expect(items[0]?.textContent).toContain('기사 제목 6번');
        expect(items[39]?.textContent).toContain('기사 제목 45번');
    });

    it('이어진 기사가 없으면 구역을 그리지 않는다', async () => {
        await renderPage(issueRecord(), 'ko', []);

        expect(
            screen.queryByRole('heading', { name: t.timelineHeading })
        ).not.toBeInTheDocument();
    });

    it('기사 제목은 원문 주소로 가는 새 창 링크다(nofollow noopener noreferrer)', async () => {
        await renderPage();

        const section = screen
            .getByRole('heading', { name: t.timelineHeading })
            .closest('section') as HTMLElement;
        const links = within(section).getAllByRole('link');
        expect(links).toHaveLength(7);
        expect(links[0]).toHaveAttribute('href', 'https://example.com/news/1');
        expect(links[0]).toHaveAttribute('target', '_blank');
        expect(links[0]).toHaveAttribute('rel', 'nofollow noopener noreferrer');
        expect(links[0]?.textContent).toContain(t.opensNewWindow);
    });

    it('http(s)가 아닌 주소는 링크로 걸지 않고 글자로 둔다', async () => {
        const [first, ...rest] = timelineArticles(2);
        await renderPage(issueRecord(), 'ko', [
            { ...defined(first), url: 'javascript:alert(1)' },
            ...rest,
        ]);

        const section = screen
            .getByRole('heading', { name: t.timelineHeading })
            .closest('section') as HTMLElement;
        expect(within(section).getAllByRole('link')).toHaveLength(1);
        expect(
            within(section).getByText('도매 물가 관련 기사 제목 1번')
        ).toBeInTheDocument();
    });
});

describe('MarketIssuePage - 관련 시장 기대와 용어 해설', () => {
    it('시장 기대 행이 있으면 확률을 본문에 직접 그리고 출처 이름을 함께 보인다', async () => {
        expect(FOMC_ROW).not.toBeNull();
        await renderPage(
            issueRecord({ topic: 'monetary_policy' }),
            'ko',
            timelineArticles(7),
            { expectation: FOMC_ROW }
        );

        const section = screen
            .getByRole('heading', { name: t.expectationHeading })
            .closest('section') as HTMLElement;
        expect(within(section).getAllByText(/%/).length).toBeGreaterThan(0);
        expect(
            within(section).getByText(
                ko.widgets['market-expectations'].source.futures
            )
        ).toBeInTheDocument();
    });

    it('이어진 사건 확률은 예측시장 참가자 전망이라고 적고 이을 때 본 원래 질문을 그대로 보인다', async () => {
        await renderPage(
            issueRecord({ topic: 'fiscal' }),
            'ko',
            timelineArticles(7),
            { eventOdds: [SHUTDOWN_ROW] }
        );

        const section = screen
            .getByRole('heading', { name: t.expectationHeading })
            .closest('section') as HTMLElement;
        expect(
            within(section).getByText(
                ko.widgets['market-expectations'].source.prediction
            )
        ).toBeInTheDocument();
        expect(
            within(section).getByText(
                '원래 질문: Government shutdown on Dec 12, 2026?'
            )
        ).toBeInTheDocument();
        expect(within(section).getByText('90%')).toBeInTheDocument();
        expect(
            within(section).queryByText(
                ko.widgets['market-expectations'].source.futures
            )
        ).not.toBeInTheDocument();
    });

    it('금리 줄과 사건 확률이 함께 있으면 한 구역에 이어 보인다', async () => {
        await renderPage(
            issueRecord({ topic: 'monetary_policy' }),
            'ko',
            timelineArticles(7),
            { expectation: FOMC_ROW, eventOdds: [SHUTDOWN_ROW] }
        );

        const headings = screen.getAllByRole('heading', {
            name: t.expectationHeading,
        });
        expect(headings).toHaveLength(1);
        const section = headings[0]?.closest('section') as HTMLElement;
        // 줄마다 제목(h3) 하나: 금리 결정 줄과 사건 줄.
        expect(
            within(section).getAllByRole('heading', { level: 3 })
        ).toHaveLength(2);
    });

    it('시장 기대 행이 없으면 구역을 그리지 않는다', async () => {
        await renderPage(issueRecord({ topic: 'monetary_policy' }));

        expect(
            screen.queryByRole('heading', { name: t.expectationHeading })
        ).not.toBeInTheDocument();
    });

    it('관련 용어 해설이 있으면 거시 가이드 글로 잇는다', async () => {
        const { container } = await renderPage(
            issueRecord({ topic: 'monetary_policy' }),
            'ko',
            timelineArticles(7),
            { guide: { slug: 'fomc', title: 'FOMC와 기준금리' } }
        );

        const link = container.querySelector('a[href="/guide/macro/fomc"]');
        expect(link?.textContent).toContain('FOMC와 기준금리 해설 보기');
    });

    it('해설이 없으면 가이드 링크를 두지 않는다', async () => {
        const { container } = await renderPage(
            issueRecord({ topic: 'monetary_policy' })
        );

        expect(container.querySelector('a[href^="/guide"]')).toBeNull();
    });
});

describe('MarketIssuePage - 같이 볼 화면과 행동', () => {
    function hrefs(container: HTMLElement): (string | null)[] {
        return Array.from(container.querySelectorAll('a')).map(a =>
            a.getAttribute('href')
        );
    }

    it('통화정책·지표 서프라이즈 이슈는 시장 기대로도 잇는다', async () => {
        const { container } = await renderPage(
            issueRecord({ topic: 'monetary_policy' })
        );

        expect(hrefs(container)).toContain('/market/expectations');
        expect(hrefs(container)).toEqual(
            expect.arrayContaining(['/market/daily/us', '/news'])
        );
    });

    it('이슈 날짜의 마감 시황 글이 있으면 그 글로, 없으면 허브로 잇는다', async () => {
        const withArticle = await renderPage(
            issueRecord({ topic: 'monetary_policy' }),
            'ko',
            timelineArticles(7),
            { closeArticlePath: '/market/daily/us/2026-12-09' }
        );
        expect(hrefs(withArticle.container)).toContain(
            '/market/daily/us/2026-12-09'
        );
        expect(hrefs(withArticle.container)).not.toContain('/market/daily/us');
        withArticle.unmount();

        const withoutArticle = await renderPage(
            issueRecord({ topic: 'monetary_policy' })
        );
        expect(hrefs(withoutArticle.container)).toContain('/market/daily/us');
    });

    it('한국 이슈는 한국 마감 글이 발행됐으면 그 글로 잇는다(미국 시황 허브·글이 아니다)', async () => {
        const { container } = await renderPage(
            issueRecord({ market: 'kr', topic: 'financial_system' }),
            'ko',
            timelineArticles(7),
            { closeArticlePath: '/market/daily/kr/2026-12-09' }
        );

        expect(hrefs(container)).toContain('/market/daily/kr/2026-12-09');
        expect(hrefs(container)).not.toContain('/market/daily/us');
        // 브레드크럼의 시장 마디(한국 시장)는 `/market/kr`이다. 함께 볼 화면 묶음만 본다.
        const related = screen.getByRole('navigation', {
            name: ko.views['market-issues'].linksLabel,
        });
        expect(
            Array.from(related.querySelectorAll('a')).map(a =>
                a.getAttribute('href')
            )
        ).not.toContain('/market/kr');
    });

    it('한국 통화정책 이슈에는 미국 시장 기대 페이지 링크를 두지 않는다', async () => {
        const { container } = await renderPage(
            issueRecord({ market: 'kr', topic: 'monetary_policy' })
        );

        expect(hrefs(container)).not.toContain('/market/expectations');
    });

    it('한국 이슈는 한국 마감 글이 없으면 미국 마감 시황 대신 한국 증시 화면으로 잇는다(지표 이름은 코스피·코스닥·원/달러다)', async () => {
        const { container } = await renderPage(
            issueRecord({
                market: 'kr',
                topic: 'monetary_policy',
                reaction: [
                    { metric: 'kospi', value: -1.4 },
                    { metric: 'kosdaq', value: -2.1 },
                    { metric: 'usdkrw', value: 0.6 },
                ],
            }),
            'ko',
            timelineArticles(7),
            { closeArticlePath: null }
        );

        expect(hrefs(container)).toContain('/market/kr');
        expect(hrefs(container)).not.toContain('/market/daily/us');
        expect(
            screen.getByText(t.linkMarketKr, { exact: false })
        ).toBeInTheDocument();
        expect(
            screen.queryByText(t.linkMarketDaily, { exact: false })
        ).not.toBeInTheDocument();
        const metrics = ko.entities['market-issue'].labels.metric;
        expect(screen.getByText(metrics.kospi)).toBeInTheDocument();
        expect(screen.getByText(metrics.kosdaq)).toBeInTheDocument();
        expect(screen.getByText(metrics.usdkrw)).toBeInTheDocument();
    });

    it('전쟁·관세 같은 주제에는 시장 기대 링크를 붙이지 않는다(주제 표로만 잇는다)', async () => {
        const { container } = await renderPage(
            issueRecord({ topic: 'war_conflict' })
        );

        expect(hrefs(container)).not.toContain('/market/expectations');
    });

    it('"시그렌즈 AI에게 물어보기"는 테두리 칩이고 이슈 제목이 든 질문이 채워진다', async () => {
        const { container } = await renderPage();

        const [first] = askQuestions();
        expect(first?.question).toBe(
            t.askQuestion.replace('{title}', ISSUE_TITLE)
        );
        // 본문에는 버튼이 없다. 이 화면의 유일한 채움 버튼은 아침 메일 카드 안에 있다(카드는 목으로 바꿨다).
        expect(container.querySelector('button')).toBeNull();
    });

    it('물가·고용 이슈는 다음 발표 예상 질문이, 이어 둔 용어 해설이 있으면 그 개념 질문이 더해진다', async () => {
        await renderPage(issueRecord(), 'ko', timelineArticles(7), {
            guide: { slug: 'cpi', title: '소비자물가지수(CPI)' },
        });

        expect(askQuestions().map(item => item.question)).toEqual([
            t.askQuestion.replace('{title}', ISSUE_TITLE),
            t.askMacro,
            t.askGuide.replace('{title}', '소비자물가지수(CPI)'),
        ]);
    });

    it('통화정책 이슈는 다음 FOMC 확률 질문이 더해진다', async () => {
        await renderPage(
            issueRecord({ topic: 'monetary_policy' }),
            'ko',
            timelineArticles(7)
        );

        expect(askQuestions().map(item => item.question)).toContain(
            tDaily.askFomc
        );
        expect(askQuestions().map(item => item.question)).not.toContain(
            t.askMacro
        );
    });

    it('영어 주소에서는 질문 칩이 영어 홈(/en)으로 간다', async () => {
        await renderPage(issueRecord(), 'en');

        const items = askQuestions();
        expect(items.length).toBeGreaterThan(0);
        for (const item of items) expect(item.href).toContain('/en?q=');
    });

    it('아침 메일 카드는 한국어 화면에만 있고, 기사 흐름 뒤(본문 끝)에 놓인다', async () => {
        await renderPage();

        const card = screen.getByTestId('market-wrap-mail-card');
        expect(
            isBefore(
                screen.getByRole('heading', { name: t.timelineHeading }),
                card
            )
        ).toBe(true);

        cleanup();
        await renderPage(issueRecord(), 'en');
        expect(
            screen.queryByTestId('market-wrap-mail-card')
        ).not.toBeInTheDocument();
    });
});

describe('MarketIssuePage - 한국 이슈의 아침 메일 카드', () => {
    it('아침 메일은 미국 마감 요약뿐이라 한국 이슈에는 카드를 두지 않는다', async () => {
        await renderPage(issueRecord({ market: 'kr' }));

        expect(
            screen.queryByTestId('market-wrap-mail-card')
        ).not.toBeInTheDocument();
    });

    it('미국 이슈에는 카드가 있다', async () => {
        await renderPage(issueRecord({ market: 'us' }));

        expect(screen.getByTestId('market-wrap-mail-card')).toBeInTheDocument();
    });
});

describe('MarketIssuePage - 광고', () => {
    it('색인 대상(기사가 충분한) 이슈에는 반응 표 뒤 기사 흐름 앞에 한 칸을 둔다', async () => {
        await renderPage();

        const boxes = screen.getAllByRole('complementary', { name: '광고' });
        expect(boxes).toHaveLength(1);
        expect(
            isBefore(
                screen.getByRole('heading', { name: t.reactionHeading }),
                boxes[0] as HTMLElement
            )
        ).toBe(true);
        expect(
            isBefore(
                boxes[0] as HTMLElement,
                screen.getByRole('heading', { name: t.timelineHeading })
            )
        ).toBe(true);
    });

    it('색인 대상이 아닌 얇은 이슈에는 광고를 얹지 않는다', async () => {
        await renderPage(issueRecord({ outletCount: 2 }));

        expect(
            screen.queryByRole('complementary', { name: '광고' })
        ).not.toBeInTheDocument();
    });
});
