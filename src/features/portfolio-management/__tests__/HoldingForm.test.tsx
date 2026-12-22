import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PortfolioHoldingView } from '@/entities/portfolio/model';
import { HoldingForm } from '@/features/portfolio-management/ui/HoldingForm';
import { koMessage } from '@/shared/test-utils/koMessage';

// TickerAutocomplete pulls in useTickerSearch (react-query + a server action) which
// is unrelated to what this suite verifies (symbol selection wiring). Stub it with a
// plain uncontrolled input that "selects" on blur (mirrors picking a dropdown result),
// matching the real component's onSelect contract.
vi.mock('@/features/ticker-search/ui/TickerAutocomplete', () => ({
    TickerAutocomplete: ({
        onSelect,
    }: {
        onSelect?: (entry: { symbol: string; label: string }) => void;
    }) => (
        <input
            aria-label="종목 티커 검색"
            onBlur={e => {
                // label을 symbol과 다르게 둔다. 같게 하면 폼이 실수로 label을
                // 저장해도 테스트가 통과한다 — 실제로는 `삼성전자`가 종목 심볼로
                // 저장된다.
                if (e.target.value)
                    onSelect?.({
                        symbol: e.target.value,
                        label: `${e.target.value} 표시명`,
                    });
            }}
        />
    ),
}));

const HOLDING: PortfolioHoldingView = {
    symbol: 'AAPL',
    companyName: 'Apple Inc.',
    fmpSymbol: 'AAPL',
    quantity: '10.00000000',
    averagePrice: '150.50000000',
    updatedAt: '2026-01-02T00:00:00.000Z',
};

