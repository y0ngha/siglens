import { screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import {
    expectation,
    fullInput,
    FIXTURE_AS_OF,
} from '@/entities/market-expectations/__tests__/fixtures/displayFixtures';
import {
    DVOL_BTC,
    FUNDING_BTC,
} from '@/entities/market-expectations/__tests__/fixtures/localRedisShapes';
import { buildExpectationsDisplay } from '@/entities/market-expectations/lib/buildExpectationsDisplay';
import { AI_SITE_URL } from '@/shared/config/aiHost';
import type { Locale } from '@/shared/i18n/locales';
import { defined } from '@/shared/test-utils/defined';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { resolveAsyncServerTree } from '@/shared/test-utils/resolveAsyncServerTree';
import ko from '../../../../messages/ko.json';
import { MarketExpectationsPage } from '../MarketExpectationsPage';

/** 화면의 "AI에게 묻기" 질문 칩(ai.siglens.io 링크) 주소들. */
function askHrefs(): string[] {
    return [...document.querySelectorAll('a')]
        .map(anchor => anchor.getAttribute('href') ?? '')
        .filter(href => href.startsWith(AI_SITE_URL));
}

const questionOf = (href: string): string | null =>
    new URL(href).searchParams.get('q');

/**
 * 광고는 실물 `AdSlot`을 쓰고 환경(퍼블리셔·슬롯 ID)과 활성화 훅만 바꾼다 — 자리와 한 칸, 예약 높이를 화면 맥락에서 본다.
 */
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
    useAdActivation: () => ({ tier: 'show', active: true }),
}));
vi.mock('@/features/ad-slot/hooks/useAdSensePush', () => ({
    useAdSensePush: vi.fn(),
}));
vi.mock('next/script', () => ({
    default: ({ id }: { id: string }) => <script data-testid={id} />,
}));

const t = ko.views['market-expectations'];
const DISPLAY = buildExpectationsDisplay(fullInput());

async function renderPage(
    display: Parameters<typeof MarketExpectationsPage>[0]['display'] = DISPLAY,
    locale: Locale = 'ko',
    issueLinks?: Parameters<typeof MarketExpectationsPage>[0]['issueLinks']
) {
    const tree = await MarketExpectationsPage({ locale, display, issueLinks });
    return renderWithIntl(
        (await resolveAsyncServerTree(tree)) as ReactElement,
        { locale }
    );
}

function isBefore(first: Node, second: Node): boolean {
    return Boolean(
        first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING
    );
}

