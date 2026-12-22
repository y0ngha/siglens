// 담기 토스트의 "메일로 받기" 판정은 React Query를 쓴다 — 여기서는 헤더 배치만 보므로 고정한다(판정은
// `useMailAlertStarOffer.test.tsx`가 본다).
const mailStarOffer = vi.hoisted(() => vi.fn(async () => null));
vi.mock('@/features/mail-alert/hooks/useMailAlertStarOffer', () => ({
    useMailAlertStarOffer: () => mailStarOffer,
}));
import { render, screen, fireEvent, within } from '@testing-library/react';
import { useState } from 'react';
import { useAssetInfo } from '@/entities/ticker/hooks/useAssetInfo';
import { LOCAL_STORAGE_RECENT_SYMBOLS_KEY } from '@/shared/lib/storageKeys';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { SymbolLayoutHeader } from '@/views/symbol/SymbolLayoutHeader';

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

const CRUMB_PROPS = {
    breadcrumbLabel: '이동 경로',
    tabCrumbLabels: {
        news: '뉴스',
        fundamental: '펀더멘털',
        financials: '재무제표',
        congress: '의회 거래',
        flows: '수급',
        options: '옵션',
        'fear-greed': '공포 탐욕 지수',
        overall: '종합',
        position: '내 위치',
    },
} as const;

const mockSegment = vi.hoisted(() => ({ current: null as string | null }));
vi.mock('next/navigation', async importOriginal => ({
    ...(await importOriginal<typeof import('next/navigation')>()),
    useSelectedLayoutSegment: () => mockSegment.current,
}));

vi.mock('@/entities/ticker/hooks/useAssetInfo', () => ({
    useAssetInfo: vi.fn(() => ({
        name: 'Apple Inc.',
        koreanName: '애플',
        fmpSymbol: 'AAPL',
    })),
}));

const { mockUseSymbolModel, mockOpenSignupNudge } = vi.hoisted(() => ({
    mockOpenSignupNudge: vi.fn(),
    mockUseSymbolModel: vi.fn(),
}));

// The provider (not the header) owns and renders the single signup-nudge modal.
// The header only calls the shared `openSignupNudge` from context on a locked
// toggle click, so these tests assert on that opener, not on a rendered modal.
function symbolModelValue(overrides: Record<string, unknown> = {}) {
    return {
        modelId: 'gemini-3.5-flash-lite',
        allowedModels: ['gemini-3.5-flash-lite'],
        isHydrated: true,
        gateModal: null,
        dismissGate: vi.fn(),
        handleModelChange: vi.fn(),
        reasoning: false,
        setReasoning: vi.fn(),
        canUseReasoning: false,
        openSignupNudge: mockOpenSignupNudge,
        ...overrides,
    };
}

vi.mock('@/features/symbol-model/model/SymbolModelContext', () => ({
    useSymbolModel: mockUseSymbolModel,
}));

vi.mock('@/views/symbol/SymbolTabs', () => ({
    SymbolTabs: () => <nav data-testid="symbol-tabs">tabs</nav>,
}));

vi.mock('@/views/symbol/SymbolTabsSkeleton', () => ({
    SymbolTabsSkeleton: () => <div data-testid="tabs-skeleton">loading</div>,
}));

// The header only wires props through to AnalysisSettingsMenu now — the real
// ModelSelector/ReasoningToggle behavior (gear popover open/close, focus,
// active dot, gating) is covered by AnalysisSettingsMenu's own test file.
// This fake mirrors just enough of the real widget's shape (gear trigger +
// popover disclosure) so header tests that need to reach the model
// selector/reasoning toggle can do so by opening the gear first, matching
// the real interaction shape instead of bypassing it.
vi.mock('@/widgets/analysis/AnalysisSettingsMenu', () => ({
    AnalysisSettingsMenu: ({
        modelId,
        reasoning,
        canUseReasoning,
        setReasoning,
        openSignupNudge,
    }: {
        modelId: string;
        reasoning: boolean;
        canUseReasoning: boolean;
        setReasoning: (v: boolean) => void;
        openSignupNudge: () => void;
        [key: string]: unknown;
    }) => {
        const [open, setOpen] = useState(false);
        const reasoningLabel = (): string => {
            if (!canUseReasoning) return 'locked';
            return reasoning ? 'on' : 'off';
        };
        return (
            <div>
                <button
                    type="button"
                    data-testid="settings-gear"
                    onClick={() => setOpen(o => !o)}
                >
                    분석 설정
                </button>
                {open && (
                    <div data-testid="settings-popover">
                        <div data-testid="model-selector">{modelId}</div>
                        <button
                            type="button"
                            data-testid="reasoning-toggle"
                            onClick={() =>
                                canUseReasoning
                                    ? setReasoning(!reasoning)
                                    : openSignupNudge()
                            }
                        >
                            {reasoningLabel()}
                        </button>
                    </div>
                )}
            </div>
        );
    },
}));

