import { render, screen } from '@testing-library/react';
import type { PortfolioHoldingView } from '@/entities/portfolio/model';
import {
    SymbolBottomAdProvider,
    useSymbolBottomAdSuppressed,
} from '@/features/ad-slot/model/SymbolBottomAdContext';
import { useSymbolHolding } from '@/features/portfolio-holding/hooks/useSymbolHolding';
import { koMessage } from '@/shared/test-utils/koMessage';
import { PositionTabMemberContent } from '../ui/PositionTabMemberContent';

vi.mock('@/features/portfolio-holding/hooks/useSymbolHolding');

const mockUseSymbolHolding = vi.mocked(useSymbolHolding);

const AAPL_HOLDING: PortfolioHoldingView = {
    symbol: 'AAPL',
    companyName: 'Apple Inc.',
    fmpSymbol: 'AAPL',
    quantity: '10',
    averagePrice: '150',
    updatedAt: '2026-01-02T00:00:00.000Z',
};

type HoldingResult = ReturnType<typeof useSymbolHolding>;

function setHolding(overrides: Partial<HoldingResult>) {
    const base: HoldingResult = {
        holding: null,
        isHydrated: true,
        isLoading: false,
        isError: false,
        save: { mutateAsync: vi.fn() } as unknown as HoldingResult['save'],
    };
    mockUseSymbolHolding.mockReturnValue({ ...base, ...overrides });
}

describe('PositionTabMemberContent', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('shows a loading skeleton while the holdings query is in flight', () => {
        setHolding({ isLoading: true });
        render(
            <PositionTabMemberContent
                symbol="AAPL"
                low52w={100}
                high52w={200}
                lastClose={180}
            />
        );
        expect(screen.getByTestId('position-loading')).toBeInTheDocument();
    });

    it('renders the building + card when a holding exists and the range is geometrically valid', () => {
        setHolding({ holding: AAPL_HOLDING });
        render(
            <PositionTabMemberContent
                symbol="AAPL"
                low52w={100}
                high52w={200}
                lastClose={180}
            />
        );
        expect(
            screen.getByTestId('position-member-content')
        ).toBeInTheDocument();
        expect(screen.getByTestId('position-building')).toBeInTheDocument();
        expect(
            screen.getByText(
                koMessage('widgets.portfolio-position.PositionCard.69d338')
            )
        ).toBeInTheDocument();
    });

    it('gives the building column an intrinsic width (not sm:w-1/2) so the readout card takes the remaining desktop space instead of leaving a dead gutter (audit finding #2)', () => {
        setHolding({ holding: AAPL_HOLDING });
        render(
            <PositionTabMemberContent
                symbol="AAPL"
                low52w={100}
                high52w={200}
                lastClose={180}
            />
        );
        const building = screen.getByTestId('position-building');
        expect(building.className).not.toContain('sm:w-1/2');
        expect(building.className).toContain('sm:shrink-0');
    });

    // Regression guard for the "building too small on desktop" fix. A prior version
    // used `sm:w-auto sm:max-w-[320px]`, but since the inner svg has no explicit
    // width/height attribute (only a percentage `w-full`), a flex row's
    // shrink-to-fit sizing for this wrapper collapsed to the SVG's UA-default
    // intrinsic size (300×150 CSS px) regardless of the max-w cap — empirically
    // verified against a running dev server. Explicit `w-*` (not `w-auto`+`max-w-*`)
    // sidesteps that by giving the flex item a definite width.
    it('sizes the building column with explicit desktop widths (sm/lg), not an auto-shrinking max-w cap', () => {
        setHolding({ holding: AAPL_HOLDING });
        render(
            <PositionTabMemberContent
                symbol="AAPL"
                low52w={100}
                high52w={200}
                lastClose={180}
            />
        );
        const building = screen.getByTestId('position-building');
        expect(building.className).toContain('sm:w-[340px]');
        expect(building.className).toContain('lg:w-[440px]');
        expect(building.className).not.toContain('sm:w-auto');
    });

    it('renders the CTA (not the building) when the member has no holding for this symbol', () => {
        setHolding({ holding: null });
        render(
            <PositionTabMemberContent
                symbol="AAPL"
                low52w={100}
                high52w={200}
                lastClose={180}
            />
        );
        expect(screen.getByTestId('position-cta')).toBeInTheDocument();
        expect(
            screen.queryByTestId('position-building')
        ).not.toBeInTheDocument();
    });

    it('degrades to the CTA (never throws) when the holdings query errors', () => {
        setHolding({ holding: null, isError: true });
        render(
            <PositionTabMemberContent
                symbol="AAPL"
                low52w={100}
                high52w={200}
                lastClose={180}
            />
        );
        expect(screen.getByTestId('position-cta')).toBeInTheDocument();
    });

    it('shows a "데이터 부족" note when the server-side price range failed to resolve', () => {
        setHolding({ holding: AAPL_HOLDING });
        render(
            <PositionTabMemberContent
                symbol="AAPL"
                low52w={null}
                high52w={null}
                lastClose={null}
            />
        );
        expect(
            screen.getByTestId('position-data-insufficient')
        ).toBeInTheDocument();
    });

    it('shows a "데이터 부족" note when computePosition returns null (e.g. high <= low)', () => {
        setHolding({
            holding: { ...AAPL_HOLDING, averagePrice: '150' },
        });
        render(
            <PositionTabMemberContent
                symbol="AAPL"
                low52w={200}
                high52w={100}
                lastClose={180}
            />
        );
        expect(
            screen.getByTestId('position-data-insufficient')
        ).toBeInTheDocument();
    });
});

/**
 * '내 위치' 탭은 보유 카드가 그려질 때만 레이아웃 공통 하단 광고를 허용한다. 나머지 화면(로딩, 보유 없음
 * 안내, 데이터 부족)은 템플릿 문장뿐이라 AdSense가 광고를 금지하는 "내용 없는 화면"이다.
 */
describe('PositionTabMemberContent — shared bottom ad', () => {
    function AdProbe() {
        return (
            <p data-testid="bottom-ad">
                {useSymbolBottomAdSuppressed() ? 'suppressed' : 'open'}
            </p>
        );
    }

    function renderWithProbe(lastClose: number | null = 180) {
        render(
            <SymbolBottomAdProvider>
                <PositionTabMemberContent
                    symbol="AAPL"
                    low52w={100}
                    high52w={200}
                    lastClose={lastClose}
                />
                <AdProbe />
            </SymbolBottomAdProvider>
        );
        return screen.getByTestId('bottom-ad');
    }

    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('keeps the ad when the holding card renders', () => {
        setHolding({ holding: AAPL_HOLDING });
        expect(renderWithProbe()).toHaveTextContent('open');
    });

    it.each([
        ['loading', { isLoading: true }],
        ['no holding', { holding: null }],
        ['lookup error', { holding: null, isError: true }],
    ] as const)('suppresses the ad while %s', (_, overrides) => {
        setHolding(overrides);
        expect(renderWithProbe()).toHaveTextContent('suppressed');
    });

    it('suppresses the ad when the price range is missing', () => {
        setHolding({ holding: AAPL_HOLDING });
        expect(renderWithProbe(null)).toHaveTextContent('suppressed');
    });
});