describe('MarketExpectationsPage - 값이 있을 때', () => {
    it('h1 하나와 소개, 기준 시각을 보인다', async () => {
        await renderPage();

        expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
        expect(
            screen.getByRole('heading', { level: 1, name: t.title })
        ).toBeInTheDocument();
        expect(screen.getByText(t.intro)).toBeInTheDocument();
        const time = document.querySelector('time');
        expect(time).toHaveAttribute('datetime', FIXTURE_AS_OF);
        expect(time?.textContent).toBe('2026년 12월 10일 20시 00분 기준');
    });

    it('머리 카드 세 장 뒤에 구역들이 순서대로 온다', async () => {
        await renderPage();

        expect(
            within(
                screen.getByRole('list', { name: t.cardsLabel })
            ).getAllByRole('listitem')
        ).toHaveLength(3);
        expect(
            screen
                .getAllByRole('heading', { level: 2 })
                .map(heading => heading.textContent)
        ).toEqual([
            t.sectionRates,
            t.sectionMacro,
            t.sectionBonds,
            t.sectionPositioning,
            t.faqHeading,
        ]);
    });

    it('모든 구역은 머리 카드 아래에 접힌 채로 시작하되 본문은 HTML에 있다', async () => {
        const { container } = await renderPage();

        const sections = [...container.querySelectorAll('details')].filter(
            details => details.id.startsWith('market-expectations-')
        );
        expect(sections.map(details => details.id)).toEqual([
            'market-expectations-rates',
            'market-expectations-macro',
            'market-expectations-bonds',
            'market-expectations-positioning',
        ]);
        expect(sections.some(details => details.hasAttribute('open'))).toBe(
            false
        );
        const cards = screen.getByRole('list', { name: t.cardsLabel });
        expect(isBefore(cards, defined(sections[0]))).toBe(true);
        const bonds = container.querySelector('#market-expectations-bonds');
        expect(
            within(bonds as HTMLElement).getByText('2.31%')
        ).toBeInTheDocument();
    });

    it('주소 해시가 구역을 가리키면 그 구역만 열린다', async () => {
        window.location.hash = '#market-expectations-bonds';
        Element.prototype.scrollIntoView = vi.fn();
        const { container } = await renderPage();

        const open = (id: string) =>
            container
                .querySelector(`#market-expectations-${id}`)
                ?.hasAttribute('open');
        expect(open('bonds')).toBe(true);
        expect(open('rates')).toBe(false);
        expect(open('macro')).toBe(false);
        window.location.hash = '';
    });

    it('코인 파생 값이 있으면 구역 제목과 자연스러운 이름으로 보인다', async () => {
        const input = fullInput();
        const { container } = await renderPage(
            buildExpectationsDisplay({
                ...input,
                showCryptoDerivs: true,
                latest: {
                    ...input.latest,
                    crypto_derivs: {
                        asOf: FIXTURE_AS_OF,
                        items: [DVOL_BTC, FUNDING_BTC],
                    },
                },
            })
        );

        const section = within(
            container.querySelector(
                '#market-expectations-crypto'
            ) as HTMLElement
        );
        expect(
            section.getByRole('heading', { level: 2, name: t.sectionCrypto })
        ).toBeInTheDocument();
        expect(
            section.getByText('비트코인 내재 변동성(DVOL)')
        ).toBeInTheDocument();
        expect(section.getByText('73.11%')).toBeInTheDocument();
        expect(
            section.getByText('비트코인 무기한 선물 펀딩비')
        ).toBeInTheDocument();
        expect(section.getByText('8시간마다 0.0078%')).toBeInTheDocument();
        expect(container.innerHTML).not.toMatch(/dvol:|funding:/);
    });

    it('코인 파생 공개 표시가 꺼져 있으면 값이 있어도 구역과 문구가 없다', async () => {
        const input = fullInput();
        const { container } = await renderPage(
            buildExpectationsDisplay({
                ...input,
                showCryptoDerivs: false,
                latest: {
                    ...input.latest,
                    crypto_derivs: {
                        asOf: FIXTURE_AS_OF,
                        items: [DVOL_BTC, FUNDING_BTC],
                    },
                },
            })
        );

        expect(
            container.querySelector('#market-expectations-crypto')
        ).toBeNull();
        expect(screen.queryByText(t.sectionCrypto)).not.toBeInTheDocument();
        expect(container.textContent).not.toMatch(/DVOL|펀딩비|73\.11/);
    });

    it('현재 목표 범위를 금리 구역에 쓴다(결과 줄의 목표 범위처럼 소수 둘째 자리)', async () => {
        await renderPage();

        expect(
            screen.getByText('지금 기준금리 목표는 3.50~3.75%예요.')
        ).toBeInTheDocument();
    });

    it('"가격에 반영" 배지는 금리 선물 줄에만 있고 예측시장 줄에는 없다', async () => {
        const { container } = await renderPage();

        const rates = within(
            container.querySelector('#market-expectations-rates') as HTMLElement
        );
        const label = ko.widgets['market-expectations'].reflection.largely;
        // 선물 줄 세 개(1·3·4월 회의)에만 있다.
        expect(rates.getAllByText(label)).toHaveLength(3);
        const macro = within(
            container.querySelector('#market-expectations-macro') as HTMLElement
        );
        expect(macro.queryByText(label)).not.toBeInTheDocument();
        expect(
            macro.getByText(ko.widgets['market-expectations'].source.prediction)
        ).toBeInTheDocument();
    });

    it('이 화면에는 채움 버튼이 없고 예측시장 사이트로 가는 링크도 없다', async () => {
        const { container } = await renderPage();

        // ⓘ 툴팁 버튼은 있지만 모두 컨트롤 보조 버튼이고 채움 스타일(bg-primary-600)이 아니다.
        expect(container.innerHTML).not.toContain('bg-primary-600');
        const external = [...container.querySelectorAll('a')]
            .map(anchor => anchor.getAttribute('href') ?? '')
            .filter(href => /kalshi|polymarket/i.test(href));
        expect(external).toEqual([]);
    });

    it('"AI에게 묻기"는 새 탭으로 열리는 질문 칩이고 화면의 행으로 만든 질문이 채워진다', async () => {
        await renderPage();

        const hrefs = askHrefs();
        const links = [...document.querySelectorAll('a')].filter(anchor =>
            (anchor.getAttribute('href') ?? '').startsWith(AI_SITE_URL)
        );
        for (const link of links)
            expect(link).toHaveAttribute('target', '_blank');
        const questions = hrefs.map(questionOf);
        expect(questions[0]).toBe(t.askQuestion);
        expect(questions).toContain(t.askFomc);
        expect(questions.length).toBeLessThanOrEqual(3);
    });

    it('영어 주소에서는 질문 칩이 영어 홈(/en)으로 가고 본문은 한국어 그대로다', async () => {
        const { container } = await renderPage(DISPLAY, 'en');

        const hrefs = askHrefs();
        expect(hrefs.length).toBeGreaterThan(0);
        for (const href of hrefs) expect(href).toContain('/en?q=');
        expect(
            screen.getByRole('heading', { level: 1, name: t.title })
        ).toBeInTheDocument();
        expect(container.querySelector('h1')?.parentElement).toHaveAttribute(
            'lang',
            'ko'
        );
    });

    it('유의 문구와 FAQ가 있고 FAQ 마크업(FAQPage)은 내지 않는다', async () => {
        const { container } = await renderPage();

        expect(screen.getByText(t.notice)).toBeInTheDocument();
        for (const question of [
            t.faqRateQ,
            t.faqPricedQ,
            t.faqPredictionQ,
            t.faqCpiQ,
            t.faqChangeQ,
        ]) {
            expect(screen.getByText(question)).toBeInTheDocument();
        }
        expect(
            container.querySelector('script[type="application/ld+json"]')
        ).toBeNull();
    });

    it('1주 전 값이 없으면 FAQ가 1주 전 값을 보여 준다고 말하지 않는다', async () => {
        await renderPage();

        expect(screen.getByText(t.faqChangeNoWeekAgoA)).toBeInTheDocument();
        expect(screen.queryByText(t.faqChangeA)).not.toBeInTheDocument();
    });

    it('1주 전 값이 있으면 FAQ가 그렇게 말한다', async () => {
        await renderPage(
            buildExpectationsDisplay(
                fullInput({
                    weekAgo: {
                        'fomc:2027-01-27': [
                            {
                                source: 'kalshi',
                                scalar: null,
                                outcomes: [
                                    { key: 'H0', label: 'Hold', prob: 0.5 },
                                    {
                                        key: 'H25',
                                        label: 'Hike 25bps',
                                        prob: 0.5,
                                    },
                                ],
                            },
                        ],
                    },
                })
            )
        );

        expect(screen.getByText(t.faqChangeA)).toBeInTheDocument();
        expect(
            screen.queryByText(t.faqChangeNoWeekAgoA)
        ).not.toBeInTheDocument();
    });

    it('금리 선물 줄이 없으면 FAQ가 선물 계산을 약속하지 않고 예측시장 전망으로 답한다', async () => {
        await renderPage(buildExpectationsDisplay(fullInput({ zqRaw: null })));

        expect(screen.getByText(t.faqRatePredictionA)).toBeInTheDocument();
        expect(screen.queryByText(t.faqRateA)).not.toBeInTheDocument();
    });

    it('물가·고용 구역이 없으면 CPI 질문을 싣지 않는다', async () => {
        const input = fullInput();
        await renderPage(
            buildExpectationsDisplay({
                ...input,
                latest: { ...input.latest, macro_print: null },
            })
        );

        expect(screen.queryByText(t.faqCpiQ)).not.toBeInTheDocument();
        expect(screen.getByText(t.faqRateQ)).toBeInTheDocument();
    });

    it('금리 줄과 예측시장 줄이 하나도 없으면 금리·예측시장 질문을 싣지 않는다', async () => {
        const input = fullInput();
        await renderPage(
            buildExpectationsDisplay({
                ...input,
                zqRaw: null,
                latest: {
                    bond_implied: input.latest.bond_implied,
                    positioning: input.latest.positioning,
                },
            })
        );

        for (const question of [
            t.faqRateQ,
            t.faqPricedQ,
            t.faqPredictionQ,
            t.faqCpiQ,
            t.faqChangeQ,
        ]) {
            expect(screen.queryByText(question)).not.toBeInTheDocument();
        }
        expect(screen.queryByText(t.faqHeading)).not.toBeInTheDocument();
    });

    it('함께 볼 화면 링크는 경제 지표와 시장 마감 시황이다', async () => {
        await renderPage();

        const nav = screen.getByRole('navigation', { name: t.linksLabel });
        expect(
            within(nav)
                .getAllByRole('link')
                .map(link => link.getAttribute('href'))
        ).toEqual(['/economy', '/market/daily/us']);
    });

    it('지난 발표 기록이 있으면 접힌 칸을 보이고 없으면 그리지 않는다', async () => {
        await renderPage(
            buildExpectationsDisplay(
                fullInput({
                    outcomes: [{ hitBucket: true, indexReaction: null }],
                })
            )
        );
        expect(
            screen.getByText(ko.widgets['market-expectations'].track.heading)
        ).toBeInTheDocument();
    });

    it('기록이 없으면 접힌 칸이 없다', async () => {
        await renderPage();

        expect(
            screen.queryByText(ko.widgets['market-expectations'].track.heading)
        ).not.toBeInTheDocument();
    });
});

