import { screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import {
    fullInput,
    FIXTURE_AS_OF,
} from '@/entities/market-expectations/__tests__/fixtures/displayFixtures';
import { buildExpectationsDisplay } from '@/entities/market-expectations/lib/buildExpectationsDisplay';
import type { Locale } from '@/shared/i18n/locales';
import { defined } from '@/shared/test-utils/defined';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { resolveAsyncServerTree } from '@/shared/test-utils/resolveAsyncServerTree';
import en from '../../../../messages/en.json';
import ko from '../../../../messages/ko.json';
import { MarketExpectationsPage } from '../MarketExpectationsPage';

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
    locale: Locale = 'ko'
) {
    const tree = await MarketExpectationsPage({ locale, display });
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

    it('금리·물가 구역은 펼쳐 두고 나머지는 접되 본문은 HTML에 있다', async () => {
        const { container } = await renderPage();

        const open = (id: string) =>
            container
                .querySelector(`#market-expectations-${id}`)
                ?.hasAttribute('open');
        expect(open('rates')).toBe(true);
        expect(open('macro')).toBe(true);
        expect(open('bonds')).toBe(false);
        expect(open('positioning')).toBe(false);
        const bonds = container.querySelector('#market-expectations-bonds');
        expect(
            within(bonds as HTMLElement).getByText('2.31%')
        ).toBeInTheDocument();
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

    it('"시그렌즈 AI에게 물어보기"는 새 탭으로 열리는 테두리 링크 하나다', async () => {
        await renderPage();

        const link = screen.getByRole('link', {
            name: /시그렌즈 AI에게 물어보기/,
        });
        expect(link).toHaveAttribute('target', '_blank');
        expect(
            new URL(link.getAttribute('href') ?? '').searchParams.get('q')
        ).toBe(t.askQuestion);
    });

    it('영어 주소에서는 AI 링크가 영어 홈(/en)으로 가고 본문은 한국어 그대로다', async () => {
        const { container } = await renderPage(DISPLAY, 'en');

        const link = screen.getByRole('link', {
            name: new RegExp(en.shared.ui.AskSiglensAiLink.label),
        });
        expect(link.getAttribute('href')).toContain('/en?q=');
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

    it('함께 볼 화면 링크는 경제 지표와 시장 마감 시황이다', async () => {
        await renderPage();

        const nav = screen.getByRole('navigation', { name: t.linksLabel });
        expect(
            within(nav)
                .getAllByRole('link')
                .map(link => link.getAttribute('href'))
        ).toEqual(['/economy', '/market/daily']);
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
            const links = screen.getAllByRole('link');
            const economy = links.filter(
                link => link.getAttribute('href') === '/economy'
            );
            expect(economy).toHaveLength(1);
            expect(economy[0]).toHaveTextContent(t.emptyLink);
            expect(screen.queryByText(t.faqHeading)).not.toBeInTheDocument();
            expect(screen.queryByText(t.notice)).not.toBeInTheDocument();
            expect(
                screen.queryByRole('link', { name: /시그렌즈 AI에게 물어보기/ })
            ).not.toBeInTheDocument();
            expect(document.querySelector('time')).toBeNull();
        }
    );
});
