vi.mock('next/navigation', () => ({
    usePathname: vi.fn(() => '/AAPL'),
}));

vi.mock('next/link', () => ({
    default: ({
        href,
        children,
        ...rest
    }: {
        href: string;
        children: React.ReactNode;
        [key: string]: unknown;
    }) => (
        <a href={href} {...rest}>
            {children}
        </a>
    ),
}));

// 보이는 탭 목록만 갈아끼우고 칸 묶음(`railEntriesFor`)은 실물을 쓴다 — 줄이 그리는 것은 칸이다.
vi.mock('@/views/symbol/utils/symbolTabsConfig', async importOriginal => {
    const actual =
        await importOriginal<
            typeof import('@/views/symbol/utils/symbolTabsConfig')
        >();
    return {
        ...actual,
        symbolTabKeys: (profile: string) =>
            profile === 'crypto'
                ? ['chart', 'news', 'position']
                : ['chart', 'news', 'fundamental', 'financials', 'position'],
    };
});

vi.mock('@/entities/ticker/hooks/useAssetInfo', () => ({
    useAssetInfo: vi.fn(),
}));

vi.mock('@/views/symbol/SymbolTabPendingContext', () => ({
    usePendingSymbolTab: vi.fn(() => null),
}));

// 신뢰 입력·시행 게이트는 `trackPathClick` 자체 테스트가 본다(jsdom 클릭은 isTrusted=false). 여기선 배선만 본다.
const { trackPathClick } = vi.hoisted(() => ({ trackPathClick: vi.fn() }));
vi.mock('@/shared/lib/funnel/usageEvents', () => ({ trackPathClick }));

import { fireEvent, render, screen } from '@testing-library/react';
import { usePathname } from 'next/navigation';
import koMessages from '@/../messages/ko.json';
import { useAssetInfo } from '@/entities/ticker/hooks/useAssetInfo';
import type { AssetInfo } from '@/shared/lib/types';
import { defined } from '@/shared/test-utils/defined';
import { koMessage } from '@/shared/test-utils/koMessage';
import { usePendingSymbolTab } from '@/views/symbol/SymbolTabPendingContext';
import { SymbolTabs } from '@/views/symbol/SymbolTabs';

const EQUITY_ASSET: AssetInfo = { symbol: 'AAPL', name: 'Apple Inc.' };

