import type { UseQueryResult } from '@tanstack/react-query';
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockViewport } from '@/__tests__/utils/mockViewport';
import { useCurrentUser } from '@/entities/auth/hooks/useCurrentUser';
import { usePortfolioHoldings } from '@/entities/portfolio/hooks/usePortfolioHoldings';
import type { PortfolioHoldingView } from '@/entities/portfolio/model';
import { PortfolioChipMounted } from '@/features/portfolio-holding/ui/PortfolioChipMounted';
import type { AuthUserRecord } from '@/shared/lib/auth/types';
import { koMessage } from '@/shared/test-utils/koMessage';

vi.mock('@/entities/auth/hooks/useCurrentUser');
vi.mock('@/entities/portfolio/hooks/usePortfolioHoldings');

const mockUseCurrentUser = vi.mocked(useCurrentUser);
const mockUsePortfolioHoldings = vi.mocked(usePortfolioHoldings);

type CurrentUserResult = UseQueryResult<AuthUserRecord | null>;
type Holdings = ReturnType<typeof usePortfolioHoldings>;

const USER = {
    id: 'u-1',
    email: 'me@example.com',
    name: null,
    avatarUrl: null,
    tier: 'free',
    emailVerified: true,
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-01'),
} as unknown as AuthUserRecord;

const AAPL_HOLDING: PortfolioHoldingView = {
    symbol: 'AAPL',
    companyName: 'Apple Inc.',
    fmpSymbol: 'AAPL',
    quantity: '10.00000000',
    averagePrice: '150.50000000',
    updatedAt: '2026-01-02T00:00:00.000Z',
};

const KR_HOLDING: PortfolioHoldingView = {
    symbol: '005930.KS',
    companyName: '삼성전자',
    fmpSymbol: null,
    quantity: '10.00000000',
    averagePrice: '274500.00000000',
    updatedAt: '2026-01-02T00:00:00.000Z',
};

function setCurrentUser(data: AuthUserRecord | null | undefined) {
    mockUseCurrentUser.mockReturnValue({
        data,
    } as unknown as CurrentUserResult);
}

function setHoldings(overrides: Partial<Holdings>) {
    const base: Holdings = {
        holdings: [],
        hasData: true,
        isHydrated: true,
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
        save: {
            mutateAsync: vi.fn(),
            isPending: false,
        } as unknown as Holdings['save'],
        remove: {
            mutateAsync: vi.fn(),
            isPending: false,
        } as unknown as Holdings['remove'],
    };
    const merged = { ...base, ...overrides };
    mockUsePortfolioHoldings.mockReturnValue(merged);
    return merged;
}

