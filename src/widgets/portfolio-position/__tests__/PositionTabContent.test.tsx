import type { UseQueryResult } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { useCurrentUser } from '@/entities/auth/hooks/useCurrentUser';
import type { PortfolioHoldingView } from '@/entities/portfolio/model';
import {
    SymbolBottomAdProvider,
    useSymbolBottomAdSuppressed,
} from '@/features/ad-slot/model/SymbolBottomAdContext';
import { useSymbolHolding } from '@/features/portfolio-holding/hooks/useSymbolHolding';
import type { AuthUserRecord } from '@/shared/lib/auth/types';
import { MODULE_LOAD_TIMEOUT_MS } from '@/shared/test-utils/testTimeouts';
import { PositionTabContent } from '../ui/PositionTabContent';

const { mockUseHydrated } = vi.hoisted(() => ({
    mockUseHydrated: vi.fn(),
}));

vi.mock('@/shared/hooks/useHydrated', () => ({
    useHydrated: () => mockUseHydrated(),
}));
vi.mock('@/entities/auth/hooks/useCurrentUser');
// PositionTabMemberContent (lazy, next/dynamic ssr:false) is the ONLY place
// useSymbolHolding lives — mocking the hook module lets guest-path tests
// assert the holdings query is never fired (chunk never mounted).
vi.mock('@/features/portfolio-holding/hooks/useSymbolHolding');

const mockUseCurrentUser = vi.mocked(useCurrentUser);
const mockUseSymbolHolding = vi.mocked(useSymbolHolding);

type CurrentUserResult = UseQueryResult<AuthUserRecord | null>;

const USER = {
    id: 'u-1',
    email: 'me@example.com',
} as unknown as AuthUserRecord;

const AAPL_HOLDING: PortfolioHoldingView = {
    symbol: 'AAPL',
    companyName: 'Apple Inc.',
    fmpSymbol: 'AAPL',
    quantity: '10',
    averagePrice: '150',
    updatedAt: '2026-01-02T00:00:00.000Z',
};

function setCurrentUser(
    data: AuthUserRecord | null | undefined,
    isLoading = false
) {
    mockUseCurrentUser.mockReturnValue({
        data,
        isLoading,
    } as unknown as CurrentUserResult);
}