describe('SymbolTabs', () => {
    beforeEach(() => {
        (usePathname as ReturnType<typeof vi.fn>).mockReturnValue('/AAPL');
        // Default: resolved equity asset so most tests see the full tab bar.
        (useAssetInfo as ReturnType<typeof vi.fn>).mockReturnValue(
            EQUITY_ASSET
        );
        (usePendingSymbolTab as ReturnType<typeof vi.fn>).mockReturnValue(null);
    });

    /**
     * 레일은 `overflow-x-auto overflow-y-hidden` 스크롤 컨테이너이고 링크가 레일 높이를 꽉
     * 채운다 — 바깥 포커스 링(+offset)은 위·아래가 잘리므로 링을 안쪽에 그린다.
     */
    it('탭 링크의 포커스 링은 안쪽(inset)이고 offset이 없다', () => {
        render(<SymbolTabs symbol="aapl" />);
        const chartLink = screen
            .getByText(koMessages.shared.symbolTab.chart)
            .closest('a')!;
        expect(chartLink.className).toContain('focus-visible:ring-inset');
        expect(chartLink.className).not.toContain('ring-offset');
    });

    it('renders a nav with accessible label', () => {
        render(<SymbolTabs symbol="aapl" />);
        const nav = screen.getByRole('navigation', {
            name: koMessage('views.symbol.SymbolTabs.765f05'),
        });
        expect(nav).toBeDefined();
    });

    it('renders all tab links', () => {
        render(<SymbolTabs symbol="aapl" />);
        expect(
            screen.getByText(koMessages.shared.symbolTab.chart)
        ).toBeDefined();
        expect(
            screen.getByText(koMessages.shared.symbolTab.news)
        ).toBeDefined();
        expect(
            screen.getByText(koMessages.shared.symbolTab.company)
        ).toBeDefined();
    });

    it('marks the active tab with aria-current="page"', () => {
        render(<SymbolTabs symbol="aapl" />);
        const chartLink = screen
            .getByText(koMessages.shared.symbolTab.chart)
            .closest('a')!;
        expect(chartLink.getAttribute('aria-current')).toBe('page');
    });

    it('does not mark inactive tabs with aria-current', () => {
        render(<SymbolTabs symbol="aapl" />);
        const newsLink = screen
            .getByText(koMessages.shared.symbolTab.news)
            .closest('a')!;
        expect(newsLink.getAttribute('aria-current')).toBeNull();
    });

    it('uppercases the symbol for href building', () => {
        render(<SymbolTabs symbol="aapl" />);
        const newsLink = screen
            .getByText(koMessages.shared.symbolTab.news)
            .closest('a')!;
        expect(newsLink.getAttribute('href')).toBe('/AAPL/news');
    });

    it('marks different tab as active based on pathname', () => {
        (usePathname as ReturnType<typeof vi.fn>).mockReturnValue('/AAPL/news');

        render(<SymbolTabs symbol="aapl" />);
        const newsLink = screen
            .getByText(koMessages.shared.symbolTab.news)
            .closest('a')!;
        expect(newsLink.getAttribute('aria-current')).toBe('page');

        const chartLink = screen
            .getByText(koMessages.shared.symbolTab.chart)
            .closest('a')!;
        expect(chartLink.getAttribute('aria-current')).toBeNull();
    });

    it('renders a loading placeholder div when assetInfo is undefined (loading)', () => {
        (useAssetInfo as ReturnType<typeof vi.fn>).mockReturnValue(undefined);
        const { container } = render(<SymbolTabs symbol="aapl" />);
        // No nav rendered while loading — placeholder div is shown instead.
        expect(screen.queryByRole('navigation')).toBeNull();
        const placeholder = container.querySelector(
            '.border-secondary-700.h-11.border-b'
        );
        expect(placeholder).not.toBeNull();
    });

    it('종목 정보가 도착한 뒤에야 레일의 넘침 가장자리를 잰다', () => {
        vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(
            600
        );
        vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(
            300
        );
        (useAssetInfo as ReturnType<typeof vi.fn>).mockReturnValue(undefined);
        const { rerender } = render(<SymbolTabs symbol="aapl" />);
        expect(document.querySelector('[data-overflow-end]')).toBeNull();

        (useAssetInfo as ReturnType<typeof vi.fn>).mockReturnValue(
            EQUITY_ASSET
        );
        rerender(<SymbolTabs symbol="aapl" />);

        expect(screen.getByRole('navigation')).toHaveAttribute(
            'data-overflow-end'
        );
        vi.restoreAllMocks();
    });

    it('assetInfo가 null(미지 심볼)이면 us-equity 전체 탭 세트를 렌더한다 (로딩 placeholder 아님, 크립토 필터링 없음)', () => {
        // null = the query resolved but no matching asset found (unknown symbol).
        // SymbolTabs should fall back to DEFAULT_MARKET_PROFILE (us-equity)
        // and render the full tab set — not the loading placeholder, not a
        // crypto-filtered subset.
        (useAssetInfo as ReturnType<typeof vi.fn>).mockReturnValue(null);
        render(<SymbolTabs symbol="UNKNOWN" />);
        // The nav must be present (not the loading placeholder).
        expect(
            screen.getByRole('navigation', {
                name: koMessage('views.symbol.SymbolTabs.765f05'),
            })
        ).toBeDefined();
        // Equity-only tabs must be present (they would be absent for crypto).
        expect(
            screen.getByText(koMessages.shared.symbolTab.company)
        ).toBeDefined();
        // Crypto-shared tabs are also present.
        expect(
            screen.getByText(koMessages.shared.symbolTab.chart)
        ).toBeDefined();
        expect(
            screen.getByText(koMessages.shared.symbolTab.news)
        ).toBeDefined();
    });
});

/**
 * 탭 이동이 진행 중이면(`usePendingSymbolTab`) 목적지 탭이 RSC 도착 전에
 * 활성 스타일을 먼저 얻는다 — 단 `aria-current`는 실제 경로 기준으로 남겨
 * 이동이 끝나기 전엔 AT에게 "아직 그 페이지가 아니다"를 알린다.
 */
describe('탭 이동 pending 하이라이트', () => {
    beforeEach(() => {
        (usePathname as ReturnType<typeof vi.fn>).mockReturnValue('/AAPL');
        (useAssetInfo as ReturnType<typeof vi.fn>).mockReturnValue(
            EQUITY_ASSET
        );
        (usePendingSymbolTab as ReturnType<typeof vi.fn>).mockReturnValue(null);
    });

    it('pending 탭이 활성 스타일을 얻고 현재 탭은 잃지만 aria-current는 현재 경로에 남는다', () => {
        (usePendingSymbolTab as ReturnType<typeof vi.fn>).mockReturnValue(
            '/AAPL/news'
        );

        render(<SymbolTabs symbol="aapl" />);

        const chartLink = screen
            .getByText(koMessages.shared.symbolTab.chart)
            .closest('a')!;
        const newsLink = screen
            .getByText(koMessages.shared.symbolTab.news)
            .closest('a')!;

        expect(newsLink.className).toContain('border-primary-500');
        expect(chartLink.className).not.toContain('border-primary-500');

        expect(chartLink.getAttribute('aria-current')).toBe('page');
        expect(newsLink.getAttribute('aria-current')).toBeNull();
    });

    it('pending이 없으면(null) 기존 동작대로 현재 탭만 활성 스타일과 aria-current를 갖는다', () => {
        render(<SymbolTabs symbol="aapl" />);

        const chartLink = screen
            .getByText(koMessages.shared.symbolTab.chart)
            .closest('a')!;
        const newsLink = screen
            .getByText(koMessages.shared.symbolTab.news)
            .closest('a')!;

        expect(chartLink.className).toContain('border-primary-500');
        expect(newsLink.className).not.toContain('border-primary-500');
        expect(chartLink.getAttribute('aria-current')).toBe('page');
    });
});