// Throw-capable so the ErrorBoundary fallback={null} path can be exercised.
const { mockFearGreedChip } = vi.hoisted(() => ({
    mockFearGreedChip: vi.fn(),
}));

vi.mock('@/views/symbol/FearGreedHeaderChip', () => ({
    FearGreedHeaderChip: () => mockFearGreedChip(),
}));

vi.mock('@/features/premium-gate/ui/PremiumModelGateModal', () => ({
    PremiumModelGateModal: ({ access }: { access?: string }) => (
        <div data-testid="gate-modal" data-access={access}>
            modal
        </div>
    ),
}));

vi.mock('@/shared/lib/llmProviderLabels', () => ({
    LLM_PROVIDER_LABELS: { google: 'Google' },
}));

vi.mock('@/widgets/share/ui/ShareButton', () => ({
    ShareButton: () => <button data-testid="share-button">공유</button>,
}));

vi.mock('@/features/portfolio-holding/ui/PortfolioChipMounted', () => ({
    PortfolioChipMounted: () => (
        <span data-testid="portfolio-chip">portfolio</span>
    ),
}));

// 모바일 "더보기" 메뉴는 공유 흐름·보유 조회(React Query)를 쓰므로 자기 테스트(`SymbolMoreMenu.test.tsx`)가
// 따로 덮는다. 여기서는 헤더가 그 자리에 메뉴를 두는지만 본다.
vi.mock('@/views/symbol/ui/header/SymbolMoreMenu', () => ({
    SymbolMoreMenu: ({ ticker }: { ticker: string }) => (
        <button type="button" data-testid="more-menu" data-ticker={ticker}>
            더보기
        </button>
    ),
}));

// 알림 버튼은 React Query로 이 종목의 알림 상태를 읽는다 — 버튼 자체는 `MailAlertButton.test.tsx`가 보고,
// 여기서는 헤더가 어느 종목·이름으로 그리는지만 본다.
vi.mock('@/features/mail-alert/ui/MailAlertButton', () => ({
    MailAlertButton: ({ symbol, name }: { symbol: string; name: string }) => (
        <div
            data-testid="mail-alert-button"
            data-symbol={symbol}
            data-name={name}
        />
    ),
}));

const mockToggleProps = vi.hoisted(() => ({
    last: null as Record<string, unknown> | null,
}));
vi.mock('@/features/watchlist/ui/WatchlistToggleButton', () => ({
    WatchlistToggleButton: (props: Record<string, unknown>) => {
        mockToggleProps.last = props;
        return (
            <button
                type="button"
                data-testid="watchlist-toggle"
                aria-label="관심종목"
            />
        );
    },
}));