describe('MarketExpectationsPage - 광고', () => {
    it('값이 있으면 구역들 뒤, FAQ 앞에 한 칸이다', async () => {
        await renderPage();

        const boxes = screen.getAllByRole('complementary', { name: '광고' });
        expect(boxes).toHaveLength(1);
        expect(
            isBefore(
                screen.getByRole('heading', { name: t.sectionPositioning }),
                defined(boxes[0])
            )
        ).toBe(true);
        expect(
            isBefore(
                defined(boxes[0]),
                screen.getByRole('heading', { name: t.faqHeading })
            )
        ).toBe(true);
    });

    it('빈 화면에는 광고가 없다', async () => {
        await renderPage(null);

        expect(
            screen.queryByRole('complementary', { name: '광고' })
        ).toBeNull();
    });
});

describe('MarketExpectationsPage - 시장 구역 줄', () => {
    it('시장 기대가 현재 화면이고 한국은 시장 기대가 없어 한국 요약으로 간다', async () => {
        await renderPage(null);

        const nav = ko.shared.ui.MarketSectionNav;
        const items = screen.getByRole('navigation', { name: nav.label });
        expect(
            within(items).getByText(nav.expectations, { selector: 'span' })
        ).toHaveAttribute('aria-current', 'page');
        const regions = screen.getByRole('navigation', {
            name: nav.regionLabel,
        });
        expect(
            within(regions).getByRole('link', { name: nav.regionKr })
        ).toHaveAttribute('href', '/market/kr');
    });
});

