// 관심종목 ★는 React Query(`useWatchlist`)를 쓴다 — 이 테스트의 관심사가 아니라 비운다.
vi.mock('@/features/watchlist/ui/WatchlistPillToggle', () => ({
    WatchlistPillToggle: () => null,
}));
vi.mock('@/features/watchlist/ui/WatchlistPillScope', () => ({
    WatchlistPillScope: ({
        children,
    }: {
        children: import('react').ReactNode;
    }) => children,
}));

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PremiumModelGateModal } from '@/features/premium-gate/ui/PremiumModelGateModal';
import type { GateMode } from '@/shared/lib/types';
import { koMessage } from '@/shared/test-utils/koMessage';
import { SymbolTabs } from '@/views/symbol/SymbolTabs';
import { PopularTickers } from '@/widgets/home/PopularTickers';

const mockPush = vi.fn();

vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: mockPush, prefetch: vi.fn() }),
    usePathname: () => '/AAPL',
    useSearchParams: () => new URLSearchParams(),
}));

vi.mock('next/link', () => ({
    default: ({
        href,
        children,
        ...props
    }: {
        href: string;
        children: React.ReactNode;
        [key: string]: unknown;
    }) => (
        <a href={href} {...props}>
            {children}
        </a>
    ),
}));

vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: vi.fn(() => ({ db: {}, sql: () => null })),
}));

vi.mock('@/shared/config/popular-tickers', () => ({
    // 목이 KR 카테고리를 갖지 않으므로 빈 집합이다 — `PopularTickers`가 한국
    // 탭을 만들지 않고, 이 파일들은 미국 그리드만 검증한다.
    KR_CATEGORY_IDS: new Set<string>(),
    TICKER_CATEGORIES: [
        {
            id: 'megacap',
            label: 'Mega Cap',
            items: [
                { symbol: 'AAPL', name: 'Apple' },
                { symbol: 'MSFT', name: 'Microsoft' },
                { symbol: 'GOOGL', name: 'Alphabet' },
            ],
        },
    ],
}));

vi.mock('@/shared/hooks/useEscapeKey', () => ({
    useEscapeKey: vi.fn(),
}));

vi.mock('@/shared/hooks/useFocusTrap', () => ({
    useFocusTrap: vi.fn(),
}));

// useAssetInfo returns a resolved equity asset so all us-equity tabs are rendered.
// (undefined = loading → shows placeholder div; null = unknown → shows us-equity tabs)
vi.mock('@/entities/ticker/hooks/useAssetInfo', () => ({
    useAssetInfo: vi.fn(() => ({ symbol: 'AAPL', name: 'Apple Inc.' })),
}));

describe('Journey: New User', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    describe('Step 1: Home -> Browse categories', () => {
        it('renders ticker categories on home page', () => {
            render(<PopularTickers labelledBy="popular-heading" />);
            expect(screen.getByText('Mega Cap')).toBeInTheDocument();
            expect(screen.getByText('AAPL')).toBeInTheDocument();
            expect(screen.getByText('MSFT')).toBeInTheDocument();
        });

        it('ticker links navigate to symbol pages', () => {
            render(<PopularTickers labelledBy="popular-heading" />);
            const aaplLink = screen.getByRole('link', { name: /AAPL/ });
            expect(aaplLink).toHaveAttribute('href', '/AAPL');
        });
    });

    describe('Step 2: Symbol page tab navigation', () => {
        it('renders all analysis tabs', () => {
            render(<SymbolTabs symbol="AAPL" />);
            expect(screen.getByText('차트')).toBeInTheDocument();
            expect(screen.getByText('뉴스')).toBeInTheDocument();
            // 펀더멘털·재무제표는 기업 칸, 수급·옵션·의회 거래는 수급 칸으로 묶인다.
            expect(
                screen.getByText(koMessage('shared.symbolTab.company'))
            ).toBeInTheDocument();
            expect(
                screen.getByText(koMessage('shared.symbolTab.flowGroup'))
            ).toBeInTheDocument();
            expect(
                screen.getByText(koMessage('shared.symbolTab.fearGreedShort'))
            ).toBeInTheDocument();
            expect(screen.getByText('종합')).toBeInTheDocument();
        });

        it('chart tab is active by default on symbol root', () => {
            render(<SymbolTabs symbol="AAPL" />);
            const chartLink = screen.getByText('차트');
            expect(chartLink).toHaveAttribute('aria-current', 'page');
        });
    });

    describe('Step 3: Premium gate -> Signup', () => {
        it('shows signup gate when unauthenticated user selects premium model', () => {
            render(
                <PremiumModelGateModal
                    mode={'auth' as GateMode}
                    onClose={vi.fn()}
                />
            );
            expect(
                screen.getByText(
                    koMessage(
                        'features.premium-gate.PremiumModelGateModal.2d4880'
                    )
                )
            ).toBeInTheDocument();
            const signupLink = screen.getByRole('link', {
                name: koMessage(
                    'features.premium-gate.PremiumModelGateModal.2b8afd'
                ),
            });
            // 가입을 마치면 보던 종목으로 돌아오도록 지금 경로를 `next`로 싣는다.
            expect(signupLink).toHaveAttribute('href', '/signup?next=%2FAAPL');
        });

        it('allows dismissing the gate modal', async () => {
            const onClose = vi.fn();
            render(
                <PremiumModelGateModal
                    mode={'auth' as GateMode}
                    onClose={onClose}
                />
            );
            const user = userEvent.setup();
            await user.click(screen.getByText('닫기'));
            expect(onClose).toHaveBeenCalled();
        });
    });
});
