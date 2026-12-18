import { cleanup, screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import {
    ARTICLE_TITLE,
    dataOnlyArticleRecord,
    marketArticleRecord,
} from '@/__tests__/fixtures/marketArticleFixtures';
import {
    FIXTURE_ACTIVE_ISSUES,
    FIXTURE_ECONOMIC_ROW,
    FIXTURE_NARRATIVE,
    buildUsCloseSnapshot,
    buildUsCloseSnapshotV2,
    buildUsCloseSnapshotV3,
} from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import { AI_SITE_URL } from '@/shared/config/aiHost';
import type { Locale } from '@/shared/i18n/locales';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { resolveAsyncServerTree } from '@/shared/test-utils/resolveAsyncServerTree';
import en from '../../../../messages/en.json';
import ko from '../../../../messages/ko.json';
import { MarketArticlePage } from '../MarketArticlePage';

/**
 * 광고는 실물 `AdSlot`을 쓰고 환경(퍼블리셔·슬롯 ID)과 활성화 훅만 바꾼다 — 자리, 한 칸, 예약 높이, Pro 숨김을
 * 화면 맥락에서 본다(`AdSlot` 자체의 동작은 `features/ad-slot` 테스트가 맡는다).
 */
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
const calendarCopy = ko.widgets.economy.EconomicCalendarGrid;
const tx = ko.widgets['market-expectations'];

async function renderPage(
    article = marketArticleRecord(),
    locale: Locale = 'ko',
    publicIssueSlugs?: ReadonlySet<string> | null,
    relatedGuides?: readonly { slug: string; title: string }[]
) {
    const tree = await MarketArticlePage({
        locale,
        article,
        publicIssueSlugs,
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

describe('MarketArticlePage - 본문', () => {
    it('제목은 h1 하나이고 서술(요약과 단락)이 본문에 있다', async () => {
        await renderPage();

        expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
        expect(
            screen.getByRole('heading', { level: 1, name: ARTICLE_TITLE })
        ).toBeInTheDocument();
        expect(screen.getByText(FIXTURE_NARRATIVE.summary)).toBeInTheDocument();
        for (const paragraph of FIXTURE_NARRATIVE.paragraphs) {
            expect(screen.getByText(paragraph.body)).toBeInTheDocument();
        }
    });

    it('본문 영역은 lang="ko"이고, 다른 로케일 주소에서도 같은 한국어 본문과 한국어 표 문구를 보인다', async () => {
        const { container } = await renderPage(marketArticleRecord(), 'en');

        expect(container.querySelector('article')).toHaveAttribute(
            'lang',
            'ko'
        );
        expect(screen.getByText(FIXTURE_NARRATIVE.summary)).toBeInTheDocument();
        // 표 문구는 화면 로케일(en)이 아니라 글 언어(ko)다.
        expect(
            screen.getByRole('heading', { name: t.sectorsHeading })
        ).toBeInTheDocument();
        expect(
            screen.queryByRole('heading', {
                name: en.views['market-daily'].sectorsHeading,
            })
        ).not.toBeInTheDocument();
    });

    it('지수는 대시보드의 IndexCard로, 운영 형태 값(반올림 전 실수)을 읽기 좋게 그린다', async () => {
        await renderPage();

        const indices = screen.getByRole('heading', { name: t.indicesHeading })
            .parentElement as HTMLElement;
        // 6071.1700000000001 → 6,071.17, 0.159999 → +0.16%
        expect(within(indices).getByText(/6,071\.17/)).toBeInTheDocument();
        expect(within(indices).getByText(/0\.16%/)).toBeInTheDocument();
        // 러셀 2000도 카드로 있다.
        expect(within(indices).getByText(/2,343\.57/)).toBeInTheDocument();
    });

    it('섹터 표, 금 표, 국채 표(기준일 포함), 오늘 발표된 지표 표가 본문에 있다', async () => {
        await renderPage();

        expect(
            screen.getByRole('table', { name: t.sectorsCaption })
        ).toBeInTheDocument();
        expect(
            screen.getByRole('table', { name: t.assetsCaption })
        ).toBeInTheDocument();
        expect(
            screen.getByRole('table', { name: t.treasuryCaption })
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                t.treasuryAsOf.replace('{date}', '2026년 12월 9일')
            )
        ).toBeInTheDocument();
        const released = screen.getByRole('table', { name: t.releasedCaption });
        // 경제 캘린더와 같은 값 줄(예상, 이전, 실제)과 한국어 이름, 중요도.
        expect(
            within(released).getByText(FIXTURE_ECONOMIC_ROW.nameKo)
        ).toBeInTheDocument();
        expect(within(released).getByText(/예상 0\.28%/)).toBeInTheDocument();
        expect(within(released).getByText(/실제 0\.3%/)).toBeInTheDocument();
        expect(within(released).getByText('높음')).toBeInTheDocument();
    });

    it('받지 못한 항목이 있어도 내부 상태 문장은 싣지 않고, 국채를 못 받았으면 국채 구역을 그리지 않는다', async () => {
        await renderPage(
            marketArticleRecord(
                {},
                buildUsCloseSnapshot({ treasury: null, missing: ['treasury'] })
            )
        );

        expect(
            screen.queryByText(/받지 못한 자료|표에서 뺐어요/)
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole('heading', { name: t.treasuryHeading })
        ).not.toBeInTheDocument();
    });

    it('발표된 지표에는 예상 대비 방향과, 분석이 있으면 강세·약세를 붙인다', async () => {
        await renderPage(
            marketArticleRecord(
                {},
                buildUsCloseSnapshot({
                    releasedToday: [
                        { ...FIXTURE_ECONOMIC_ROW, sentiment: 'bearish' },
                        {
                            ...FIXTURE_ECONOMIC_ROW,
                            event: 'Retail Sales MoM',
                            nameKo: '소매판매(전월 대비)',
                            actual: 0.1,
                            estimate: 0.3,
                        },
                        {
                            ...FIXTURE_ECONOMIC_ROW,
                            event: 'Fed Chair Speech',
                            nameKo: '연준 의장 연설',
                            estimate: null,
                            sentiment: 'bullish',
                        },
                    ],
                })
            )
        );

        const released = screen.getByRole('table', { name: t.releasedCaption });
        expect(
            within(released).getByText(calendarCopy.surpriseAbove)
        ).toBeInTheDocument();
        expect(
            within(released).getByText(calendarCopy.sentimentBearish)
        ).toBeInTheDocument();
        expect(
            within(released).getByText(calendarCopy.surpriseBelow)
        ).toBeInTheDocument();
        // 예상치가 없는 줄(연준 의장 연설)도 분석이 있으면 강세·약세는 붙는다.
        expect(
            within(released).getByText(calendarCopy.sentimentBullish)
        ).toBeInTheDocument();
        // 분석이 없는 줄(소매판매)에는 강세·약세 표시가 없다.
        expect(
            within(released).getAllByText(
                new RegExp(
                    `^(${calendarCopy.sentimentBullish}|${calendarCopy.sentimentNeutral}|${calendarCopy.sentimentBearish})$`
                )
            )
        ).toHaveLength(2);
    });

    it('다음 거래일 일정은 실적과 배당락 표를 종목 링크와 함께 그린다', async () => {
        await renderPage();

        const next = screen.getByRole('heading', { name: t.nextHeading });
        expect(next).toBeInTheDocument();
        expect(
            screen.getByRole('link', { name: '코스트코 (COST)' })
        ).toHaveAttribute('href', '/COST');
        expect(
            screen.getByRole('link', { name: '옥시덴탈 (OXY)' })
        ).toHaveAttribute('href', '/OXY');
    });

    it('다음 거래일 경제지표는 한국 시간으로 보인다', async () => {
        await renderPage(
            marketArticleRecord(
                {},
                buildUsCloseSnapshot({
                    nextSession: {
                        date: '2026-12-10',
                        economic: [
                            {
                                ...FIXTURE_ECONOMIC_ROW,
                                date: '2026-12-10T13:30:00.000Z',
                                actual: null,
                                interpretationKo: null,
                            },
                        ],
                        earnings: [],
                        exDividends: [],
                    },
                })
            )
        );

        const upcoming = screen.getByRole('table', { name: t.upcomingCaption });
        // 13:30 UTC = 22:30 KST
        expect(within(upcoming).getByText(/22시 30분/)).toBeInTheDocument();
        expect(within(upcoming).queryByText(/실제/)).not.toBeInTheDocument();
    });

    it('일정이 하나도 없으면 한 문장으로 말한다', async () => {
        await renderPage(
            marketArticleRecord(
                {},
                buildUsCloseSnapshot({
                    nextSession: {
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

    it('서술이 근거로 삼은 기사만 "참고한 기사"로 싣는다', async () => {
        await renderPage();

        const sources = screen
            .getByRole('heading', { name: t.sourcesHeading })
            .closest('section') as HTMLElement;
        // 단락 0은 news-1, 단락 1은 news-2를 인용한다.
        expect(within(sources).getAllByRole('link')).toHaveLength(2);
    });
});

describe('MarketArticlePage - 내부 링크와 AI 버튼', () => {
    it('경제 캘린더, 뉴스, 미국 시장, 섹터 종목 페이지로 나가는 링크가 있다(고아 방지, 자가 점검 기준 3종)', async () => {
        const { container } = await renderPage();

        const hrefs = Array.from(container.querySelectorAll('a')).map(a =>
            a.getAttribute('href')
        );
        expect(hrefs).toEqual(
            expect.arrayContaining(['/economy', '/news', '/market', '/XLK'])
        );
        expect(hrefs).toContain('/market/daily/us');
    });

    it('"시그렌즈 AI에게 물어보기"는 테두리 칩이고 그날 날짜가 든 질문이 채워진다', async () => {
        await renderPage();

        const questions = askHrefs().map(questionOf);
        expect(questions[0]).toBe(
            t.askQuestion.replace('{date}', '2026년 12월 9일')
        );
        expect(questions.length).toBeGreaterThanOrEqual(1);
        expect(questions.length).toBeLessThanOrEqual(3);
        // 본문에는 버튼이 없다. 이 화면의 유일한 채움 버튼은 아침 메일 카드 안에 있다(카드는 목으로 바꿨다).
        expect(document.querySelector('button')).toBeNull();
    });

    it('영어 주소에서는 AI 링크가 영어 홈(/en)으로 간다', async () => {
        await renderPage(marketArticleRecord(), 'en');

        const hrefs = askHrefs();
        expect(hrefs.length).toBeGreaterThan(0);
        for (const href of hrefs) expect(href).toContain('/en?q=');
        expect(
            screen.getByText(en.shared.ui.AskSiglensAiLink.label)
        ).toBeInTheDocument();
    });

    it('시장 기대가 있는 글(v3)은 가장 크게 움직인 섹터와 다음 FOMC 확률을 묻는다', async () => {
        await renderPage(
            marketArticleRecord(
                {},
                buildUsCloseSnapshotV3({
                    sectors: [
                        {
                            symbol: 'XLK',
                            nameKo: '기술',
                            price: 200,
                            changePct: -2.4,
                            asOf: null,
                        },
                    ],
                })
            )
        );

        expect(askHrefs().map(questionOf)).toEqual([
            t.askQuestion.replace('{date}', '2026년 12월 9일'),
            t.askSectorDown
                .replace('{date}', '2026년 12월 9일')
                .replace('{sector}', '기술'),
            t.askFomc,
        ]);
    });
});

describe('MarketArticlePage - 관련 용어 해설', () => {
    const GUIDES = [
        { slug: 'cpi', title: '소비자물가지수(CPI)' },
        { slug: 'fomc', title: 'FOMC와 기준금리' },
    ];

    it('넘겨받은 용어 해설을 가이드 macro 링크로 그린다', async () => {
        await renderPage(marketArticleRecord(), 'ko', undefined, GUIDES);

        const heading = screen.getByRole('heading', {
            name: t.relatedGuidesHeading,
        });
        const section = heading.closest('section') as HTMLElement;
        const links = within(section).getAllByRole('link');
        expect(links.map(link => link.getAttribute('href'))).toEqual([
            '/guide/macro/cpi',
            '/guide/macro/fomc',
        ]);
        expect(links[0]).toHaveTextContent('소비자물가지수(CPI)');
    });

    it('다음 거래일 일정 뒤, 아침 메일 카드 앞에 놓인다', async () => {
        await renderPage(marketArticleRecord(), 'ko', undefined, GUIDES);

        const heading = screen.getByRole('heading', {
            name: t.relatedGuidesHeading,
        });
        expect(
            isBefore(
                screen.getByRole('heading', { name: t.nextHeading }),
                heading
            )
        ).toBe(true);
        expect(
            isBefore(heading, screen.getByTestId('market-wrap-mail-card'))
        ).toBe(true);
    });

    it('해설이 없으면(없거나 빈 배열) 구역을 그리지 않는다', async () => {
        const { unmount } = await renderPage();
        expect(
            screen.queryByRole('heading', { name: t.relatedGuidesHeading })
        ).not.toBeInTheDocument();
        unmount();

        await renderPage(marketArticleRecord(), 'ko', undefined, []);
        expect(
            screen.queryByRole('heading', { name: t.relatedGuidesHeading })
        ).not.toBeInTheDocument();
    });
});

describe('MarketArticlePage - 광고', () => {
    function adBox(): HTMLElement | null {
        return screen.queryByRole('complementary', { name: '광고' });
    }

    it('한 칸이고, 본문 표 뒤 다음 거래일 일정 앞에 있다', async () => {
        await renderPage();

        expect(
            screen.getAllByRole('complementary', { name: '광고' })
        ).toHaveLength(1);
        const box = adBox() as HTMLElement;
        expect(
            isBefore(
                screen.getByRole('heading', { name: t.releasedHeading }),
                box
            )
        ).toBe(true);
        expect(
            isBefore(box, screen.getByRole('heading', { name: t.nextHeading }))
        ).toBe(true);
        // 서술(본문)보다는 뒤다.
        expect(isBefore(screen.getByText(FIXTURE_NARRATIVE.summary), box)).toBe(
            true
        );
    });

    it('서버 HTML에 높이가 예약된 상자가 있어 광고가 늦어도 아래가 밀리지 않는다', async () => {
        const { container } = await renderPage();

        expect(container.querySelector('.h-\\[100px\\]')).not.toBeNull();
        expect(container.querySelector('ins')).toBeNull();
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
        await renderPage(marketArticleRecord(), 'en');

        // 라벨이 화면 로케일(en)이라 이름이 '광고'가 아니다.
        const box = screen.getByRole('complementary');
        expect(box.closest('[lang]')).toHaveAttribute('lang', 'en');
        expect(box.closest('article')).toHaveAttribute('lang', 'ko');
    });

    it('표만 있는 글(data_only)에는 광고를 두지 않는다', async () => {
        await renderPage(dataOnlyArticleRecord());

        expect(adBox()).toBeNull();
    });
});

describe('MarketArticlePage - 표만 있는 글(data_only)', () => {
    it('서술 없이 표만 그리고 한 문장으로 알린다(발행 시각도 없다)', async () => {
        const { container } = await renderPage(dataOnlyArticleRecord());

        expect(
            screen.getByText(
                t.dataOnlyNotice.replace('{date}', '2026년 12월 9일')
            )
        ).toBeInTheDocument();
        expect(
            screen.queryByText(FIXTURE_NARRATIVE.summary)
        ).not.toBeInTheDocument();
        expect(
            screen.getByRole('table', { name: t.sectorsCaption })
        ).toBeInTheDocument();
        expect(container.querySelector('time')).toBeNull();
    });

    it('서술이 저장돼 있어도 data_only면 보이지 않는다', async () => {
        await renderPage(
            marketArticleRecord({ status: 'data_only', indexable: false })
        );

        expect(
            screen.queryByText(FIXTURE_NARRATIVE.summary)
        ).not.toBeInTheDocument();
        expect(screen.getByText(/시세표만 올렸어요/)).toBeInTheDocument();
    });
});

describe('MarketArticlePage - 아침 메일 카드', () => {
    it('다음 거래일 일정 뒤, 참고한 기사 앞에 있다', async () => {
        await renderPage();

        const card = screen.getByTestId('market-wrap-mail-card');
        expect(
            isBefore(screen.getByRole('heading', { name: t.nextHeading }), card)
        ).toBe(true);
        expect(
            isBefore(
                card,
                screen.getByRole('heading', { name: t.sourcesHeading })
            )
        ).toBe(true);
    });

    it('표만 있는 글에도 둔다', async () => {
        await renderPage(dataOnlyArticleRecord());

        expect(screen.getByTestId('market-wrap-mail-card')).toBeInTheDocument();
    });

    it.each(['en', 'ja', 'zh'] as const)(
        '%s 화면에는 두지 않는다(메일 항목이 한국어다)',
        async locale => {
            await renderPage(marketArticleRecord(), locale);

            expect(
                screen.queryByTestId('market-wrap-mail-card')
            ).not.toBeInTheDocument();
        }
    );
});

describe('MarketArticlePage - 자산 표 (스냅샷 v1·v2)', () => {
    it('v2 글은 새 자산 행과 "전 거래일 같은 시각 대비" 열을 그린다', async () => {
        await renderPage(marketArticleRecord({}, buildUsCloseSnapshotV2()));

        const table = screen.getByRole('table', { name: t.assetsCaptionV2 });
        expect(
            within(table)
                .getAllByRole('columnheader')
                .map(h => h.textContent)
        ).toEqual([t.colName, t.colPrice, t.colChange, t.colVsSameTime]);
        const wti = within(table).getByRole('row', { name: /WTI/ });
        expect(within(wti).getByText('-1.36%')).toBeInTheDocument();
        expect(
            within(table).getByRole('row', { name: /원\/달러/ })
        ).toHaveTextContent('₩1,432.5');
        expect(
            within(table).getByRole('row', { name: /비트코인/ })
        ).toBeInTheDocument();
    });

    it('v1 글은 금 한 줄이고 같은 시각 대비 열이 없다', async () => {
        await renderPage();

        const table = screen.getByRole('table', { name: t.assetsCaption });
        expect(
            within(table)
                .getAllByRole('columnheader')
                .map(h => h.textContent)
        ).toEqual([t.colName, t.colPrice, t.colChange]);
        expect(within(table).getAllByRole('row')).toHaveLength(2);
    });

    it('제목과 표 이름은 스냅샷 버전에 맞는 키를 쓴다(v1은 금 문구, v2는 주요 자산 문구)', async () => {
        await renderPage();
        const v1 = {
            heading: screen.queryByRole('heading', { name: t.assetsHeading }),
            newHeading: screen.queryByRole('heading', {
                name: t.assetsHeadingV2,
            }),
        };
        cleanup();
        await renderPage(marketArticleRecord({}, buildUsCloseSnapshotV2()));
        const v2 = {
            heading: screen.queryByRole('heading', { name: t.assetsHeading }),
            newHeading: screen.queryByRole('heading', {
                name: t.assetsHeadingV2,
            }),
        };

        expect({
            v1: [v1.heading !== null, v1.newHeading !== null],
            v2: [v2.heading !== null, v2.newHeading !== null],
        }).toEqual({ v1: [true, false], v2: [false, true] });
    });

    it('섹터 표에는 같은 시각 대비 열이 없다(섹터 ETF는 macro_snapshots에 없다)', async () => {
        await renderPage(marketArticleRecord({}, buildUsCloseSnapshotV2()));

        const sectors = screen.getByRole('table', { name: t.sectorsCaption });
        expect(within(sectors).getAllByRole('columnheader')).toHaveLength(3);
    });
});

describe('MarketArticlePage - 시장 기대 (스냅샷 v3)', () => {
    it('v3 글은 시장 기대 구역에 대상, 출처, 결과별 확률을 표로 그리고 /market/expectations로 잇는다', async () => {
        await renderPage(marketArticleRecord({}, buildUsCloseSnapshotV3()));

        expect(
            screen.getByRole('heading', { name: t.expectationsHeading })
        ).toBeInTheDocument();
        const table = screen.getByRole('table', {
            name: t.expectationsCaption,
        });
        expect(
            within(table)
                .getAllByRole('columnheader')
                .map(h => h.textContent)
        ).toEqual([
            t.colExpectationSubject,
            t.colExpectationSource,
            t.colExpectationOutlook,
        ]);
        const rows = within(table).getAllByRole('row').slice(1);
        expect(rows).toHaveLength(3);
        expect(rows[0]).toHaveTextContent('1월 27일 FOMC 금리 결정');
        expect(rows[0]).toHaveTextContent(tx.source.futures);
        expect(rows[0]).toHaveTextContent('동결 80%');
        expect(rows[0]).toHaveTextContent('25bp 인하 20%');
        expect(rows[2]).toHaveTextContent(
            '2026년 11월 소비자물가(CPI) 전월 대비'
        );
        expect(rows[2]).toHaveTextContent('0.2~0.3% 55%');
        expect(
            screen.getByRole('link', { name: new RegExp(t.linkExpectations) })
        ).toHaveAttribute('href', '/market/expectations');
    });

    it('"반영" 문구는 금리 선물 줄에만 있고 예측시장 줄은 "예측시장 참가자 전망"으로 부른다', async () => {
        await renderPage(marketArticleRecord({}, buildUsCloseSnapshotV3()));

        const table = screen.getByRole('table', {
            name: t.expectationsCaption,
        });
        const [futures, prediction, cpi] = within(table)
            .getAllByRole('row')
            .slice(1);
        expect(futures).toHaveTextContent(tx.reflection.largely);
        for (const row of [prediction, cpi]) {
            expect(row).toHaveTextContent(tx.source.prediction);
            expect(row).not.toHaveTextContent('반영');
        }
    });

    it('예측시장 줄에 반영 판정이 저장돼 있어도 그리지 않는다', async () => {
        const v3 = buildUsCloseSnapshotV3();
        const expectations = v3.expectations;
        if (expectations === null) throw new Error('fixture has expectations');
        await renderPage(
            marketArticleRecord(
                {},
                {
                    ...v3,
                    expectations: {
                        ...expectations,
                        rows: expectations.rows.map(row => ({
                            ...row,
                            reflection: 'mostly' as const,
                        })),
                    },
                }
            )
        );

        const table = screen.getByRole('table', {
            name: t.expectationsCaption,
        });
        expect(within(table).getAllByText(/가격에 반영됐어요/)).toHaveLength(1);
    });

    it('시장 기대를 못 모은 v3 글(null)은 구역이 없다', async () => {
        await renderPage(
            marketArticleRecord(
                {},
                buildUsCloseSnapshotV3({
                    expectations: null,
                    missing: ['expectations'],
                })
            )
        );

        expect(
            screen.queryByRole('heading', { name: t.expectationsHeading })
        ).not.toBeInTheDocument();
    });

    it('v1·v2 글은 그대로다(시장 기대 구역과 링크가 없다)', async () => {
        await renderPage();
        const v1 = screen.queryByRole('heading', {
            name: t.expectationsHeading,
        });
        cleanup();
        await renderPage(marketArticleRecord({}, buildUsCloseSnapshotV2()));
        const v2 = screen.queryByRole('heading', {
            name: t.expectationsHeading,
        });

        expect([v1, v2]).toEqual([null, null]);
        expect(
            screen.queryByRole('link', { name: new RegExp(t.linkExpectations) })
        ).not.toBeInTheDocument();
    });

    it('시장 기대 구역은 오늘 발표된 지표 뒤, 다음 거래일 일정 앞에 있다', async () => {
        await renderPage(marketArticleRecord({}, buildUsCloseSnapshotV3()));

        const released = screen.getByRole('heading', {
            name: t.releasedHeading,
        });
        const expectations = screen.getByRole('heading', {
            name: t.expectationsHeading,
        });
        const next = screen.getByRole('heading', { name: t.nextHeading });
        expect(isBefore(released, expectations)).toBe(true);
        expect(isBefore(expectations, next)).toBe(true);
    });
});

describe('MarketArticlePage - 주요 이슈 (스냅샷 v3)', () => {
    const issuesHeading = t.issuesHeading;

    it('박제된 이슈를 제목과 한 줄 요약으로 이슈 페이지에 잇는다(최대 3건)', async () => {
        await renderPage(
            marketArticleRecord(
                {},
                buildUsCloseSnapshotV3({ activeIssues: FIXTURE_ACTIVE_ISSUES })
            )
        );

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
        expect(section.querySelectorAll('[lang="ko"]').length).toBeGreaterThan(
            0
        );
    });

    describe('지금도 열리는 이슈만 잇는다', () => {
        const article = () =>
            marketArticleRecord(
                {},
                buildUsCloseSnapshotV3({ activeIssues: FIXTURE_ACTIVE_ISSUES })
            );
        const issueLinks = () =>
            Array.from(
                document.querySelectorAll('a[href^="/market/issues/"]')
            ).map(link => link.getAttribute('href'));

        it('내려간 이슈의 링크는 빼고 남은 것만 잇는다', async () => {
            const [kept] = FIXTURE_ACTIVE_ISSUES;
            await renderPage(article(), 'ko', new Set([kept.slug]));

            expect(issueLinks()).toEqual([`/market/issues/${kept.slug}`]);
        });

        it('모두 내려갔으면 구역 제목도 그리지 않는다', async () => {
            await renderPage(article(), 'ko', new Set());

            expect(issueLinks()).toEqual([]);
            expect(
                screen.queryByRole('heading', { name: issuesHeading })
            ).not.toBeInTheDocument();
        });

        it('공개 목록을 읽지 못했으면(null) 이슈 링크를 모두 뺀다', async () => {
            await renderPage(article(), 'ko', null);

            expect(issueLinks()).toEqual([]);
        });
    });

    it('발행된 글이라 "지금" 문구가 아닌 "이날" 제목을 쓴다', async () => {
        await renderPage(
            marketArticleRecord(
                {},
                buildUsCloseSnapshotV3({ activeIssues: FIXTURE_ACTIVE_ISSUES })
            )
        );

        expect(
            screen.getByRole('heading', { name: issuesHeading })
        ).toBeInTheDocument();
        expect(
            screen.queryByRole('heading', {
                name: ko.widgets['market-issues'].strip.heading,
            })
        ).not.toBeInTheDocument();
    });

    it('시장 기대 구역 뒤, 광고와 다음 거래일 일정 앞에 있다', async () => {
        await renderPage(
            marketArticleRecord(
                {},
                buildUsCloseSnapshotV3({ activeIssues: FIXTURE_ACTIVE_ISSUES })
            )
        );

        const expectations = screen.getByRole('heading', {
            name: t.expectationsHeading,
        });
        const issues = screen.getByRole('heading', { name: issuesHeading });
        const next = screen.getByRole('heading', { name: t.nextHeading });
        expect(isBefore(expectations, issues)).toBe(true);
        expect(isBefore(issues, next)).toBe(true);
    });

    it('이슈가 없거나(v3 필드 없음) 옛 글(v1·v2)이면 구역도 링크도 없다', async () => {
        const articles = [
            marketArticleRecord({}, buildUsCloseSnapshotV3()),
            marketArticleRecord({}, buildUsCloseSnapshotV2()),
            marketArticleRecord(),
        ];
        for (const article of articles) {
            await renderPage(article);
            expect(
                screen.queryByRole('heading', { name: issuesHeading })
            ).not.toBeInTheDocument();
            expect(
                document.querySelector('a[href^="/market/issues/"]')
            ).toBeNull();
            cleanup();
        }
    });
});

describe('MarketArticlePage - VIX 기간구조와 옵션 만기', () => {
    const VIX_TERM = [
        {
            symbol: '^VIX9D',
            nameKo: 'VIX 9D',
            price: 13.2,
            changePct: -2.1,
            asOf: '2026-12-09T21:15:00.000Z',
        },
        {
            symbol: '^VIX3M',
            nameKo: 'VIX 3M',
            price: 17.4,
            changePct: 0.8,
            asOf: '2026-12-09T21:15:00.000Z',
        },
    ];

    it('기간구조가 있으면 9일물·30일물·3개월물 순서의 표와 모양 문장을 그린다', async () => {
        await renderPage(
            marketArticleRecord(
                {},
                buildUsCloseSnapshotV3({ volatilityTerm: VIX_TERM })
            )
        );

        const table = screen.getByRole('table', { name: t.vixTermCaption });
        const names = within(table)
            .getAllByRole('rowheader')
            .map(header => header.textContent);
        expect(names).toEqual(['VIX 9D', t.vixTerm30dName, 'VIX 3M']);
        expect(screen.getByText(t.vixTermContango)).toBeInTheDocument();
    });

    it('3개월물이 30일물보다 낮으면 역전 문장을 그린다', async () => {
        await renderPage(
            marketArticleRecord(
                {},
                buildUsCloseSnapshotV3({
                    volatilityTerm: [
                        VIX_TERM[0],
                        { ...VIX_TERM[1], price: 12 },
                    ],
                })
            )
        );

        expect(screen.getByText(t.vixTermBackwardation)).toBeInTheDocument();
    });

    it('기간구조가 없는 글은 구역을 그리지 않는다', async () => {
        await renderPage(marketArticleRecord({}, buildUsCloseSnapshotV3()));

        expect(
            screen.queryByRole('heading', { name: t.vixTermHeading })
        ).not.toBeInTheDocument();
    });

    it('다음 거래일이 분기 만기일이면 일정이 없어도 만기 안내를 그린다', async () => {
        await renderPage(
            marketArticleRecord(
                {},
                buildUsCloseSnapshot({
                    nextSession: {
                        date: '2026-12-18',
                        economic: [],
                        earnings: [],
                        exDividends: [],
                        optionExpiry: 'quarterly',
                    },
                })
            )
        );

        expect(screen.getByText(t.optionExpiryUsQuarterly)).toBeInTheDocument();
        expect(
            screen.queryByText(
                t.noSchedule.replace('{date}', '2026년 12월 18일')
            )
        ).not.toBeInTheDocument();
    });
});
