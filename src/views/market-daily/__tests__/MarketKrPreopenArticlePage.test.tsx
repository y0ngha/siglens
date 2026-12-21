import { screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import {
    KR_PREOPEN_ARTICLE_TITLE,
    dataOnlyKrPreopenRecord,
    krPreopenArticleRecord,
} from '@/__tests__/fixtures/marketArticleFixtures';
import {
    KR_FIXTURE_FLOWS,
    KR_FIXTURE_US_OVERNIGHT,
    KR_LONG_NARRATIVE,
    buildKrPreopenSnapshot,
} from '@/entities/market-article/__tests__/fixtures/krSnapshots';
import { AI_SITE_URL } from '@/shared/config/aiHost';
import type { Locale } from '@/shared/i18n/locales';
import { defined } from '@/shared/test-utils/defined';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { resolveAsyncServerTree } from '@/shared/test-utils/resolveAsyncServerTree';
import ko from '../../../../messages/ko.json';
import { MarketKrPreopenArticlePage } from '../MarketKrPreopenArticlePage';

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
    article = krPreopenArticleRecord(),
    locale: Locale = 'ko',
    relatedGuides?: readonly { slug: string; title: string }[]
) {
    const tree = await MarketKrPreopenArticlePage({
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

describe('MarketKrPreopenArticlePage - 본문', () => {
    it('제목은 h1 하나이고 서술(요약과 단락)이 본문에 있다', async () => {
        await renderPage();

        expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
        expect(
            screen.getByRole('heading', {
                level: 1,
                name: KR_PREOPEN_ARTICLE_TITLE,
            })
        ).toBeInTheDocument();
        expect(screen.getByText(KR_LONG_NARRATIVE.summary)).toBeInTheDocument();
        for (const paragraph of KR_LONG_NARRATIVE.paragraphs) {
            expect(screen.getByText(paragraph.body)).toBeInTheDocument();
        }
    });

    it('본문 영역은 lang="ko"이고 다른 로케일 주소에서도 같은 한국어 본문을 보인다', async () => {
        const { container } = await renderPage(krPreopenArticleRecord(), 'en');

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
            '2026-12-10T23:06:07.123Z'
        );
    });

    it('받지 못한 자료가 있어도 내부 상태 문장을 화면에 싣지 않는다', async () => {
        await renderPage(
            krPreopenArticleRecord(
                {},
                buildKrPreopenSnapshot({ missing: ['economic'] })
            )
        );

        expect(
            screen.queryByText(/받지 못한 자료|표에서 뺐어요/)
        ).not.toBeInTheDocument();
    });
});

describe('MarketKrPreopenArticlePage - 표', () => {
    it('간밤 미국 장 카드가 환율보다 앞에 있고 미국 마감 글로 이어진다', async () => {
        await renderPage();

        const heading = screen.getByRole('heading', {
            name: t.usOvernightHeading,
        });
        const section = heading.closest('section') as HTMLElement;
        expect(section).toHaveTextContent('나스닥');
        expect(
            within(section).getByRole('link', {
                name: new RegExp(t.usOvernightLink),
            })
        ).toHaveAttribute('href', '/market/daily/us/2026-12-10');
        expect(
            isBefore(
                heading,
                screen.getByRole('heading', { name: t.fxHeading })
            )
        ).toBe(true);
    });

    it('환율 표는 원화 가격과 부호 있는 등락률을 보인다', async () => {
        await renderPage();

        const row = within(
            screen.getByRole('table', { name: t.fxCaption })
        ).getAllByRole('row')[1];
        expect(row).toHaveTextContent('₩1,452.3');
        expect(row).toHaveTextContent('+0.31%');
    });

    it('간밤 미국 장이 없으면 그 구역이 없다', async () => {
        await renderPage(
            krPreopenArticleRecord(
                {},
                buildKrPreopenSnapshot({ usOvernight: null })
            )
        );

        expect(
            screen.queryByRole('heading', { name: t.usOvernightHeading })
        ).not.toBeInTheDocument();
    });

    it('미국 글 없이 시세로 만든 간밤 미국 장은 지수 카드만 보이고 링크는 없다', async () => {
        await renderPage(
            krPreopenArticleRecord(
                {},
                buildKrPreopenSnapshot({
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
            krPreopenArticleRecord({}, buildKrPreopenSnapshot({ fx: [] }))
        );

        expect(
            screen.queryByRole('heading', { name: t.fxHeading })
        ).not.toBeInTheDocument();
    });

    it('미국 선물·프리마켓 구역은 한국 글에 없고 선물·순매수가 없으면 그 구역도 없다', async () => {
        await renderPage();

        for (const name of [
            t.futuresHeading,
            t.premarketHeading,
            t.krFuturesHeading,
            t.investorFlowsHeading,
        ])
            expect(
                screen.queryByRole('heading', { name })
            ).not.toBeInTheDocument();
    });

    it('순매수와 선물이 빈 배열이어도 두 구역이 없다', async () => {
        await renderPage(
            krPreopenArticleRecord(
                {},
                buildKrPreopenSnapshot({ investorFlows: [], futures: [] })
            )
        );

        expect(
            screen.queryByRole('heading', { name: t.investorFlowsHeading })
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole('heading', { name: t.krFuturesHeading })
        ).not.toBeInTheDocument();
    });

    it('체결 시각을 모르는 선물은 전 거래일 마감 제목과 카드만 보이고 시각·출처 안내는 없다', async () => {
        await renderPage(
            krPreopenArticleRecord(
                {},
                buildKrPreopenSnapshot({
                    futures: [
                        {
                            symbol: 'KS200FUT',
                            nameKo: '코스피 200 선물',
                            price: 819.05,
                            changePct: 1.98,
                            asOf: null,
                        },
                    ],
                })
            )
        );

        const section = defined(
            screen
                .getByRole('heading', { name: t.krFuturesHeadingPreviousClose })
                .closest('section')
        );
        expect(section).toHaveTextContent('코스피 200 선물');
        expect(section).not.toHaveTextContent(t.sourceNaverFinance);
        // 시각을 모르면 `{time} 마지막 체결`이라고 말할 수 없다.
        expect(section).not.toHaveTextContent('마지막 체결');
    });

    describe('코스피 200 선물과 전 거래일 순매수', () => {
        const PREVIOUS_FLOWS = KR_FIXTURE_FLOWS.map(row => ({
            ...row,
            sessionDate: '2026-12-10',
        }));
        const withExtras = (asOf = '2026-12-10T06:35:00.000Z') =>
            krPreopenArticleRecord(
                {},
                buildKrPreopenSnapshot({
                    investorFlows: PREVIOUS_FLOWS,
                    futures: [
                        {
                            symbol: 'KS200FUT',
                            nameKo: '코스피 200 선물',
                            price: 819.05,
                            changePct: 1.98,
                            asOf,
                        },
                    ],
                })
            );

        it('전 거래일 종가에 멈춘 선물은 전 거래일 마감이라고 밝히고 마지막 체결 시각을 안내한다', async () => {
            await renderPage(withExtras());

            const section = screen
                .getByRole('heading', { name: t.krFuturesHeadingPreviousClose })
                .closest('section');
            expect(section).toHaveTextContent('819.05');
            expect(section).toHaveTextContent(
                t.krFuturesIntroPreviousClose.replace(
                    '{time}',
                    '2026년 12월 10일 15시 35분'
                )
            );
            expect(
                screen.queryByRole('heading', { name: t.krFuturesHeading })
            ).not.toBeInTheDocument();
        });

        it('월요일 글의 금요일 종가는 금요일 날짜로 밝힌다', async () => {
            await renderPage(
                krPreopenArticleRecord(
                    {},
                    buildKrPreopenSnapshot({
                        sessionDate: '2026-12-14',
                        futures: [
                            {
                                symbol: 'KS200FUT',
                                nameKo: '코스피 200 선물',
                                price: 773.8,
                                changePct: -5.77,
                                asOf: '2026-12-11T06:35:00.000Z',
                            },
                        ],
                    })
                )
            );

            expect(
                screen
                    .getByRole('heading', {
                        name: t.krFuturesHeadingPreviousClose,
                    })
                    .closest('section')
            ).toHaveTextContent(
                t.krFuturesIntroPreviousClose.replace(
                    '{time}',
                    '2026년 12월 11일 15시 35분'
                )
            );
        });

        it('야간 체결이면 종가 라벨 없이 마지막 체결 안내를 쓴다', async () => {
            await renderPage(withExtras('2026-12-10T21:30:00.000Z'));

            const section = screen
                .getByRole('heading', { name: t.krFuturesHeading })
                .closest('section');
            expect(section).toHaveTextContent(
                t.krFuturesIntro.replace('{time}', '2026년 12월 11일 06시 30분')
            );
            expect(
                screen.queryByRole('heading', {
                    name: t.krFuturesHeadingPreviousClose,
                })
            ).not.toBeInTheDocument();
        });

        it('순매수 표와 전 거래일 기준 안내가 있다', async () => {
            await renderPage(withExtras());

            const table = screen.getByRole('table', {
                name: t.investorFlowsCaption,
            });
            expect(table).toHaveTextContent('-1조 7,931억 원');
            expect(
                screen.getByText(
                    `${t.investorFlowsIntroPrevious.replace(
                        '{date}',
                        '2026년 12월 10일'
                    )} ${t.sourceNaverFinance}`
                )
            ).toBeInTheDocument();
        });

        it('선물, 순매수, 환율 순서다', async () => {
            await renderPage(withExtras());

            const headings = [
                t.krFuturesHeadingPreviousClose,
                t.investorFlowsHeading,
                t.fxHeading,
            ].map(name => screen.getByRole('heading', { name }));
            expect(
                headings.every(
                    (heading, index) =>
                        index === 0 ||
                        Boolean(
                            headings[index - 1].compareDocumentPosition(
                                heading
                            ) & Node.DOCUMENT_POSITION_FOLLOWING
                        )
                )
            ).toBe(true);
        });
    });
});

describe('MarketKrPreopenArticlePage - 오늘 일정', () => {
    it('오늘 일정의 경제지표 표가 한국 장 문구와 함께 있다', async () => {
        await renderPage();

        expect(
            screen.getByText(
                t.krScheduleIntro.replace('{date}', '2026년 12월 11일')
            )
        ).toBeInTheDocument();
        expect(
            screen.getByRole('table', { name: t.upcomingCaption })
        ).toHaveTextContent('실업률');
    });

    it('마감 글의 "다음 거래일" 구역이 아니다', async () => {
        await renderPage();

        expect(
            screen.queryByRole('heading', { name: t.nextHeading })
        ).not.toBeInTheDocument();
    });

    it('일정이 없으면 한 문장으로 알린다', async () => {
        await renderPage(
            krPreopenArticleRecord(
                {},
                buildKrPreopenSnapshot({
                    today: { date: '2026-12-11', economic: [] },
                })
            )
        );

        expect(
            screen.getByText(t.noSchedule.replace('{date}', '2026년 12월 11일'))
        ).toBeInTheDocument();
    });
});

describe('MarketKrPreopenArticlePage - 링크와 메일', () => {
    it('전 거래일 마감 글 링크 뒤에 한국 시장·한국 경제 캘린더·뉴스 링크가 온다', async () => {
        await renderPage();

        const nav = screen.getByRole('navigation', { name: t.linksLabel });
        expect(
            within(nav)
                .getAllByRole('link')
                .map(link => link.getAttribute('href'))
        ).toEqual([
            '/market/daily/kr/2026-12-10',
            '/market/kr',
            '/economy/kr',
            '/news/kr',
        ]);
    });

    it('전 거래일 마감 글이 없으면 그 링크가 없다', async () => {
        await renderPage(
            krPreopenArticleRecord(
                {},
                buildKrPreopenSnapshot({ previousClose: null })
            )
        );

        const nav = screen.getByRole('navigation', { name: t.linksLabel });
        expect(
            within(nav)
                .getAllByRole('link')
                .map(link => link.getAttribute('href'))
        ).toEqual(['/market/kr', '/economy/kr', '/news/kr']);
    });

    it('미국 시황 메일 카드는 두지 않는다', async () => {
        await renderPage();

        expect(
            screen.queryByTestId('market-wrap-mail-card')
        ).not.toBeInTheDocument();
    });

    it('넘겨받은 용어 해설을 가이드 macro 링크로 그린다', async () => {
        await renderPage(krPreopenArticleRecord(), 'ko', [
            { slug: 'unemployment-rate', title: '실업률' },
        ]);

        const heading = screen.getByRole('heading', {
            name: t.relatedGuidesHeading,
        });
        expect(
            within(heading.closest('section') as HTMLElement).getByRole('link')
        ).toHaveAttribute('href', '/guide/macro/unemployment-rate');
    });
});

describe('MarketKrPreopenArticlePage - 참고한 기사', () => {
    it('서술이 근거로 삼은 기사만 보인다', async () => {
        await renderPage();

        const section = screen
            .getByRole('heading', { name: t.sourcesHeading })
            .closest('section') as HTMLElement;
        expect(section).toHaveTextContent('연합뉴스');
    });
});

describe('MarketKrPreopenArticlePage - 참고한 기사가 없을 때', () => {
    it('표만 있는 글에는 기사 구역이 없다', async () => {
        await renderPage(dataOnlyKrPreopenRecord());

        expect(
            screen.queryByRole('heading', { name: t.sourcesHeading })
        ).not.toBeInTheDocument();
    });
});

describe('MarketKrPreopenArticlePage - 시그렌즈 AI 질문', () => {
    it('오늘 개장 질문과 오늘 중요 지표 질문이 채워진다', async () => {
        await renderPage();

        expect(askHrefs().map(questionOf)).toEqual([
            '2026년 12월 11일 코스피가 어떻게 열릴지 알려줘',
            '실업률 발표가 시장에 어떤 의미인지 알려줘',
        ]);
    });

    it('다른 로케일에서는 그 로케일 AI 주소로 간다', async () => {
        await renderPage(krPreopenArticleRecord(), 'en');

        for (const href of askHrefs()) expect(href).toContain('/en?q=');
    });
});

describe('MarketKrPreopenArticlePage - 광고', () => {
    function adBox(): HTMLElement | null {
        return screen.queryByRole('complementary', { name: '광고' });
    }

    it('한 칸이고 서술 뒤, 오늘 일정 앞에 있다', async () => {
        await renderPage();

        expect(
            screen.getAllByRole('complementary', { name: '광고' })
        ).toHaveLength(1);
        const box = adBox() as HTMLElement;
        expect(isBefore(screen.getByText(KR_LONG_NARRATIVE.summary), box)).toBe(
            true
        );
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

    it('표만 있는 글(data_only)에는 광고를 두지 않는다', async () => {
        await renderPage(dataOnlyKrPreopenRecord());

        expect(adBox()).toBeNull();
    });
});

describe('MarketKrPreopenArticlePage - 표만 있는 글(data_only)', () => {
    it('서술 없이 표만 그리고 한 문장으로 알린다(발행 시각도 없다)', async () => {
        const { container } = await renderPage(dataOnlyKrPreopenRecord());

        expect(
            screen.getByText(
                t.preopenDataOnlyNotice.replace('{date}', '2026년 12월 11일')
            )
        ).toBeInTheDocument();
        expect(
            screen.queryByText(KR_LONG_NARRATIVE.summary)
        ).not.toBeInTheDocument();
        expect(
            screen.getByRole('table', { name: t.fxCaption })
        ).toBeInTheDocument();
        expect(container.querySelector('header time')).toBeNull();
    });

    it('서술이 저장돼 있어도 data_only면 보이지 않는다', async () => {
        await renderPage(
            krPreopenArticleRecord({ status: 'data_only', indexable: false })
        );

        expect(
            screen.queryByText(KR_LONG_NARRATIVE.summary)
        ).not.toBeInTheDocument();
    });
});

describe('MarketKrPreopenArticlePage - 코스피200 옵션 만기', () => {
    it('오늘이 월물 만기일이면 일정 구역에 만기 안내를 그린다', async () => {
        const base = buildKrPreopenSnapshot();
        await renderPage(
            krPreopenArticleRecord(
                {},
                buildKrPreopenSnapshot({
                    today: { ...base.today, optionExpiry: 'monthly' },
                })
            )
        );

        expect(screen.getByText(t.optionExpiryKrMonthly)).toBeInTheDocument();
    });
});