describe('SymbolLayoutHeader', () => {
    beforeEach(() => {
        mockOpenSignupNudge.mockReset();
        mockSegment.current = null;
        mockUseSymbolModel.mockReturnValue(symbolModelValue());
        mockFearGreedChip.mockImplementation(() => (
            <span data-testid="fear-greed-chip">FG</span>
        ));
    });

    it('차트가 아닌 탭에만 마지막 종가를 크게 보인다', () => {
        const priceLine = (segment: string | null) => {
            mockSegment.current = segment;
            const { container, unmount } = render(
                <SymbolLayoutHeader
                    symbol="aapl"
                    fearGreedSnapshot={null}
                    sessionClose={{
                        price: 195.7,
                        changePercent: 0.67,
                        date: '2026-12-21',
                    }}
                    {...CRUMB_PROPS}
                />
            );
            const text = container.querySelector(
                '[data-symbol-header-price]'
            )?.textContent;
            unmount();
            return text;
        };
        expect(priceLine('news')).toContain('195.70');
        expect(priceLine(null)).toBeUndefined();
    });

    /** E2E(`e2e/support/symbolHeader.ts`)가 이름 블록과 그 다음 형제(컨트롤 줄)를 이 표식으로 찾는다. */
    it('이름 블록 표식은 브레드크럼을 담고 ☆는 담지 않는 그룹 하나에 붙는다', () => {
        const { container } = render(
            <SymbolLayoutHeader
                symbol="aapl"
                fearGreedSnapshot={null}
                {...CRUMB_PROPS}
            />
        );
        const marked = container.querySelectorAll('[data-symbol-title-group]');
        expect(marked).toHaveLength(1);
        const group = marked[0] as HTMLElement;
        expect(
            within(group).getByRole('navigation', { name: '이동 경로' })
        ).toBeInTheDocument();
        expect(within(group).queryByTestId('watchlist-toggle')).toBeNull();
    });

    /**
     * 이 크롬은 `<main>` 밖이라 `<header>`면 banner 랜드마크가 되고, 사이트 헤더와 함께
     * banner가 둘이 된다. 브레드크럼은 이름 붙은 `<nav>` 랜드마크다.
     */
    it('banner 랜드마크를 만들지 않고, 브레드크럼은 이름 붙은 nav>ol이다', () => {
        render(
            <SymbolLayoutHeader
                symbol="aapl"
                fearGreedSnapshot={null}
                {...CRUMB_PROPS}
            />
        );
        expect(screen.queryByRole('banner')).toBeNull();
        const nav = screen.getByRole('navigation', { name: '이동 경로' });
        expect(nav.querySelector('ol')).not.toBeNull();
    });

    it('renders the home crumb link (JSON-LD와 같은 brandName(locale) 텍스트 — ko 시그렌즈)', () => {
        render(
            <SymbolLayoutHeader
                symbol="aapl"
                fearGreedSnapshot={null}
                {...CRUMB_PROPS}
            />
        );
        const link = screen.getByText('시그렌즈');
        expect(link.closest('a')?.getAttribute('href')).toBe('/');
        expect(link.className).toContain('uppercase');
    });

    it('차트 탭에서는 종목명 마디가 현재 페이지이고 셋째 마디가 없다', () => {
        render(
            <SymbolLayoutHeader
                symbol="aapl"
                fearGreedSnapshot={null}
                {...CRUMB_PROPS}
            />
        );
        const current = screen
            .getByRole('navigation', { name: '이동 경로' })
            .querySelector('[aria-current="page"]');
        expect(current).toHaveTextContent('(AAPL)');
        expect(screen.queryByText('뉴스')).toBeNull();
    });

    it('하위 탭에서는 탭 라벨이 셋째 마디(현재 페이지)로 sm 이상에서 보인다', () => {
        mockSegment.current = 'news';
        render(
            <SymbolLayoutHeader
                symbol="aapl"
                fearGreedSnapshot={null}
                {...CRUMB_PROPS}
            />
        );
        const crumb = screen.getByText('뉴스');
        expect(crumb.tagName).toBe('LI');
        expect(crumb).toHaveAttribute('aria-current', 'page');
        expect(crumb.className).toContain('sm:inline');
    });

    it('renders the uppercased ticker', () => {
        render(
            <SymbolLayoutHeader
                symbol="aapl"
                fearGreedSnapshot={null}
                {...CRUMB_PROPS}
            />
        );
        expect(screen.getByText('(AAPL)')).toBeDefined();
    });

    it('renders the company name', () => {
        render(
            <SymbolLayoutHeader
                symbol="aapl"
                fearGreedSnapshot={null}
                {...CRUMB_PROPS}
            />
        );
        expect(screen.getByText('Apple Inc.')).toBeDefined();
    });

    it('들어온 종목을 실제 저장소의 "최근 본 종목"에 남긴다(헤더 ★·홈 카드의 최근 본 탭 원천)', () => {
        localStorage.clear();
        render(
            <SymbolLayoutHeader
                symbol="aapl"
                fearGreedSnapshot={null}
                {...CRUMB_PROPS}
            />
        );
        const stored = JSON.parse(
            localStorage.getItem(LOCAL_STORAGE_RECENT_SYMBOLS_KEY) ?? '[]'
        );
        expect(stored[0]).toMatchObject({
            symbol: 'AAPL',
            label: mockToggleProps.last?.['label'],
        });
    });

    it('renders the korean name', () => {
        render(
            <SymbolLayoutHeader
                symbol="aapl"
                fearGreedSnapshot={null}
                {...CRUMB_PROPS}
            />
        );
        expect(screen.getByText(/애플/)).toBeDefined();
    });

    it('차트 탭(/{T})에서는 종목명이 링크가 아니다 (자기 자신)', () => {
        render(
            <SymbolLayoutHeader
                symbol="aapl"
                fearGreedSnapshot={null}
                {...CRUMB_PROPS}
            />
        );
        expect(screen.getByText('(AAPL)').closest('a')).toBeNull();
    });

    it.each(['news', 'fundamental', 'fear-greed', 'overall'])(
        '하위 탭(%s)에서는 종목명이 차트 /{T}로 가는 링크다',
        segment => {
            mockSegment.current = segment;
            render(
                <SymbolLayoutHeader
                    symbol="aapl"
                    fearGreedSnapshot={null}
                    {...CRUMB_PROPS}
                />
            );
            const link = screen.getByText('(AAPL)').closest('a');
            expect(link).toHaveAttribute('href', '/AAPL');
            expect(link).toHaveTextContent('Apple Inc.');
        }
    );

    it('renders the 분석 설정 gear (model selector + reasoning toggle are consolidated behind it)', () => {
        render(
            <SymbolLayoutHeader
                symbol="aapl"
                fearGreedSnapshot={null}
                {...CRUMB_PROPS}
            />
        );
        expect(screen.getByTestId('settings-gear')).toBeDefined();
        // Collapsed by default — the model selector isn't in the DOM until
        // the gear is opened, mirroring the real AnalysisSettingsMenu.
        expect(screen.queryByTestId('model-selector')).toBeNull();
    });

    it('opening the gear reveals the model selector', () => {
        render(
            <SymbolLayoutHeader
                symbol="aapl"
                fearGreedSnapshot={null}
                {...CRUMB_PROPS}
            />
        );
        fireEvent.click(screen.getByTestId('settings-gear'));
        expect(screen.getByTestId('model-selector')).toBeDefined();
    });

    it('renders the portfolio holding chip', () => {
        render(
            <SymbolLayoutHeader
                symbol="aapl"
                fearGreedSnapshot={null}
                {...CRUMB_PROPS}
            />
        );
        expect(screen.getByTestId('portfolio-chip')).toBeDefined();
    });

    it('still renders the reasoning toggle for free/anonymous tier (canUseReasoning=false), locked rather than hidden', () => {
        mockUseSymbolModel.mockReturnValueOnce(
            symbolModelValue({ canUseReasoning: false })
        );

        render(
            <SymbolLayoutHeader
                symbol="aapl"
                fearGreedSnapshot={null}
                {...CRUMB_PROPS}
            />
        );
        fireEvent.click(screen.getByTestId('settings-gear'));
        const toggle = screen.getByTestId('reasoning-toggle');
        expect(toggle).toBeDefined();
        expect(toggle.textContent).toBe('locked');
    });

    it('shows the reasoning toggle for member/pro tier (canUseReasoning=true)', () => {
        mockUseSymbolModel.mockReturnValueOnce(
            symbolModelValue({ reasoning: true, canUseReasoning: true })
        );

        render(
            <SymbolLayoutHeader
                symbol="aapl"
                fearGreedSnapshot={null}
                {...CRUMB_PROPS}
            />
        );
        fireEvent.click(screen.getByTestId('settings-gear'));
        const toggle = screen.getByTestId('reasoning-toggle');
        expect(toggle).toBeDefined();
        expect(toggle.textContent).toBe('on');
    });

    it('member: clicking the toggle calls setReasoning (no signup nudge)', () => {
        const setReasoning = vi.fn();
        mockUseSymbolModel.mockReturnValueOnce(
            symbolModelValue({ setReasoning, canUseReasoning: true })
        );

        render(
            <SymbolLayoutHeader
                symbol="aapl"
                fearGreedSnapshot={null}
                {...CRUMB_PROPS}
            />
        );
        fireEvent.click(screen.getByTestId('settings-gear'));
        fireEvent.click(screen.getByTestId('reasoning-toggle'));

        expect(setReasoning).toHaveBeenCalledWith(true);
        // Members never trigger the shared signup-nudge opener.
        expect(mockOpenSignupNudge).not.toHaveBeenCalled();
    });

    it('non-member: clicking the locked toggle opens the shared signup nudge (via provider opener)', () => {
        mockUseSymbolModel.mockReturnValueOnce(
            symbolModelValue({ canUseReasoning: false })
        );

        render(
            <SymbolLayoutHeader
                symbol="aapl"
                fearGreedSnapshot={null}
                {...CRUMB_PROPS}
            />
        );
        fireEvent.click(screen.getByTestId('settings-gear'));
        // The header does NOT render the modal itself — the provider owns the
        // single instance. Clicking the locked toggle only calls the opener.
        expect(mockOpenSignupNudge).not.toHaveBeenCalled();

        fireEvent.click(screen.getByTestId('reasoning-toggle'));

        expect(mockOpenSignupNudge).toHaveBeenCalledTimes(1);
        // The modal is not rendered in the header's subtree.
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('swallows a thrown fear-greed chip error via ErrorBoundary and still renders the header', () => {
        // 칩은 이제 서버 스냅샷을 렌더하는 순수 컴포넌트지만, ErrorBoundary는
        // 그대로 둔다 — 칩이 어떤 이유로든 throw해도 헤더 셸은 살아남아야 한다
        // (SSR 실패 모드와 같은 계약).
        const consoleSpy = vi
            .spyOn(console, 'error')
            .mockImplementation(() => undefined);
        mockFearGreedChip.mockImplementation(() => {
            throw new Error('bars fetch failed');
        });

        // try/finally so a failed assertion still restores the spy and doesn't
        // leak the console.error mock into sibling tests.
        try {
            render(
                <SymbolLayoutHeader
                    symbol="aapl"
                    fearGreedSnapshot={null}
                    {...CRUMB_PROPS}
                />
            );

            expect(screen.queryByTestId('fear-greed-chip')).toBeNull();
            expect(
                screen.getByRole('navigation', { name: '이동 경로' })
            ).toBeDefined();
            expect(screen.getByText('(AAPL)')).toBeDefined();
            // ErrorBoundary가 에러를 잡으면 React가 console.error로 보고한다 —
            // 에러 경로가 실제로 실행됐음을 검증.
            expect(consoleSpy).toHaveBeenCalled();
        } finally {
            consoleSpy.mockRestore();
        }
    });

    // 모바일(sm 미만)은 [☆][알림][더보기] 셋, sm 이상은 [☆][알림][평단 칩][공유][분석 설정]. CSS(sm:hidden 등)는
    // jsdom에서 적용되지 않으므로 DOM 그룹핑과 반응형 클래스로 검증한다.
    it('sm 이상 클러스터[평단 칩][공유][분석 설정]는 모바일에서 숨고, 모바일은 그 자리에 더보기 메뉴 하나를 둔다', () => {
        render(
            <SymbolLayoutHeader
                symbol="aapl"
                fearGreedSnapshot={null}
                {...CRUMB_PROPS}
            />
        );

        const desktopCluster = screen.getByTestId('share-button').parentElement;
        expect(desktopCluster).not.toBeNull();
        expect(
            within(desktopCluster as HTMLElement).getByTestId('portfolio-chip')
        ).toBeInTheDocument();
        expect(
            within(desktopCluster as HTMLElement).getByTestId('settings-gear')
        ).toBeInTheDocument();
        expect((desktopCluster as HTMLElement).className.split(' ')).toEqual(
            expect.arrayContaining(['hidden', 'sm:flex'])
        );

        const more = screen.getByTestId('more-menu');
        expect(more).toHaveAttribute('data-ticker', 'AAPL');
        expect(more.parentElement?.className).toBe('sm:hidden');
        // ☆·더보기·데스크톱 클러스터는 같은 컨트롤 줄의 형제다.
        const controlRow = (desktopCluster as HTMLElement).parentElement;
        expect(more.parentElement?.parentElement).toBe(controlRow);
        expect(
            within(controlRow as HTMLElement).getByTestId('watchlist-toggle')
        ).toBeInTheDocument();
        // 알림 버튼도 같은 줄에, 대문자 심볼과 ☆와 같은 표시명으로 온다.
        const alertButton = within(controlRow as HTMLElement).getByTestId(
            'mail-alert-button'
        );
        expect(alertButton).toHaveAttribute('data-symbol', 'AAPL');
        expect(alertButton).toHaveAttribute(
            'data-name',
            String(mockToggleProps.last?.label)
        );
    });

    it('공포 탐욕 칩은 한 번만 그려지고 모바일에서는 이름 아래 둘째 줄(티커 옆)에 놓인다', () => {
        render(
            <SymbolLayoutHeader
                symbol="aapl"
                fearGreedSnapshot={null}
                {...CRUMB_PROPS}
            />
        );

        const chips = screen.getAllByTestId('fear-greed-chip');
        expect(chips).toHaveLength(1);
        const secondLine = chips[0].parentElement as HTMLElement;
        expect(secondLine.className).toContain('sm:contents');
        const ticker = within(secondLine).getByText('AAPL');
        expect(ticker.className).toContain('sm:hidden');
        expect(ticker).toHaveAttribute('translate', 'no');
        // 이름 블록은 모바일 세로 두 줄, sm 이상 한 줄이다.
        expect(secondLine.parentElement?.className).toContain('flex-col');
        expect(secondLine.parentElement?.className).toContain('sm:flex-row');
    });

    it.each([
        {
            name: '이름이 있으면 브레드크럼의 (AAPL)은 모바일에서 숨고 둘째 줄 티커가 하나 있다',
            info: { name: 'Apple Inc.', koreanName: '애플' },
            suffixHidden: true,
            secondLine: 1,
        },
        {
            name: '영문명이 티커뿐이고 한국어명이 없으면 (AAPL)이 늘 보이고 둘째 줄 티커는 없다',
            info: { name: 'AAPL', koreanName: undefined },
            suffixHidden: false,
            secondLine: 0,
        },
    ])(
        '티커는 폭과 무관하게 한 번만 보인다: $name',
        ({ info, suffixHidden, secondLine }) => {
            const original = vi.mocked(useAssetInfo).getMockImplementation();
            vi.mocked(useAssetInfo).mockImplementation(
                () =>
                    ({ ...info, fmpSymbol: 'AAPL' }) as ReturnType<
                        typeof useAssetInfo
                    >
            );
            try {
                render(
                    <SymbolLayoutHeader
                        symbol="aapl"
                        fearGreedSnapshot={null}
                        {...CRUMB_PROPS}
                    />
                );

                const suffix = screen.getByText('(AAPL)');
                expect(suffix.className.split(' ').includes('hidden')).toBe(
                    suffixHidden
                );
                expect(
                    screen.queryAllByText('AAPL', { exact: true })
                ).toHaveLength(secondLine);
            } finally {
                if (original)
                    vi.mocked(useAssetInfo).mockImplementation(original);
            }
        }
    );

    it('이름을 모르면(자산 정보 없음) 브레드크럼이 티커를 이름 자리에 그리므로 둘째 줄 티커를 두지 않는다', () => {
        vi.mocked(useAssetInfo).mockReturnValueOnce(null);
        render(
            <SymbolLayoutHeader
                symbol="aapl"
                fearGreedSnapshot={null}
                {...CRUMB_PROPS}
            />
        );

        expect(screen.queryByText('AAPL')).toBeNull();
        expect(screen.getByText('(AAPL)').className).not.toContain('hidden');
    });

    it('renders the premium gate modal when the context exposes one', () => {
        mockUseSymbolModel.mockReturnValue(
            symbolModelValue({
                gateModal: {
                    mode: 'auth',
                    provider: 'google',
                    access: 'member',
                },
            })
        );

        render(
            <SymbolLayoutHeader
                symbol="aapl"
                fearGreedSnapshot={null}
                {...CRUMB_PROPS}
            />
        );

        // 등급을 모달에 넘겨야 member 모델에서 API 키 안내가 빠진다.
        expect(screen.getByTestId('gate-modal')).toHaveAttribute(
            'data-access',
            'member'
        );
    });

    describe('모바일 헤더 축약(375px에서 종목명이 잘리던 문제)', () => {
        it('홈 마디 링크와 구분 슬래시는 모바일에서 감추고 sm 이상에서만 보인다', () => {
            render(
                <SymbolLayoutHeader
                    symbol="aapl"
                    fearGreedSnapshot={null}
                    {...CRUMB_PROPS}
                />
            );

            // 반응형 감춤은 마디(`<li>`)가 맡는다 — 안의 링크에 같은 클래스를 겹쳐 두지 않는다.
            const crumb = screen.getByText('시그렌즈').closest('li');
            expect(crumb?.className).toContain('hidden');
            expect(crumb?.className).toContain('sm:inline');
            expect(screen.getByText('시그렌즈').className).not.toContain(
                'hidden'
            );
            const slash = screen.getByText('/');
            expect(slash.className).toContain('hidden');
            expect(slash.className).toContain('sm:inline');
        });

        it('한국어명이 있으면 영문명(과 쉼표)만 모바일에서 감춘다', () => {
            render(
                <SymbolLayoutHeader
                    symbol="aapl"
                    fearGreedSnapshot={null}
                    {...CRUMB_PROPS}
                />
            );

            const english = screen.getByText('Apple Inc.');
            const hiddenWrapper = english.parentElement as HTMLElement;
            expect(hiddenWrapper.className).toContain('hidden');
            expect(hiddenWrapper.className).toContain('sm:inline');
            // 쉼표는 감춰지는 래퍼 안에 있다. 이름 뒤 `(AAPL)`도 모바일에서는 감춰 이름 줄이 "애플"만 남는다 —
            // 티커는 둘째 줄이 따로 보인다.
            expect(hiddenWrapper.textContent).toBe(', Apple Inc.');
            const korean = screen.getByText('애플');
            expect(korean.className).not.toContain('hidden');
            const tickerSuffix = screen.getByText('(AAPL)');
            expect(tickerSuffix.className).toContain('hidden');
            expect(tickerSuffix.className).toContain('sm:inline');
        });

        it('한국어명이 없으면 영문명이 곧 종목명이라 모바일에서도 보인다', () => {
            vi.mocked(useAssetInfo).mockReturnValueOnce({
                name: 'Apple Inc.',
                koreanName: undefined,
                fmpSymbol: 'AAPL',
            } as ReturnType<typeof useAssetInfo>);

            render(
                <SymbolLayoutHeader
                    symbol="aapl"
                    fearGreedSnapshot={null}
                    {...CRUMB_PROPS}
                />
            );

            const english = screen.getByText('Apple Inc.');
            expect(english.className).not.toContain('hidden');
            expect(english.parentElement?.className).not.toContain('hidden');
        });

        it('이름 span은 어느 폭에서든 한 줄 말줄임이고 sm 이상에서 글자만 커진다', () => {
            render(
                <SymbolLayoutHeader
                    symbol="aapl"
                    fearGreedSnapshot={null}
                    {...CRUMB_PROPS}
                />
            );

            const nameSpan = screen.getByText('(AAPL)')
                .parentElement as HTMLElement;
            const classes = nameSpan.className.split(' ');
            expect(classes).toEqual(
                expect.arrayContaining([
                    'block',
                    'truncate',
                    'text-base',
                    'leading-tight',
                    'sm:text-lg',
                ])
            );
            // 두 줄 줄바꿈은 이름 칸이 좁을 때 한 글자씩 꺾였다.
            expect(nameSpan.className).not.toContain('line-clamp');
        });

        it('전체 이름 텍스트는 한 줄 그대로다(데스크톱 표기 불변)', () => {
            render(
                <SymbolLayoutHeader
                    symbol="aapl"
                    fearGreedSnapshot={null}
                    {...CRUMB_PROPS}
                />
            );

            const nameSpan = screen.getByText('(AAPL)').parentElement;
            expect(nameSpan?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
                '애플, Apple Inc. (AAPL)'
            );
        });
    });

    it('omits the company-name segment when the name is just the ticker', () => {
        // Unseeded symbols come back with name === ticker. Rendering
        // "AAPL, AAPL (AAPL)" would be nonsense, so the breadcrumb drops the
        // company segment and separates the Korean name with a space instead
        // of a comma.
        vi.mocked(useAssetInfo).mockReturnValueOnce({
            name: 'AAPL',
            koreanName: '애플',
            fmpSymbol: 'AAPL',
        } as ReturnType<typeof useAssetInfo>);

        render(
            <SymbolLayoutHeader
                symbol="aapl"
                fearGreedSnapshot={null}
                {...CRUMB_PROPS}
            />
        );

        expect(screen.getByText('(AAPL)')).toBeInTheDocument();
        expect(screen.getByText(/애플/)).toBeInTheDocument();
        // The Korean name must not be followed by a comma when no company
        // name segment follows it.
        expect(screen.queryByText(/애플,/)).not.toBeInTheDocument();
    });

    /**
     * 프로덕션 빌드 실증에서 잡힌 결함이다. `buildDisplayName`은 국내 종목에서 영문
     * 법인명을 빼도록 고쳤는데 이 헤더는 이름을 직접 조립해서, 같은 페이지의
     * `<title>`·description은 `삼성전자 (005930.KS)`인데 화면 상단만
     * `삼성전자, Samsung Electronics Co., Ltd. (005930.KS)`로 나갔다.
     */
    it('국내 상장 종목은 영문 법인명을 붙이지 않는다', () => {
        vi.mocked(useAssetInfo).mockReturnValueOnce({
            name: 'Samsung Electronics Co., Ltd.',
            koreanName: '삼성전자',
        } as ReturnType<typeof useAssetInfo>);

        render(
            <SymbolLayoutHeader
                symbol="005930.KS"
                fearGreedSnapshot={null}
                {...CRUMB_PROPS}
            />
        );

        expect(screen.getByText('(005930.KS)')).toBeInTheDocument();
        expect(screen.getByText(/삼성전자/)).toBeInTheDocument();
        expect(
            screen.queryByText(/Samsung Electronics/)
        ).not.toBeInTheDocument();
        // 영문명이 빠지면 쉼표도 빠져야 한다.
        expect(screen.queryByText(/삼성전자,/)).not.toBeInTheDocument();
    });

    it('종목 마스터 시드처럼 name과 koreanName이 같으면 한 번만 쓴다', () => {
        // 시드는 영문명을 주지 않아 `name`에 한글명을 넣는다 — 방문 전 종목이 이 상태다.
        vi.mocked(useAssetInfo).mockReturnValueOnce({
            name: '애플',
            koreanName: '애플',
        } as ReturnType<typeof useAssetInfo>);

        render(
            <SymbolLayoutHeader
                symbol="aapl"
                fearGreedSnapshot={null}
                {...CRUMB_PROPS}
            />
        );

        expect(screen.queryByText(/애플,/)).not.toBeInTheDocument();
    });

    /**
     * `shouldShowEnglishName`이 막는 회귀다. name이 빈 문자열인 종목(시세만 있고
     * 이름이 없는 크립토 등)에서 옛 `hasCompanyName`은 `name !== ''` 가드가 없어
     * true가 됐고, 그 결과 헤더가 `애플, (AAPL)`처럼 빈 span과 낙오된 쉼표를 렌더했다.
     */
    it('name이 빈 문자열이면 회사명 세그먼트도 쉼표도 렌더하지 않는다', () => {
        vi.mocked(useAssetInfo).mockReturnValueOnce({
            name: '',
            koreanName: '애플',
        } as ReturnType<typeof useAssetInfo>);

        render(
            <SymbolLayoutHeader
                symbol="aapl"
                fearGreedSnapshot={null}
                {...CRUMB_PROPS}
            />
        );

        expect(screen.getByText('(AAPL)')).toBeInTheDocument();
        expect(screen.getByText(/애플/)).toBeInTheDocument();
        expect(screen.queryByText(/애플,/)).not.toBeInTheDocument();
    });
});

/**
 * 브레드크럼 이름은 같은 페이지의 `<title>`(= `buildDisplayName`)과 **같은 것을
 * 말해야 한다.** 이 스위트의 다른 이름 테스트는 전부 전역 ko 프로바이더로
 * 렌더되므로 이 계열을 구조적으로 볼 수 없다.
 */
describe('SymbolLayoutHeader — 로케일별 이름', () => {
    it.each(['en', 'ja', 'zh'] as const)(
        '%s: 영문명이 있으면 한국어명을 쓰지 않는다',
        locale => {
            vi.mocked(useAssetInfo).mockReturnValueOnce({
                name: 'Apple Inc.',
                koreanName: '애플',
                fmpSymbol: 'AAPL',
            } as ReturnType<typeof useAssetInfo>);

            renderWithIntl(
                <SymbolLayoutHeader
                    symbol="aapl"
                    fearGreedSnapshot={null}
                    {...CRUMB_PROPS}
                />,
                { locale }
            );

            expect(screen.getByText(/Apple Inc\./)).toBeInTheDocument();
            expect(screen.queryByText(/애플/)).not.toBeInTheDocument();
        }
    );

    /**
     * 국내 종목 다수가 영문명이 비어 있다. 그때까지 티커만 남기면
     * `buildDisplayName`(`삼성전자 (005930.KS)`)과 헤더가 어긋난다.
     */
    it('en: 영문명이 없으면 한국어명으로 떨어진다', () => {
        vi.mocked(useAssetInfo).mockReturnValueOnce({
            name: '',
            koreanName: '삼성전자',
            fmpSymbol: '005930.KS',
        } as ReturnType<typeof useAssetInfo>);

        renderWithIntl(
            <SymbolLayoutHeader
                symbol="005930.KS"
                fearGreedSnapshot={null}
                {...CRUMB_PROPS}
            />,
            {
                locale: 'en',
            }
        );

        expect(screen.getByText(/삼성전자/)).toBeInTheDocument();
    });

    describe('관심종목 ☆ 토글', () => {
        it('컨트롤 줄 맨 앞에 심볼·표시명·symbol_header 소스로 렌더되고, 토스트·코치 마크를 켠다', () => {
            mockUseSymbolModel.mockReturnValue(symbolModelValue());
            renderWithIntl(
                <SymbolLayoutHeader
                    symbol="aapl"
                    fearGreedSnapshot={null}
                    {...CRUMB_PROPS}
                />
            );
            const toggle = screen.getByTestId('watchlist-toggle');
            const chip = screen.getByTestId('portfolio-chip');
            const more = screen.getByTestId('more-menu');
            // ☆는 두 배치(데스크톱 평단 칩 앞, 모바일 더보기 앞)에서 같은 자리라 한 번만 그린다.
            for (const later of [chip, more]) {
                expect(
                    toggle.compareDocumentPosition(later) &
                        Node.DOCUMENT_POSITION_FOLLOWING
                ).toBeTruthy();
            }
            expect(toggle.parentElement?.firstElementChild).toBe(toggle);
            expect(screen.getAllByTestId('watchlist-toggle')).toHaveLength(1);
            expect(mockToggleProps.last).toEqual(
                expect.objectContaining({
                    symbol: 'AAPL',
                    label: '애플',
                    source: 'symbol_header',
                    successToast: true,
                    showCoachMark: true,
                })
            );
        });

        it.each([
            {
                name: 'en 로케일: 한·영 이름이 모두 있으면 영문명',
                info: { name: 'Apple Inc.', koreanName: '애플' },
                locale: 'en' as const,
                expected: 'Apple Inc.',
            },
            {
                name: '한국어명이 없으면 영문명',
                info: { name: 'Apple Inc.', koreanName: null },
                locale: 'ko' as const,
                expected: 'Apple Inc.',
            },
        ])('$name', ({ info, locale, expected }) => {
            mockUseSymbolModel.mockReturnValue(symbolModelValue());
            vi.mocked(useAssetInfo).mockReturnValueOnce({
                ...info,
                fmpSymbol: 'AAPL',
            } as unknown as ReturnType<typeof useAssetInfo>);
            renderWithIntl(
                <SymbolLayoutHeader
                    symbol="aapl"
                    fearGreedSnapshot={null}
                    {...CRUMB_PROPS}
                />,
                { locale }
            );
            expect(mockToggleProps.last).toEqual(
                expect.objectContaining({ label: expected })
            );
        });

        it('이름이 모두 없으면 티커', () => {
            mockUseSymbolModel.mockReturnValue(symbolModelValue());
            vi.mocked(useAssetInfo).mockReturnValueOnce(
                null as unknown as ReturnType<typeof useAssetInfo>
            );
            renderWithIntl(
                <SymbolLayoutHeader
                    symbol="aapl"
                    fearGreedSnapshot={null}
                    {...CRUMB_PROPS}
                />
            );
            expect(mockToggleProps.last).toEqual(
                expect.objectContaining({ label: 'AAPL' })
            );
        });
    });
});