/**
 * 줄은 탭이 아니라 칸을 그린다. 기업 칸은 펀더멘털·재무제표를 묶고 첫 구성원(펀더멘털)으로 간다.
 */
describe('묶음 칸', () => {
    beforeEach(() => {
        (useAssetInfo as ReturnType<typeof vi.fn>).mockReturnValue(
            EQUITY_ASSET
        );
        (usePendingSymbolTab as ReturnType<typeof vi.fn>).mockReturnValue(null);
    });

    function companyLink() {
        return defined(
            screen.getByText(koMessages.shared.symbolTab.company).closest('a'),
            'company link'
        );
    }

    it('구성원 하나에 링크 하나다: 칸 링크는 첫 구성원으로 가고 재무제표 링크는 따로 없다', () => {
        (usePathname as ReturnType<typeof vi.fn>).mockReturnValue('/AAPL');
        const { container } = render(<SymbolTabs symbol="AAPL" />);
        expect(companyLink().getAttribute('href')).toBe('/AAPL/fundamental');
        expect(
            container.querySelector('a[href="/AAPL/financials"]')
        ).toBeNull();
    });

    it('목적지가 아닌 구성원 페이지면 칸이 켜지고 aria-current는 true다', () => {
        (usePathname as ReturnType<typeof vi.fn>).mockReturnValue(
            '/AAPL/financials'
        );
        render(<SymbolTabs symbol="AAPL" />);
        expect(companyLink().getAttribute('aria-current')).toBe('true');
        expect(companyLink().className).toContain('border-primary-500');
    });

    it('칸의 목적지 페이지면 aria-current는 page다', () => {
        (usePathname as ReturnType<typeof vi.fn>).mockReturnValue(
            '/AAPL/fundamental'
        );
        render(<SymbolTabs symbol="AAPL" />);
        expect(companyLink().getAttribute('aria-current')).toBe('page');
    });

    it('같은 칸의 다른 구성원으로 가는 중이면 그 칸을 먼저 칠한다', () => {
        (usePathname as ReturnType<typeof vi.fn>).mockReturnValue('/AAPL');
        (usePendingSymbolTab as ReturnType<typeof vi.fn>).mockReturnValue(
            '/AAPL/financials'
        );
        render(<SymbolTabs symbol="AAPL" />);
        expect(companyLink().className).toContain('border-primary-500');
        expect(companyLink().getAttribute('aria-current')).toBeNull();
    });

    it('내 위치는 보이는 탭이어도 줄에 없다', () => {
        (usePathname as ReturnType<typeof vi.fn>).mockReturnValue('/AAPL');
        const { container } = render(<SymbolTabs symbol="AAPL" />);
        expect(container.querySelector('a[href="/AAPL/position"]')).toBeNull();
        expect(
            screen.queryByText(koMessages.shared.symbolTab.position)
        ).toBeNull();
    });
});

describe('SymbolTabs — 로케일 접두사', () => {
    /**
     * 탭 href는 접두사가 없는 `/AAPL/news` 형태다. 접두사가 붙은 경로로 비교하면
     * en/ja/zh 사용자에게 활성 탭 표시와 `aria-current`가 통째로 꺼진다
     * (시각·a11y 회귀라 에러 없이 조용히 지나간다).
     */
    it.each([
        ['/en/AAPL', '차트'],
        ['/ja/AAPL/news', '뉴스'],
    ])('%s에서도 활성 탭을 표시한다', (pathname, label) => {
        (usePathname as ReturnType<typeof vi.fn>).mockReturnValue(pathname);
        render(<SymbolTabs symbol="AAPL" />);
        expect(
            screen.getByRole('link', { name: label, current: 'page' })
        ).toBeInTheDocument();
    });
});

/**
 * 활성 탭이 레일 밖에 있으면 안으로 끌어온다.
 *
 * 탭이 9개라 모바일 폭에서 레일이 넘친다 — 실측(500px 뷰포트): `scrollWidth`
 * 653, 활성 `position` 탭 x=581, `scrollLeft` 0으로 화면 밖이었다. 그 라우트로
 * 직접 진입하면 자기가 어느 탭에 있는지 눈으로 알 수 없다.
 *
 * jsdom에는 레이아웃이 없어 `offsetLeft`/`offsetWidth`/`clientWidth`가 전부 0이다.
 * 그대로 두면 "이미 보인다"로 판정돼 **어떤 구현이든 통과**하므로, 실측 좌표를
 * 스텁해 조건을 만든다.
 */