describe('HoldingForm', () => {
    it('add mode: submits symbol/quantity/averagePrice and clears the form on success', async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn().mockResolvedValue({
            status: 'ok',
            holding: HOLDING,
        });
        render(<HoldingForm onSubmit={onSubmit} />);

        await user.type(screen.getByLabelText('종목 티커 검색'), 'AAPL');
        await user.type(screen.getByLabelText('수량'), '10');
        await user.type(screen.getByLabelText('평단'), '150.5');
        await user.click(screen.getByRole('button', { name: '추가' }));

        await waitFor(() => {
            expect(onSubmit).toHaveBeenCalledWith({
                symbol: 'AAPL',
                quantity: '10',
                averagePrice: '150.5',
            });
        });

        // Form clears itself on success in add mode: symbol chip gone, autocomplete back.
        expect(
            await screen.findByLabelText('종목 티커 검색')
        ).toBeInTheDocument();
        expect(screen.getByLabelText('수량')).toHaveValue('');
        expect(screen.getByLabelText('평단')).toHaveValue('');
    });

    it('strips a typed minus sign from quantity/averagePrice so a negative value can never be submitted', async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn().mockResolvedValue({
            status: 'ok',
            holding: HOLDING,
        });
        render(<HoldingForm onSubmit={onSubmit} />);

        await user.type(screen.getByLabelText('종목 티커 검색'), 'AAPL');
        await user.type(screen.getByLabelText('수량'), '-10');
        await user.type(screen.getByLabelText('평단'), '-150.5');

        expect(screen.getByLabelText('수량')).toHaveValue('10');
        expect(screen.getByLabelText('평단')).toHaveValue('150.5');

        await user.click(screen.getByRole('button', { name: '추가' }));

        await waitFor(() => {
            expect(onSubmit).toHaveBeenCalledWith({
                symbol: 'AAPL',
                quantity: '10',
                averagePrice: '150.5',
            });
        });
    });

    it('add mode: the 변경 button clears the selected symbol and returns to the autocomplete', async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn();
        render(<HoldingForm onSubmit={onSubmit} />);

        await user.type(screen.getByLabelText('종목 티커 검색'), 'AAPL');
        await user.tab();

        // 칩은 자동완성이 넘긴 이름으로 `회사명 (티커)`를 그린다.
        expect(screen.getByText('AAPL 표시명 (AAPL)')).toBeInTheDocument();
        expect(
            screen.queryByLabelText('종목 티커 검색')
        ).not.toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: '변경' }));

        expect(
            screen.queryByText('AAPL 표시명 (AAPL)')
        ).not.toBeInTheDocument();
        expect(screen.getByLabelText('종목 티커 검색')).toHaveFocus();
    });

    it('add mode: 종목을 고르면 바로 수량 칸으로 포커스를 옮긴다', async () => {
        const user = userEvent.setup();
        render(<HoldingForm onSubmit={vi.fn()} />);

        await user.type(screen.getByLabelText('종목 티커 검색'), 'AAPL');
        await user.click(document.body);

        expect(screen.getByLabelText('수량')).toHaveFocus();
    });

    it('edit mode: shows the symbol as read-only text, pre-fills quantity/averagePrice, and calls onCancel on a successful submit', async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn().mockResolvedValue({
            status: 'ok',
            holding: HOLDING,
        });
        const onCancel = vi.fn();
        render(
            <HoldingForm
                initial={HOLDING}
                onSubmit={onSubmit}
                onCancel={onCancel}
            />
        );

        // Symbol renders as read-only text, not the autocomplete input.
        expect(screen.getByText('Apple Inc. (AAPL)')).toBeInTheDocument();
        expect(
            screen.queryByLabelText('종목 티커 검색')
        ).not.toBeInTheDocument();
        expect(screen.getByLabelText('수량')).toHaveValue('10');
        expect(screen.getByLabelText('평단')).toHaveValue('150.5');

        await user.click(screen.getByRole('button', { name: '저장' }));

        await waitFor(() => {
            expect(onSubmit).toHaveBeenCalledWith({
                symbol: 'AAPL',
                quantity: '10',
                averagePrice: '150.5',
            });
        });
        await waitFor(() => {
            expect(onCancel).toHaveBeenCalled();
        });
    });

    it('focuses the quantity field and marks it invalid on an invalid_quantity error', async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn().mockResolvedValue({
            status: 'error',
            code: 'invalid_quantity',
            message: '수량은 0보다 커야 해요.',
        });
        render(<HoldingForm onSubmit={onSubmit} />);

        await user.type(screen.getByLabelText('종목 티커 검색'), 'AAPL');
        await user.type(screen.getByLabelText('수량'), '0');
        await user.type(screen.getByLabelText('평단'), '150.5');
        await user.click(screen.getByRole('button', { name: '추가' }));

        expect(
            await screen.findByText('수량은 0보다 커야 해요.')
        ).toBeInTheDocument();
        expect(screen.getByLabelText('수량')).toHaveAttribute(
            'aria-invalid',
            'true'
        );
        expect(screen.getByLabelText('수량')).toHaveFocus();
    });

    it('focuses the averagePrice field and marks it invalid on an invalid_price error', async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn().mockResolvedValue({
            status: 'error',
            code: 'invalid_price',
            message: '평단은 0보다 커야 해요.',
        });
        render(<HoldingForm onSubmit={onSubmit} />);

        await user.type(screen.getByLabelText('종목 티커 검색'), 'AAPL');
        await user.type(screen.getByLabelText('수량'), '10');
        await user.type(screen.getByLabelText('평단'), '0');
        await user.click(screen.getByRole('button', { name: '추가' }));

        expect(
            await screen.findByText('평단은 0보다 커야 해요.')
        ).toBeInTheDocument();
        expect(screen.getByLabelText('평단')).toHaveAttribute(
            'aria-invalid',
            'true'
        );
        expect(screen.getByLabelText('평단')).toHaveFocus();
    });

    it('surfaces the message without focusing a field on an error code with no dedicated field (e.g. storage_unavailable)', async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn().mockResolvedValue({
            status: 'error',
            code: 'storage_unavailable',
            message: '일시적인 오류로 저장하지 못했어요.',
        });
        render(<HoldingForm onSubmit={onSubmit} />);

        await user.type(screen.getByLabelText('종목 티커 검색'), 'AAPL');
        await user.type(screen.getByLabelText('수량'), '10');
        await user.type(screen.getByLabelText('평단'), '150.5');
        await user.click(screen.getByRole('button', { name: '추가' }));

        expect(
            await screen.findByText('일시적인 오류로 저장하지 못했어요.')
        ).toBeInTheDocument();
        expect(screen.getByLabelText('수량')).toHaveAttribute(
            'aria-invalid',
            'false'
        );
        expect(screen.getByLabelText('평단')).toHaveAttribute(
            'aria-invalid',
            'false'
        );
    });

    it('handles onSubmit throwing/rejecting: surfaces a generic error and does not crash', async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn().mockRejectedValue(new Error('network down'));
        render(<HoldingForm onSubmit={onSubmit} />);

        await user.type(screen.getByLabelText('종목 티커 검색'), 'AAPL');
        await user.type(screen.getByLabelText('수량'), '10');
        await user.type(screen.getByLabelText('평단'), '150.5');
        await user.click(screen.getByRole('button', { name: '추가' }));

        expect(
            await screen.findByText(
                koMessage('features.portfolio-management.HoldingForm.ea9c99')
            )
        ).toBeInTheDocument();

        // Submitting state resets and the form is still usable (did not crash / lock up).
        expect(screen.getByRole('button', { name: '추가' })).toBeEnabled();
    });

    it('keeps the submit button focusable with aria-disabled instead of disabled while submitting', () => {
        render(<HoldingForm onSubmit={vi.fn()} submitting />);

        const button = screen.getByRole('button', {
            name: koMessage('features.portfolio-management.HoldingForm.9f6785'),
        });
        expect(button).toHaveAttribute('aria-disabled', 'true');
        expect(button).toBeEnabled();
    });

    it('ignores a second click on the submit button while its save is in flight', async () => {
        const user = userEvent.setup();
        const onSubmit = vi.fn(() => new Promise<never>(() => {}));
        render(<HoldingForm onSubmit={onSubmit} />);

        await user.type(screen.getByLabelText('종목 티커 검색'), 'AAPL');
        await user.type(screen.getByLabelText('수량'), '10');
        await user.type(screen.getByLabelText('평단'), '150.5');
        await user.click(screen.getByRole('button', { name: '추가' }));
        await user.click(
            screen.getByRole('button', {
                name: koMessage(
                    'features.portfolio-management.HoldingForm.9f6785'
                ),
            })
        );

        expect(onSubmit).toHaveBeenCalledTimes(1);
    });
});