describe('MarketExpectationsPage - 빈 화면', () => {
    it.each([
        ['null(읽지 못함)', null],
        [
            '구역 없음',
            buildExpectationsDisplay(fullInput({ latest: {}, zqRaw: null })),
        ],
    ])(
        '%s: 한 문장과 경제 일정 링크 하나로 끝난다',
        async (_label, display) => {
            await renderPage(display);

            expect(screen.getByText(t.empty)).toBeInTheDocument();
            // 위 시장 구역 줄의 "경제" 항목은 빈 화면의 다음 행동이 아니라 늘 있는 줄이라 뺀다.
            const sectionNav = screen.getByRole('navigation', {
                name: ko.shared.ui.MarketSectionNav.label,
            });
            const links = screen
                .getAllByRole('link')
                .filter(link => !sectionNav.contains(link));
            const economy = links.filter(
                link => link.getAttribute('href') === '/economy'
            );
            expect(economy).toHaveLength(1);
            expect(economy[0]).toHaveTextContent(t.emptyLink);
            expect(screen.queryByText(t.faqHeading)).not.toBeInTheDocument();
            expect(screen.queryByText(t.notice)).not.toBeInTheDocument();
            // 질문 칩은 이름이 질문 문장이라 라벨로는 찾을 수 없다 — AI 호스트로 가는 링크가 없고 칩 묶음의 라벨도 없다.
            expect(askHrefs()).toEqual([]);
            expect(
                screen.queryByText(ko.shared.ui.AskSiglensAiLink.label)
            ).not.toBeInTheDocument();
            expect(document.querySelector('time')).toBeNull();
        }
    );
});