describe('PortfolioChipMounted / PortfolioChip', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockViewport(false);
        setHoldings({ holdings: [] });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('renders nothing while the login check is in flight (data undefined)', () => {
        setCurrentUser(undefined);
        const { container } = render(<PortfolioChipMounted symbol="AAPL" />);
        expect(container).toBeEmptyDOMElement();
    });

    it('renders nothing for a guest (data null)', () => {
        setCurrentUser(null);
        const { container } = render(<PortfolioChipMounted symbol="AAPL" />);
        expect(container).toBeEmptyDOMElement();
    });

    it('renders the "set" chip for a present user with no holding (resolved successfully)', () => {
        setCurrentUser(USER);
        setHoldings({ holdings: [], isLoading: false, isError: false });
        render(<PortfolioChipMounted symbol="AAPL" />);
        expect(
            screen.getByRole('button', { name: '평단 설정' })
        ).toBeInTheDocument();
    });

    it('renders a fixed-size loading placeholder (not the chip button) while the holdings query is loading for a logged-in user', () => {
        setCurrentUser(USER);
        setHoldings({ holdings: [], isLoading: true });
        const { container } = render(<PortfolioChipMounted symbol="AAPL" />);
        expect(container).not.toBeEmptyDOMElement();
        expect(
            screen.queryByRole('button', { name: '평단 설정' })
        ).not.toBeInTheDocument();
        const placeholder = container.querySelector('[aria-hidden="true"]');
        expect(placeholder).toBeInTheDocument();
        expect(placeholder).toHaveClass('animate-pulse');
    });

    it('renders nothing (not the false "설정" state) when the holdings query errors', () => {
        setCurrentUser(USER);
        setHoldings({ holdings: [], isLoading: false, isError: true });
        const { container } = render(<PortfolioChipMounted symbol="AAPL" />);
        expect(container).toBeEmptyDOMElement();
        expect(
            screen.queryByRole('button', { name: '평단 설정' })
        ).not.toBeInTheDocument();
    });

    it('renders the value chip when a holding exists', () => {
        setCurrentUser(USER);
        setHoldings({ holdings: [AAPL_HOLDING] });
        render(<PortfolioChipMounted symbol="AAPL" />);
        expect(
            screen.getByRole('button', { name: '평단 $150.5, 10주' })
        ).toBeInTheDocument();
    });

    it('renders the value chip in ₩ (not $) for a KR-equity holding', () => {
        setCurrentUser(USER);
        setHoldings({ holdings: [KR_HOLDING] });
        render(<PortfolioChipMounted symbol="005930.KS" />);
        expect(
            screen.getByRole('button', { name: '평단 ₩274500, 10주' })
        ).toBeInTheDocument();
        expect(
            screen.queryByRole('button', { name: /\$/ })
        ).not.toBeInTheDocument();
    });

    it('opens the popover, submits, calls save.mutateAsync and closes on ok', async () => {
        const user = userEvent.setup();
        setCurrentUser(USER);
        const { save } = setHoldings({ holdings: [] });
        (save.mutateAsync as ReturnType<typeof vi.fn>).mockResolvedValue({
            status: 'ok',
            holding: AAPL_HOLDING,
        });
        render(<PortfolioChipMounted symbol="AAPL" />);

        await user.click(screen.getByRole('button', { name: '평단 설정' }));
        // PortfolioChipPopover is next/dynamic(ssr:false)-loaded, so it mounts
        // asynchronously after the click — await its appearance instead of a
        // synchronous getByRole.
        expect(await screen.findByRole('dialog')).toBeInTheDocument();

        await user.type(screen.getByLabelText('수량'), '10');
        await user.type(screen.getByLabelText('평단'), '150.5');
        await user.click(screen.getByRole('button', { name: '저장' }));

        await waitFor(() => {
            expect(save.mutateAsync).toHaveBeenCalledWith({
                symbol: 'AAPL',
                quantity: '10',
                averagePrice: '150.5',
            });
        });
        await waitFor(() => {
            expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        });
    });

    it('strips a typed minus sign from quantity/averagePrice so a negative value can never be submitted', async () => {
        const user = userEvent.setup();
        setCurrentUser(USER);
        const { save } = setHoldings({ holdings: [] });
        (save.mutateAsync as ReturnType<typeof vi.fn>).mockResolvedValue({
            status: 'ok',
            holding: AAPL_HOLDING,
        });
        render(<PortfolioChipMounted symbol="AAPL" />);

        await user.click(screen.getByRole('button', { name: '평단 설정' }));
        expect(await screen.findByRole('dialog')).toBeInTheDocument();

        await user.type(screen.getByLabelText('수량'), '-10');
        await user.type(screen.getByLabelText('평단'), '-150.5');

        expect(screen.getByLabelText('수량')).toHaveValue('10');
        expect(screen.getByLabelText('평단')).toHaveValue('150.5');

        await user.click(screen.getByRole('button', { name: '저장' }));

        await waitFor(() => {
            expect(save.mutateAsync).toHaveBeenCalledWith({
                symbol: 'AAPL',
                quantity: '10',
                averagePrice: '150.5',
            });
        });
    });

    it('surfaces the error message when the save mutation returns an error result', async () => {
        const user = userEvent.setup();
        setCurrentUser(USER);
        const { save } = setHoldings({ holdings: [] });
        (save.mutateAsync as ReturnType<typeof vi.fn>).mockResolvedValue({
            status: 'error',
            code: 'invalid_quantity',
            message: '수량은 0보다 커야 해요.',
        });
        render(<PortfolioChipMounted symbol="AAPL" />);

        await user.click(screen.getByRole('button', { name: '평단 설정' }));
        await user.type(await screen.findByLabelText('수량'), '0');
        await user.type(screen.getByLabelText('평단'), '150.5');
        await user.click(screen.getByRole('button', { name: '저장' }));

        expect(
            await screen.findByText('수량은 0보다 커야 해요.')
        ).toBeInTheDocument();
        // dialog stays open on error
        expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    it('pre-fills quantity/averagePrice from the existing holding when editing', async () => {
        const user = userEvent.setup();
        setCurrentUser(USER);
        setHoldings({ holdings: [AAPL_HOLDING] });
        render(<PortfolioChipMounted symbol="AAPL" />);

        await user.click(
            screen.getByRole('button', { name: '평단 $150.5, 10주' })
        );

        expect(await screen.findByLabelText('수량')).toHaveValue('10');
        expect(screen.getByLabelText('평단')).toHaveValue('150.5');
    });

    it('handles save.mutateAsync throwing: surfaces a generic error and keeps the dialog usable', async () => {
        const user = userEvent.setup();
        setCurrentUser(USER);
        const { save } = setHoldings({ holdings: [] });
        (save.mutateAsync as ReturnType<typeof vi.fn>).mockRejectedValue(
            new Error('network down')
        );
        render(<PortfolioChipMounted symbol="AAPL" />);

        await user.click(screen.getByRole('button', { name: '평단 설정' }));
        await user.type(await screen.findByLabelText('수량'), '10');
        await user.type(screen.getByLabelText('평단'), '150.5');
        await user.click(screen.getByRole('button', { name: '저장' }));

        expect(
            await screen.findByText(
                koMessage(
                    'features.portfolio-holding.PortfolioChipPopover.ea9c99'
                )
            )
        ).toBeInTheDocument();
        // Dialog stays open and the save button resets (not stuck submitting).
        expect(screen.getByRole('dialog')).toBeInTheDocument();
        expect(
            screen.getByRole('button', { name: '저장' })
        ).not.toHaveAttribute('aria-disabled');
    });

    it('closes the popover on Escape', async () => {
        const user = userEvent.setup();
        setCurrentUser(USER);
        setHoldings({ holdings: [] });
        render(<PortfolioChipMounted symbol="AAPL" />);

        await user.click(screen.getByRole('button', { name: '평단 설정' }));
        expect(await screen.findByRole('dialog')).toBeInTheDocument();

        await user.keyboard('{Escape}');
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('surfaces a storage_unavailable error with no field focus (fieldForErrorCode default branch)', async () => {
        const user = userEvent.setup();
        setCurrentUser(USER);
        const { save } = setHoldings({ holdings: [] });
        (save.mutateAsync as ReturnType<typeof vi.fn>).mockResolvedValue({
            status: 'error',
            code: 'storage_unavailable',
            message: '저장에 실패했어요. 잠시 후 다시 시도해 주세요.',
        });
        render(<PortfolioChipMounted symbol="AAPL" />);

        await user.click(screen.getByRole('button', { name: '평단 설정' }));
        await user.type(await screen.findByLabelText('수량'), '10');
        await user.type(screen.getByLabelText('평단'), '150.5');
        await user.click(screen.getByRole('button', { name: '저장' }));

        expect(
            await screen.findByText(
                '저장에 실패했어요. 잠시 후 다시 시도해 주세요.'
            )
        ).toBeInTheDocument();
        // No dedicated field for this code — neither input should receive focus.
        expect(screen.getByLabelText('수량')).not.toHaveFocus();
        expect(screen.getByLabelText('평단')).not.toHaveFocus();
    });

    it('moves focus to the averagePrice field on an invalid_price error', async () => {
        const user = userEvent.setup();
        setCurrentUser(USER);
        const { save } = setHoldings({ holdings: [] });
        (save.mutateAsync as ReturnType<typeof vi.fn>).mockResolvedValue({
            status: 'error',
            code: 'invalid_price',
            message: '0보다 큰 평균 단가를 입력해 주세요 (소수점 8자리까지).',
        });
        render(<PortfolioChipMounted symbol="AAPL" />);

        await user.click(screen.getByRole('button', { name: '평단 설정' }));
        await user.type(await screen.findByLabelText('수량'), '10');
        await user.type(screen.getByLabelText('평단'), '0');
        await user.click(screen.getByRole('button', { name: '저장' }));

        expect(
            await screen.findByText(
                '0보다 큰 평균 단가를 입력해 주세요 (소수점 8자리까지).'
            )
        ).toBeInTheDocument();
        expect(screen.getByLabelText('평단')).toHaveFocus();
    });

    // PortfolioChip owns the useIsMobileViewport() read and passes it down
    // (see PortfolioChip.tsx JSDoc). This exercises the mobile branch end to
    // end; the rest of the file runs on the desktop viewport.
    it('모바일 뷰포트에서 열어도 포커스 트랩이 다이얼로그 안에 포커스를 두고, 정상적으로 입력할 수 있다', async () => {
        mockViewport(true);
        const user = userEvent.setup();
        setCurrentUser(USER);
        setHoldings({ holdings: [] });
        render(<PortfolioChipMounted symbol="AAPL" />);

        await user.click(screen.getByRole('button', { name: '평단 설정' }));
        const dialog = await screen.findByRole('dialog');

        expect(document.activeElement).not.toBe(document.body);
        expect(dialog.contains(document.activeElement)).toBe(true);

        await user.type(await screen.findByLabelText('수량'), '10');
        expect(screen.getByLabelText('수량')).toHaveValue('10');
    });

    // 모바일 백드롭이 칩까지 덮는다. 칩 자리를 탭하면 각 이벤트는 그 순간 맨 위 요소로 간다
    // (jsdom엔 hit test가 없어 직접 고른다). 백드롭이 pointerdown에서 사라지면 click이 칩으로 가
    // 팝오버가 다시 열리던 경합을 고정한다.
    it('모바일에서 칩 자리의 백드롭을 탭하면 닫히고 다시 열리지 않는다', async () => {
        mockViewport(true);
        const user = userEvent.setup();
        setCurrentUser(USER);
        setHoldings({ holdings: [] });
        render(<PortfolioChipMounted symbol="AAPL" />);
        const chip = screen.getByRole('button', { name: '평단 설정' });
        await user.click(chip);
        await screen.findByRole('dialog');

        const topAtChip = () =>
            document.querySelector<HTMLElement>(
                '[data-testid="popover-backdrop"]'
            ) ?? chip;
        act(() => {
            fireEvent.pointerDown(topAtChip());
        });
        act(() => {
            fireEvent.click(topAtChip(), { detail: 1 });
        });

        expect(screen.queryByRole('dialog')).toBeNull();
        expect(chip).toHaveAttribute('aria-expanded', 'false');
    });

    describe('제어형(renderTrigger={false}, 모바일 더보기 메뉴가 연다)', () => {
        it('칩 없이 open 값대로만 패널을 그린다', async () => {
            setCurrentUser(USER);
            setHoldings({ holdings: [AAPL_HOLDING] });
            const { rerender } = render(
                <PortfolioChipMounted
                    symbol="AAPL"
                    renderTrigger={false}
                    open={false}
                    onOpenChange={vi.fn()}
                />
            );
            expect(screen.queryByRole('button', { name: /^평단/ })).toBeNull();
            expect(screen.queryByRole('dialog')).toBeNull();

            rerender(
                <PortfolioChipMounted
                    symbol="AAPL"
                    renderTrigger={false}
                    open
                    onOpenChange={vi.fn()}
                />
            );
            expect(
                await screen.findByRole('dialog', { name: 'AAPL 평단 설정' })
            ).toBeInTheDocument();
        });

        it('보유를 읽는 동안에는 자리표시자도 그리지 않는다(자리를 잡을 칩이 없다)', () => {
            setCurrentUser(USER);
            setHoldings({ holdings: [], isLoading: true });
            const { container } = render(
                <PortfolioChipMounted
                    symbol="AAPL"
                    renderTrigger={false}
                    open={false}
                    onOpenChange={vi.fn()}
                />
            );
            expect(container).toBeEmptyDOMElement();
        });

        it('Esc는 내부 상태 대신 onOpenChange(false)를 부른다', async () => {
            const user = userEvent.setup();
            setCurrentUser(USER);
            setHoldings({ holdings: [] });
            const onOpenChange = vi.fn();
            render(
                <PortfolioChipMounted
                    symbol="AAPL"
                    renderTrigger={false}
                    open
                    onOpenChange={onOpenChange}
                />
            );
            await screen.findByRole('dialog');

            await user.keyboard('{Escape}');

            expect(onOpenChange).toHaveBeenCalledWith(false);
        });
    });

    it('보유가 있으면 고른 고스트 칩(틴트 면 + 굵게), 없으면 꺼진 고스트 칩으로 상태를 칩 모양에 싣는다', () => {
        setCurrentUser(USER);
        setHoldings({ holdings: [AAPL_HOLDING] });
        const { unmount } = render(<PortfolioChipMounted symbol="AAPL" />);
        const on = screen.getByRole('button', { name: /^평단 \$/ });
        expect(on).toHaveClass('bg-primary-500/15', 'font-semibold');
        expect(on).not.toHaveClass('border');
        unmount();

        setHoldings({ holdings: [] });
        render(<PortfolioChipMounted symbol="AAPL" />);
        const idle = screen.getByRole('button', { name: '평단 설정' });
        expect(idle).not.toHaveClass('border');
        expect(idle).not.toHaveClass('bg-primary-500/15');
        expect(idle).toHaveClass('hover:bg-secondary-700/50');
    });
});