describe('PositionTabContent', () => {
    // `PositionCta`가 `PositionBuilding`을 `next/dynamic`으로 늦게 불러온다. 첫 적재를 본문의
    // `findByTestId`(기본 1초)가 치르면 병렬 전체 실행의 부하에서 1초를 넘겨 실패한다. 적재는 여기서
    // 한 번 끝내고, 본문은 이미 적재된 모듈의 렌더만 기다린다(testTimeouts.ts).
    beforeAll(async () => {
        await import('../ui/PositionBuilding');
    }, MODULE_LOAD_TIMEOUT_MS);

    beforeEach(() => {
        vi.clearAllMocks();
        mockUseSymbolHolding.mockReturnValue({
            holding: null,
            isHydrated: true,
            isLoading: false,
            isError: false,
            save: { mutateAsync: vi.fn() } as unknown as ReturnType<
                typeof useSymbolHolding
            >['save'],
        });
    });

    it('renders nothing before hydration (avoids SSR/CSR login-state mismatch)', () => {
        mockUseHydrated.mockReturnValue(false);
        setCurrentUser(undefined);
        const { container } = render(
            <PositionTabContent
                symbol="AAPL"
                low52w={100}
                high52w={200}
                lastClose={180}
            />
        );
        expect(container).toBeEmptyDOMElement();
        expect(mockUseSymbolHolding).not.toHaveBeenCalled();
    });

    it('shows a fixed-size skeleton while the login check is in flight', () => {
        mockUseHydrated.mockReturnValue(true);
        setCurrentUser(undefined, true);
        render(
            <PositionTabContent
                symbol="AAPL"
                low52w={100}
                high52w={200}
                lastClose={180}
            />
        );
        expect(screen.getByTestId('position-auth-loading')).toBeInTheDocument();
        expect(mockUseSymbolHolding).not.toHaveBeenCalled();
    });

    it('renders the CTA for a guest (data null) WITHOUT downloading the member chunk or firing the holdings query', () => {
        mockUseHydrated.mockReturnValue(true);
        setCurrentUser(null);
        render(
            <PositionTabContent
                symbol="AAPL"
                low52w={100}
                high52w={200}
                lastClose={180}
            />
        );
        expect(screen.getByTestId('position-cta')).toBeInTheDocument();
        expect(mockUseSymbolHolding).not.toHaveBeenCalled();
    });

    it('draws the current-price-only building inside the guest CTA (lastClose + volumeByBand threaded through)', async () => {
        mockUseHydrated.mockReturnValue(true);
        setCurrentUser(null);
        render(
            <PositionTabContent
                symbol="AAPL"
                low52w={100}
                high52w={200}
                lastClose={180}
                volumeByBand={[10, 20, 30, 25, 15]}
            />
        );
        const building = await screen.findByTestId('position-building');
        expect(screen.getByTestId('position-cta')).toContainElement(building);
        expect(screen.queryByTestId('avg-marker')).not.toBeInTheDocument();
        expect(screen.getByTestId('floor-volume-readout')).toBeInTheDocument();
        expect(mockUseSymbolHolding).not.toHaveBeenCalled();
    });

    it('also draws it for a member with no holding on this symbol', async () => {
        mockUseHydrated.mockReturnValue(true);
        setCurrentUser(USER);
        // beforeEach 기본값: holding null.
        render(
            <PositionTabContent
                symbol="AAPL"
                low52w={100}
                high52w={200}
                lastClose={180}
            />
        );
        const building = await screen.findByTestId('position-building');
        expect(screen.getByTestId('position-cta')).toContainElement(building);
        expect(screen.queryByTestId('avg-marker')).not.toBeInTheDocument();
    });

    it('renders the range as neutral context text inside the guest CTA', () => {
        mockUseHydrated.mockReturnValue(true);
        setCurrentUser(null);
        render(
            <PositionTabContent
                symbol="AAPL"
                low52w={100}
                high52w={200}
                lastClose={180}
            />
        );
        expect(screen.getByTestId('position-cta-range')).toBeInTheDocument();
    });

    it('omits the range line in the guest CTA when the server-side range failed to resolve', () => {
        mockUseHydrated.mockReturnValue(true);
        setCurrentUser(null);
        render(
            <PositionTabContent
                symbol="AAPL"
                low52w={null}
                high52w={null}
                lastClose={null}
            />
        );
        expect(
            screen.queryByTestId('position-cta-range')
        ).not.toBeInTheDocument();
    });

    it('mounts the lazy member content (and fires the holdings query) for a resolved, present member', async () => {
        mockUseHydrated.mockReturnValue(true);
        setCurrentUser(USER);
        mockUseSymbolHolding.mockReturnValue({
            holding: AAPL_HOLDING,
            isHydrated: true,
            isLoading: false,
            isError: false,
            save: { mutateAsync: vi.fn() } as unknown as ReturnType<
                typeof useSymbolHolding
            >['save'],
        });
        render(
            <PositionTabContent
                symbol="AAPL"
                low52w={100}
                high52w={200}
                lastClose={180}
            />
        );
        // PositionTabMemberContent is next/dynamic(ssr:false)-loaded — it mounts
        // asynchronously, so assert via findBy* rather than a synchronous query.
        expect(
            await screen.findByTestId('position-member-content')
        ).toBeInTheDocument();
        expect(mockUseSymbolHolding).toHaveBeenCalledWith('AAPL');
    });

    // Only the two endpoints (page.tsx → computeVolumeByBand, PositionBuilding
    // itself) had coverage for the floor-hover feature — this closes the gap
    // by threading a real, non-null volumeByBand through the FULL client chain
    // (PositionTabContent → lazy PositionTabMemberContent → PositionBuilding)
    // and proving a floor actually activates end-to-end, not just that the
    // prop is passed down untouched.
    it('threads a non-null volumeByBand through PositionTabMemberContent into PositionBuilding, activating floor hover end-to-end', async () => {
        mockUseHydrated.mockReturnValue(true);
        setCurrentUser(USER);
        mockUseSymbolHolding.mockReturnValue({
            holding: AAPL_HOLDING,
            isHydrated: true,
            isLoading: false,
            isError: false,
            save: { mutateAsync: vi.fn() } as unknown as ReturnType<
                typeof useSymbolHolding
            >['save'],
        });
        const VOLUME_BY_BAND = [10, 20, 30, 25, 15];
        render(
            <PositionTabContent
                symbol="AAPL"
                low52w={100}
                high52w={200}
                lastClose={180}
                volumeByBand={VOLUME_BY_BAND}
            />
        );

        const building = await screen.findByTestId('position-building');
        const floors = within(building).getAllByTestId('building-floor');
        expect(floors).toHaveLength(5);

        // band index 0 → [100,120), 10% — proves volumeByBand[0] made it all
        // the way down the chain (not silently dropped by a component along the
        // way). The floor <g> itself carries no aria-label (visual-only, see
        // PositionBuilding's role="img" comment) — the hover-triggered floating
        // tooltip is where that band content actually surfaces.
        fireEvent.mouseEnter(floors[0]);
        const tooltip = await screen.findByTestId('floor-tooltip');
        expect(
            within(tooltip).getByText('$100~$120, 거주율 10%')
        ).toBeInTheDocument();
    });
});

describe('PositionTabContent — shared bottom ad', () => {
    function AdProbe() {
        return (
            <p data-testid="bottom-ad">
                {useSymbolBottomAdSuppressed() ? 'suppressed' : 'open'}
            </p>
        );
    }

    function renderWithProbe() {
        render(
            <SymbolBottomAdProvider>
                <PositionTabContent
                    symbol="AAPL"
                    low52w={100}
                    high52w={200}
                    lastClose={180}
                />
                <AdProbe />
            </SymbolBottomAdProvider>
        );
        return screen.getByTestId('bottom-ad');
    }

    beforeEach(() => {
        vi.clearAllMocks();
        mockUseHydrated.mockReturnValue(true);
    });

    it('suppresses the ad before hydration', () => {
        mockUseHydrated.mockReturnValue(false);
        setCurrentUser(null);
        expect(renderWithProbe()).toHaveTextContent('suppressed');
    });

    it('suppresses the ad while the login check is in flight', () => {
        setCurrentUser(undefined, true);
        expect(renderWithProbe()).toHaveTextContent('suppressed');
    });

    it('suppresses the ad for guests, who only see the CTA', () => {
        setCurrentUser(null);
        expect(renderWithProbe()).toHaveTextContent('suppressed');
    });
});