describe('MarketExpectationsPage - 사건 구역과 첫 화면 카드', () => {
    const SHUTDOWN = expectation({
        family: 'event_odds',
        subject: 'event-shutdown:2026-12-12',
        resolvesAt: '2026-12-12T15:00:00.000Z',
        question: 'Government shutdown on Dec 12, 2026?',
        sourceRef: 'KXGOVTSHUTDOWN-26DEC12',
        outcomes: [
            { key: 'yes', label: 'Yes', prob: 0.1 },
            { key: 'no', label: 'No', prob: 0.9 },
        ],
    });
    const WITH_EVENTS = buildExpectationsDisplay(
        fullInput({
            latest: {
                ...fullInput().latest,
                event_odds: { asOf: FIXTURE_AS_OF, items: [SHUTDOWN] },
            },
        })
    );

    it('사건 구역은 이슈 이름이 아니라 원래 질문과 예측시장 참가자 전망으로 적는다', async () => {
        await renderPage(WITH_EVENTS);

        const section = screen
            .getByRole('heading', { name: t.sectionEvents })
            .closest('details') as HTMLElement;
        expect(
            within(section).getByText(
                '원래 질문: Government shutdown on Dec 12, 2026?'
            )
        ).toBeInTheDocument();
        expect(
            within(section).getByText(
                ko.widgets['market-expectations'].source.prediction
            )
        ).toBeInTheDocument();
    });

    it('줄 id가 맞는 관련 이슈는 이슈 페이지 링크로 이어 준다', async () => {
        await renderPage(WITH_EVENTS, 'ko', {
            'kalshi:event-shutdown:2026-12-12': {
                slug: 'us-shutdown-20261210',
                title: '연방정부 셧다운 위기',
            },
        });

        expect(
            screen.getByRole('link', { name: '연방정부 셧다운 위기' })
        ).toHaveAttribute('href', '/market/issues/us-shutdown-20261210');
    });

    it('관련 이슈 정보가 없으면 이슈 링크를 두지 않는다', async () => {
        await renderPage(WITH_EVENTS);

        expect(
            screen.queryByRole('link', { name: /셧다운/ })
        ).not.toBeInTheDocument();
    });

    it('첫 화면 세 장은 가장 강한 믿음, 한 주 변화, 가장 가까운 큰 일정 순이다', async () => {
        await renderPage();

        const list = screen.getByRole('list', { name: t.cardsLabel });
        const titles = within(list)
            .getAllByRole('listitem')
            .map(item => item.querySelector('p')?.textContent);
        const copy = ko.widgets['market-expectations'].card;
        expect(titles).toEqual([
            copy.strongest,
            copy.biggestMove,
            copy.nearestEvent,
        ]);
        // 1주 전 기록이 없는 화면이라 둘째 카드는 이유만 적는다.
        expect(within(list).getByText(copy.noWeekAgo)).toBeInTheDocument();
    });
});