describe('활성 탭 스크롤', () => {
    /**
     * jsdom에는 레이아웃이 없다. `clientWidth`/`offsetLeft`가 0인 것은 물론이고,
     * **`scrollLeft` 세터가 아무 일도 하지 않고 항상 0을 반환한다** — 그대로
     * 두면 구현이 무엇을 하든 단언이 0으로 통과하거나 실패한다. 값을 실제로
     * 보관하는 접근자로 갈아끼워야 이 테스트가 동작을 본다.
     */
    function stubRail(rail: HTMLElement, railWidth: number) {
        let scrollLeft = 0;
        Object.defineProperty(rail, 'scrollLeft', {
            configurable: true,
            get: () => scrollLeft,
            set: (v: number) => {
                scrollLeft = v;
            },
        });
        Object.defineProperty(rail, 'clientWidth', {
            configurable: true,
            value: railWidth,
        });
    }

    function stubTab(el: HTMLElement, left: number, width: number) {
        Object.defineProperty(el, 'offsetLeft', {
            configurable: true,
            value: left,
        });
        Object.defineProperty(el, 'offsetWidth', {
            configurable: true,
            value: width,
        });
    }

    it('오른쪽으로 벗어난 활성 탭을 레일 안으로 끌어온다', () => {
        (usePathname as ReturnType<typeof vi.fn>).mockReturnValue('/AAPL');
        const { container, rerender } = render(<SymbolTabs symbol="AAPL" />);

        const rail = container.querySelector('nav') as HTMLElement;
        const target = container.querySelector(
            'a[href="/AAPL/news"]'
        ) as HTMLElement;
        expect(rail).not.toBeNull();
        expect(target).not.toBeNull();

        stubRail(rail, 500);
        // 실측 좌표(500px 뷰포트에서 마지막 탭): x=581, 폭 72.
        stubTab(target, 581, 72);

        (usePathname as ReturnType<typeof vi.fn>).mockReturnValue('/AAPL/news');
        rerender(<SymbolTabs symbol="AAPL" />);

        // 581 + 72 - 500 = 153
        expect(rail.scrollLeft).toBe(153);
    });

    it('이미 보이는 활성 탭은 건드리지 않는다 — 사용자가 맞춘 위치를 빼앗지 않는다', () => {
        (usePathname as ReturnType<typeof vi.fn>).mockReturnValue('/AAPL');
        const { container, rerender } = render(<SymbolTabs symbol="AAPL" />);

        const rail = container.querySelector('nav') as HTMLElement;
        const target = container.querySelector(
            'a[href="/AAPL/news"]'
        ) as HTMLElement;

        stubRail(rail, 500);
        stubTab(target, 10, 60);
        rail.scrollLeft = 0;

        (usePathname as ReturnType<typeof vi.fn>).mockReturnValue('/AAPL/news');
        rerender(<SymbolTabs symbol="AAPL" />);

        expect(rail.scrollLeft).toBe(0);
    });
});

describe('SymbolTabs — 차트 탭 이동 클릭(tab_chart)', () => {
    beforeEach(() => {
        trackPathClick.mockReset();
        (useAssetInfo as ReturnType<typeof vi.fn>).mockReturnValue(
            EQUITY_ASSET
        );
        (usePendingSymbolTab as ReturnType<typeof vi.fn>).mockReturnValue(null);
    });

    it('다른 탭에 있다가 차트 탭을 누르면 tab_chart로 센다', () => {
        (usePathname as ReturnType<typeof vi.fn>).mockReturnValue('/AAPL/news');
        render(<SymbolTabs symbol="AAPL" />);

        fireEvent.click(screen.getByText(koMessages.shared.symbolTab.chart));

        expect(trackPathClick).toHaveBeenCalledTimes(1);
        expect(trackPathClick).toHaveBeenCalledWith(
            'tab_chart',
            expect.objectContaining({ type: 'click' })
        );
    });

    it('차트 탭에서 차트 탭을 다시 누르거나 다른 탭을 누르면 세지 않는다', () => {
        (usePathname as ReturnType<typeof vi.fn>).mockReturnValue('/AAPL');
        render(<SymbolTabs symbol="AAPL" />);

        fireEvent.click(screen.getByText(koMessages.shared.symbolTab.chart));
        fireEvent.click(screen.getByText(koMessages.shared.symbolTab.news));

        expect(trackPathClick).not.toHaveBeenCalled();
    });
});
