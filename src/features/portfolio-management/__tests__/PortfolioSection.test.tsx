import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { usePortfolioHoldings } from '@/entities/portfolio/hooks/usePortfolioHoldings';
import type {
    PortfolioHoldingView,
    SavePortfolioResult,
} from '@/entities/portfolio/model';
import { PortfolioSection } from '@/features/portfolio-management/ui/PortfolioSection';
import { BUTTON_PRIMARY } from '@/shared/lib/buttonStyles';
import {
    HEADING_SECTION,
    HEADING_SUBSECTION,
} from '@/shared/lib/typographyStyles';
import { koMessage } from '@/shared/test-utils/koMessage';

vi.mock('@/entities/portfolio/hooks/usePortfolioHoldings');
const mail = vi.hoisted(() => ({
    settings: undefined as { enabled: boolean } | null | undefined,
    enabledArgs: [] as boolean[],
}));
vi.mock('@/entities/email-report/hooks/useEmailReportSettings', () => ({
    useEmailReportSettings: ({ enabled }: { enabled: boolean }) => {
        mail.enabledArgs.push(enabled);
        return { settings: enabled ? mail.settings : undefined };
    },
}));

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

const mockUsePortfolioHoldings = vi.mocked(usePortfolioHoldings);

const HOLDING: PortfolioHoldingView = {
    symbol: 'AAPL',
    companyName: 'Apple Inc.',
    fmpSymbol: 'AAPL',
    quantity: '10.00000000',
    averagePrice: '150.50000000',
    updatedAt: '2026-01-02T00:00:00.000Z',
};

const SECOND_HOLDING: PortfolioHoldingView = {
    ...HOLDING,
    symbol: 'MSFT',
    companyName: 'Microsoft Corp.',
    fmpSymbol: 'MSFT',
};

type Holdings = ReturnType<typeof usePortfolioHoldings>;

function rowFor(label: string): HTMLElement {
    const row = screen.getByText(label).closest('li');
    if (!row) throw new Error(`holding row not found: ${label}`);
    return row;
}

function setHoldings(
    overrides: Partial<Holdings> & { holdings: PortfolioHoldingView[] }
) {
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

describe('PortfolioSection', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mail.settings = undefined;
        mail.enabledArgs = [];
    });

    it('renders the empty state when there are no holdings', () => {
        setHoldings({ holdings: [] });
        render(<PortfolioSection />);
        expect(
            screen.getByText(
                koMessage(
                    'features.portfolio-management.PortfolioSection.20b566'
                )
            )
        ).toBeInTheDocument();
    });

    it('보유종목이 없으면 폼을 접고 빈 상자의 채움 "종목 추가하기"를 주 버튼으로 둔다', async () => {
        const user = userEvent.setup();
        const scrollIntoView = vi.fn();
        Element.prototype.scrollIntoView = scrollIntoView;
        setHoldings({ holdings: [] });
        render(<PortfolioSection />);

        const add = screen.getByRole('button', {
            name: koMessage(
                'features.portfolio-management.PortfolioSection.addFirst'
            ),
        });
        expect(add).toHaveClass(...BUTTON_PRIMARY.split(' '));
        expect(screen.queryByLabelText('종목 티커 검색')).toBeNull();
        expect(screen.queryByRole('button', { name: '추가' })).toBeNull();

        await user.click(add);

        // 폼이 열리면 버튼은 사라지고 폼의 "추가"가 하나 남은 채움 버튼이 된다.
        expect(screen.getByLabelText('종목 티커 검색')).toHaveFocus();
        expect(scrollIntoView).toHaveBeenCalledTimes(1);
        expect(
            screen.queryByRole('button', {
                name: koMessage(
                    'features.portfolio-management.PortfolioSection.addFirst'
                ),
            })
        ).toBeNull();
        expect(screen.getByRole('button', { name: '추가' })).toHaveClass(
            ...BUTTON_PRIMARY.split(' ')
        );
    });

    it('마지막 보유종목을 지워 빈 상태가 돼도 이미 보이던 추가 폼은 접지 않는다', () => {
        setHoldings({ holdings: [HOLDING] });
        const { rerender } = render(<PortfolioSection />);
        expect(screen.getByLabelText('종목 티커 검색')).toBeInTheDocument();

        setHoldings({ holdings: [] });
        rerender(<PortfolioSection />);

        expect(screen.getByLabelText('종목 티커 검색')).toBeInTheDocument();
        expect(
            screen.queryByRole('button', {
                name: koMessage(
                    'features.portfolio-management.PortfolioSection.addFirst'
                ),
            })
        ).toBeNull();
    });

    it('종목 화면에서 ?symbol=을 들고 왔으면 빈 상태에서도 폼을 처음부터 연다', () => {
        setHoldings({ holdings: [] });
        render(<PortfolioSection defaultSymbol="AAPL" />);

        expect(
            screen.getByRole('button', { name: '추가' })
        ).toBeInTheDocument();
        expect(
            screen.queryByRole('button', {
                name: koMessage(
                    'features.portfolio-management.PortfolioSection.addFirst'
                ),
            })
        ).toBeNull();
    });

    it('does not show 종목 추가하기 once there are holdings', () => {
        setHoldings({ holdings: [HOLDING] });
        render(<PortfolioSection />);
        expect(
            screen.queryByRole('button', {
                name: koMessage(
                    'features.portfolio-management.PortfolioSection.addFirst'
                ),
            })
        ).toBeNull();
    });

    it('renders a holding row with symbol, quantity and price', () => {
        setHoldings({ holdings: [HOLDING] });
        render(<PortfolioSection />);
        // 이름은 카탈로그 이름, 티커는 둘째 줄, 통화는 심볼에서(하드코딩한 `$`가 아니다).
        expect(screen.getByText('애플')).toBeInTheDocument();
        expect(screen.getByText('AAPL')).toBeInTheDocument();
        expect(screen.getByText('수량 10')).toBeInTheDocument();
        expect(screen.getByText('평단 US$150.50')).toBeInTheDocument();
    });

    it('submits the add form with the entered symbol/quantity/averagePrice', async () => {
        const user = userEvent.setup();
        const { save } = setHoldings({ holdings: [] });
        render(<PortfolioSection />);
        await user.click(
            screen.getByRole('button', {
                name: koMessage(
                    'features.portfolio-management.PortfolioSection.addFirst'
                ),
            })
        );

        await user.type(screen.getByLabelText('종목 티커 검색'), 'AAPL');
        await user.type(screen.getByLabelText('수량'), '10');
        await user.type(screen.getByLabelText('평단'), '150.5');
        await user.click(screen.getByRole('button', { name: '추가' }));

        await waitFor(() => {
            expect(save.mutateAsync).toHaveBeenCalledWith({
                symbol: 'AAPL',
                quantity: '10',
                averagePrice: '150.5',
            });
        });
    });

    it('announces success in the polite status region after adding a holding', async () => {
        const user = userEvent.setup();
        const { save } = setHoldings({ holdings: [] });
        (save.mutateAsync as ReturnType<typeof vi.fn>).mockResolvedValue({
            status: 'ok',
            holding: HOLDING,
        });
        render(<PortfolioSection />);
        await user.click(
            screen.getByRole('button', {
                name: koMessage(
                    'features.portfolio-management.PortfolioSection.addFirst'
                ),
            })
        );

        await user.type(screen.getByLabelText('종목 티커 검색'), 'AAPL');
        await user.type(screen.getByLabelText('수량'), '10');
        await user.type(screen.getByLabelText('평단'), '150.5');
        await user.click(screen.getByRole('button', { name: '추가' }));

        expect(
            await screen.findByText('애플 보유종목을 저장했어요')
        ).toBeInTheDocument();
        expect(screen.getByRole('status')).toHaveTextContent(
            '애플 보유종목을 저장했어요'
        );
    });

    it('행 이름은 그 종목 화면으로 가는 링크다', () => {
        setHoldings({ holdings: [HOLDING] });
        render(<PortfolioSection />);
        expect(screen.getByRole('link', { name: '애플' })).toHaveAttribute(
            'href',
            '/AAPL'
        );
    });

    async function addFirstHolding(): Promise<void> {
        const user = userEvent.setup();
        const { save } = setHoldings({ holdings: [] });
        (save.mutateAsync as ReturnType<typeof vi.fn>).mockResolvedValue({
            status: 'ok',
            holding: HOLDING,
        });
        render(<PortfolioSection defaultSymbol="AAPL" />);
        await user.type(screen.getByLabelText('수량'), '10');
        await user.type(screen.getByLabelText('평단'), '150.5');
        await user.click(screen.getByRole('button', { name: '추가' }));
        await screen.findByText('애플 보유종목을 저장했어요');
    }

    it('저장한 뒤 메일 리포트가 꺼져 있으면 저장 문구 옆에 메일 받기 링크를 둔다', async () => {
        mail.settings = { enabled: false };
        await addFirstHolding();
        expect(
            screen.getByRole('link', {
                name: koMessage(
                    'features.portfolio-management.PortfolioSection.mailReport'
                ),
            })
        ).toHaveAttribute('href', '/email-report');
    });

    it.each([
        ['이미 받고 있으면', { enabled: true }],
        ['아직 모르면', undefined],
    ])('저장한 뒤 메일을 %s 링크를 두지 않는다', async (_, settings) => {
        mail.settings = settings;
        await addFirstHolding();
        expect(screen.queryByRole('link')).toBeNull();
    });

    it('저장하기 전에는 메일 수신 설정을 조회하지 않는다', () => {
        setHoldings({ holdings: [HOLDING] });
        render(<PortfolioSection />);
        expect(mail.enabledArgs.every(enabled => !enabled)).toBe(true);
    });

    it('surfaces the error message when the save mutation returns an error result', async () => {
        const user = userEvent.setup();
        const { save } = setHoldings({ holdings: [] });
        (save.mutateAsync as ReturnType<typeof vi.fn>).mockResolvedValue({
            status: 'error',
            code: 'invalid_symbol',
            message: '올바른 종목 코드를 입력해 주세요.',
        });
        render(<PortfolioSection />);
        await user.click(
            screen.getByRole('button', {
                name: koMessage(
                    'features.portfolio-management.PortfolioSection.addFirst'
                ),
            })
        );

        await user.type(screen.getByLabelText('종목 티커 검색'), 'ZZZZ');
        await user.type(screen.getByLabelText('수량'), '10');
        await user.type(screen.getByLabelText('평단'), '150.5');
        await user.click(screen.getByRole('button', { name: '추가' }));

        expect(
            await screen.findByText('올바른 종목 코드를 입력해 주세요.')
        ).toBeInTheDocument();
    });

    it('calls remove.mutateAsync with the symbol after confirming delete', async () => {
        const user = userEvent.setup();
        const { remove } = setHoldings({ holdings: [HOLDING] });
        (remove.mutateAsync as ReturnType<typeof vi.fn>).mockResolvedValue({
            status: 'ok',
        });
        render(<PortfolioSection />);

        const row = screen.getByText('애플').closest('li');
        if (!row) throw new Error('holding row not found');

        await user.click(
            within(row).getByRole('button', { name: 'AAPL 보유종목 삭제' })
        );
        await user.click(
            within(row).getByRole('button', {
                name: koMessage(
                    'features.portfolio-management.PortfolioSection.eca4ac'
                ),
            })
        );

        await waitFor(() => {
            expect(remove.mutateAsync).toHaveBeenCalledWith('AAPL');
        });
    });

    it('calls onHoldingsChange after a successful delete and add, not after a failed delete', async () => {
        const user = userEvent.setup();
        const onHoldingsChange = vi.fn();
        const { remove, save } = setHoldings({ holdings: [HOLDING] });
        (remove.mutateAsync as ReturnType<typeof vi.fn>)
            .mockResolvedValueOnce({
                status: 'error',
                code: 'unknown',
                message: '실패',
            })
            .mockResolvedValueOnce({ status: 'ok' });
        (save.mutateAsync as ReturnType<typeof vi.fn>).mockResolvedValue({
            status: 'ok',
            holding: HOLDING,
        });
        render(<PortfolioSection onHoldingsChange={onHoldingsChange} />);

        const row = screen.getByText('애플').closest('li');
        if (!row) throw new Error('holding row not found');
        await user.click(
            within(row).getByRole('button', { name: 'AAPL 보유종목 삭제' })
        );
        await user.click(
            within(row).getByRole('button', {
                name: koMessage(
                    'features.portfolio-management.PortfolioSection.eca4ac'
                ),
            })
        );
        await waitFor(() => {
            expect(remove.mutateAsync).toHaveBeenCalledTimes(1);
        });
        expect(onHoldingsChange).not.toHaveBeenCalled();

        await user.click(
            within(row).getByRole('button', {
                name: koMessage(
                    'features.portfolio-management.PortfolioSection.eca4ac'
                ),
            })
        );
        await waitFor(() => {
            expect(onHoldingsChange).toHaveBeenCalledTimes(1);
        });

        await user.type(screen.getByLabelText('종목 티커 검색'), 'MSFT');
        await user.type(screen.getByLabelText('수량'), '1');
        await user.type(screen.getByLabelText('평단'), '10');
        await user.click(screen.getByRole('button', { name: '추가' }));
        await waitFor(() => {
            expect(onHoldingsChange).toHaveBeenCalledTimes(2);
        });
    });

    it('calls onHoldingsChange after a successful edit save, not after a failed one', async () => {
        const user = userEvent.setup();
        const onHoldingsChange = vi.fn();
        const { save } = setHoldings({ holdings: [HOLDING] });
        (save.mutateAsync as ReturnType<typeof vi.fn>)
            .mockResolvedValueOnce({
                status: 'error',
                code: 'unknown',
                message: '실패',
            })
            .mockResolvedValueOnce({
                status: 'ok',
                holding: { ...HOLDING, quantity: '20.00000000' },
            });
        render(<PortfolioSection onHoldingsChange={onHoldingsChange} />);

        const row = screen.getByText('애플').closest('li');
        if (!row) throw new Error('holding row not found');

        await user.click(
            within(row).getByRole('button', { name: 'AAPL 보유종목 수정' })
        );
        await user.click(within(row).getByRole('button', { name: '저장' }));
        await waitFor(() => {
            expect(save.mutateAsync).toHaveBeenCalledTimes(1);
        });
        expect(onHoldingsChange).not.toHaveBeenCalled();

        // A failed save keeps the edit form open (see the neighbouring "edits
        // a holding" test) - submit again from there instead of re-opening it.
        await user.click(within(row).getByRole('button', { name: '저장' }));
        await waitFor(() => {
            expect(onHoldingsChange).toHaveBeenCalledTimes(1);
        });
    });

    it('announces success in the polite status region after deleting a holding', async () => {
        const user = userEvent.setup();
        const { remove } = setHoldings({ holdings: [HOLDING] });
        (remove.mutateAsync as ReturnType<typeof vi.fn>).mockResolvedValue({
            status: 'ok',
        });
        render(<PortfolioSection />);

        const row = screen.getByText('애플').closest('li');
        if (!row) throw new Error('holding row not found');

        await user.click(
            within(row).getByRole('button', { name: 'AAPL 보유종목 삭제' })
        );
        await user.click(
            within(row).getByRole('button', {
                name: koMessage(
                    'features.portfolio-management.PortfolioSection.eca4ac'
                ),
            })
        );

        expect(
            await screen.findByText('애플 보유종목을 삭제했어요')
        ).toBeInTheDocument();
    });

    it('moves focus to the section heading (not <body>) after a successful delete', async () => {
        const user = userEvent.setup();
        const { remove } = setHoldings({ holdings: [HOLDING] });
        (remove.mutateAsync as ReturnType<typeof vi.fn>).mockResolvedValue({
            status: 'ok',
        });
        render(<PortfolioSection />);

        const row = screen.getByText('애플').closest('li');
        if (!row) throw new Error('holding row not found');

        await user.click(
            within(row).getByRole('button', { name: 'AAPL 보유종목 삭제' })
        );
        await user.click(
            within(row).getByRole('button', {
                name: koMessage(
                    'features.portfolio-management.PortfolioSection.eca4ac'
                ),
            })
        );

        await waitFor(() => {
            expect(
                screen.getByRole('heading', { name: '보유종목' })
            ).toHaveFocus();
        });
        expect(document.activeElement).not.toBe(document.body);
    });

    it('shows a loading skeleton while not yet hydrated', () => {
        setHoldings({ holdings: [], isHydrated: false });
        const { container } = render(<PortfolioSection />);
        expect(container.querySelector('[aria-hidden="true"]')).toBeTruthy();
        expect(
            screen.queryByText(
                koMessage(
                    'features.portfolio-management.PortfolioSection.20b566'
                )
            )
        ).not.toBeInTheDocument();
    });

    it('edits a holding: opens inline form, submits, and returns to display mode on ok', async () => {
        const user = userEvent.setup();
        const { save } = setHoldings({ holdings: [HOLDING] });
        (save.mutateAsync as ReturnType<typeof vi.fn>).mockResolvedValue({
            status: 'ok',
            holding: { ...HOLDING, quantity: '20.00000000' },
        });
        render(<PortfolioSection />);

        const row = screen.getByText('애플').closest('li');
        if (!row) throw new Error('holding row not found');

        await user.click(
            within(row).getByRole('button', { name: 'AAPL 보유종목 수정' })
        );

        // Inline edit form: symbol is read-only text, quantity/averagePrice pre-filled.
        expect(
            within(row).getByRole('button', { name: '저장' })
        ).toBeInTheDocument();
        const quantityInput = within(row).getByLabelText('수량');
        expect(quantityInput).toHaveValue('10');
        await user.clear(quantityInput);
        await user.type(quantityInput, '20');
        await user.click(within(row).getByRole('button', { name: '저장' }));

        await waitFor(() => {
            expect(save.mutateAsync).toHaveBeenCalledWith({
                symbol: 'AAPL',
                quantity: '20',
                averagePrice: '150.5',
            });
        });

        // Edit form closes -> row is back in display mode (수정/삭제 buttons visible again).
        await waitFor(() => {
            expect(
                within(row).getByRole('button', { name: 'AAPL 보유종목 수정' })
            ).toBeInTheDocument();
        });
        expect(
            within(row).queryByRole('button', { name: '저장' })
        ).not.toBeInTheDocument();

        // Success is announced in the section's polite status region.
        expect(
            screen.getByText('애플 보유종목을 저장했어요')
        ).toBeInTheDocument();
    });

    it('moves focus into the inline edit form (quantity field) when 수정 is clicked', async () => {
        const user = userEvent.setup();
        setHoldings({ holdings: [HOLDING] });
        render(<PortfolioSection />);

        const row = screen.getByText('애플').closest('li');
        if (!row) throw new Error('holding row not found');

        await user.click(
            within(row).getByRole('button', { name: 'AAPL 보유종목 수정' })
        );

        expect(within(row).getByLabelText('수량')).toHaveFocus();
    });

    it('shows the row-level delete error and keeps the row when remove.mutateAsync resolves an error', async () => {
        const user = userEvent.setup();
        const { remove } = setHoldings({ holdings: [HOLDING] });
        (remove.mutateAsync as ReturnType<typeof vi.fn>).mockResolvedValue({
            status: 'error',
            code: 'unknown',
            message: '삭제에 실패했어요. 다시 시도해 주세요.',
        });
        render(<PortfolioSection />);

        const row = screen.getByText('애플').closest('li');
        if (!row) throw new Error('holding row not found');

        await user.click(
            within(row).getByRole('button', { name: 'AAPL 보유종목 삭제' })
        );
        await user.click(
            within(row).getByRole('button', {
                name: koMessage(
                    'features.portfolio-management.PortfolioSection.eca4ac'
                ),
            })
        );

        expect(
            await within(row).findByText(
                '삭제에 실패했어요. 다시 시도해 주세요.'
            )
        ).toBeInTheDocument();
        // Row is not removed - the symbol is still on screen.
        expect(screen.getByText('애플')).toBeInTheDocument();
    });

    it('shows a generic delete error and does not crash when remove.mutateAsync rejects outright', async () => {
        const user = userEvent.setup();
        const { remove } = setHoldings({ holdings: [HOLDING] });
        (remove.mutateAsync as ReturnType<typeof vi.fn>).mockRejectedValue(
            new Error('session outage')
        );
        render(<PortfolioSection />);

        const row = screen.getByText('애플').closest('li');
        if (!row) throw new Error('holding row not found');

        await user.click(
            within(row).getByRole('button', { name: 'AAPL 보유종목 삭제' })
        );
        await user.click(
            within(row).getByRole('button', {
                name: koMessage(
                    'features.portfolio-management.PortfolioSection.eca4ac'
                ),
            })
        );

        expect(
            await within(row).findByText(
                koMessage(
                    'features.portfolio-management.PortfolioSection.19d04f'
                )
            )
        ).toBeInTheDocument();
        // Row is not removed - the symbol is still on screen.
        expect(screen.getByText('애플')).toBeInTheDocument();
    });

    it('restores the normal row buttons without deleting when 취소 is clicked on the delete confirm', async () => {
        const user = userEvent.setup();
        const { remove } = setHoldings({ holdings: [HOLDING] });
        render(<PortfolioSection />);

        const row = screen.getByText('애플').closest('li');
        if (!row) throw new Error('holding row not found');

        await user.click(
            within(row).getByRole('button', { name: 'AAPL 보유종목 삭제' })
        );
        expect(
            within(row).getByRole('button', {
                name: koMessage(
                    'features.portfolio-management.PortfolioSection.eca4ac'
                ),
            })
        ).toBeInTheDocument();

        await user.click(within(row).getByRole('button', { name: '취소' }));

        expect(
            within(row).queryByRole('button', {
                name: koMessage(
                    'features.portfolio-management.PortfolioSection.eca4ac'
                ),
            })
        ).not.toBeInTheDocument();
        expect(
            within(row).getByRole('button', { name: 'AAPL 보유종목 삭제' })
        ).toBeInTheDocument();
        expect(remove.mutateAsync).not.toHaveBeenCalled();
    });

    it('moves focus to "삭제 확정" when 삭제 is clicked', async () => {
        const user = userEvent.setup();
        setHoldings({ holdings: [HOLDING] });
        render(<PortfolioSection />);

        const row = screen.getByText('애플').closest('li');
        if (!row) throw new Error('holding row not found');

        await user.click(
            within(row).getByRole('button', { name: 'AAPL 보유종목 삭제' })
        );

        expect(
            within(row).getByRole('button', {
                name: koMessage(
                    'features.portfolio-management.PortfolioSection.eca4ac'
                ),
            })
        ).toHaveFocus();
    });

    it('returns focus to "삭제" when the delete confirm is cancelled', async () => {
        const user = userEvent.setup();
        setHoldings({ holdings: [HOLDING] });
        render(<PortfolioSection />);

        const row = screen.getByText('애플').closest('li');
        if (!row) throw new Error('holding row not found');

        await user.click(
            within(row).getByRole('button', { name: 'AAPL 보유종목 삭제' })
        );
        await user.click(within(row).getByRole('button', { name: '취소' }));

        expect(
            within(row).getByRole('button', { name: 'AAPL 보유종목 삭제' })
        ).toHaveFocus();
    });

    it('renders an error state instead of the empty state when the list query fails, and refetch() is called on 다시 시도', async () => {
        const user = userEvent.setup();
        const { refetch } = setHoldings({ holdings: [], isError: true });
        render(<PortfolioSection />);

        expect(
            screen.getByText(
                koMessage(
                    'features.portfolio-management.PortfolioSection.4e29b2'
                )
            )
        ).toBeInTheDocument();
        expect(
            screen.queryByText(
                koMessage(
                    'features.portfolio-management.PortfolioSection.20b566'
                )
            )
        ).not.toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: '다시 시도' }));
        expect(refetch).toHaveBeenCalled();
    });

    it('keeps the add form pending and ignores a re-click when a row edit opens during the add save', async () => {
        const user = userEvent.setup();
        const { save } = setHoldings({ holdings: [HOLDING] });
        (save.mutateAsync as ReturnType<typeof vi.fn>).mockReturnValue(
            new Promise<SavePortfolioResult>(() => {})
        );
        render(<PortfolioSection />);

        await user.type(screen.getByLabelText('종목 티커 검색'), 'MSFT');
        await user.type(screen.getAllByLabelText('수량')[0], '1');
        await user.type(screen.getAllByLabelText('평단')[0], '10');
        await user.click(screen.getByRole('button', { name: '추가' }));
        await user.click(
            within(rowFor('애플')).getByRole('button', {
                name: 'AAPL 보유종목 수정',
            })
        );
        const addButtons = screen.getAllByRole('button', {
            name: koMessage('features.portfolio-management.HoldingForm.9f6785'),
        });
        await user.click(addButtons[addButtons.length - 1]);

        expect(save.mutateAsync).toHaveBeenCalledTimes(1);
    });

    it('shows an idle 저장 button on a row editor opened while the add save is in flight', async () => {
        const user = userEvent.setup();
        const { save } = setHoldings({ holdings: [HOLDING] });
        (save.mutateAsync as ReturnType<typeof vi.fn>).mockReturnValue(
            new Promise<SavePortfolioResult>(() => {})
        );
        render(<PortfolioSection />);

        await user.type(screen.getByLabelText('종목 티커 검색'), 'MSFT');
        await user.type(screen.getByLabelText('수량'), '1');
        await user.type(screen.getByLabelText('평단'), '10');
        await user.click(screen.getByRole('button', { name: '추가' }));
        const row = rowFor('애플');
        await user.click(
            within(row).getByRole('button', { name: 'AAPL 보유종목 수정' })
        );

        expect(
            within(row).getByRole('button', { name: '저장' })
        ).not.toHaveAttribute('aria-disabled');
    });

    it('returns focus to 수정 when an inline edit is cancelled', async () => {
        const user = userEvent.setup();
        setHoldings({ holdings: [HOLDING] });
        render(<PortfolioSection />);
        const row = rowFor('애플');

        await user.click(
            within(row).getByRole('button', { name: 'AAPL 보유종목 수정' })
        );
        await user.click(within(row).getByRole('button', { name: '취소' }));

        expect(
            within(row).getByRole('button', { name: 'AAPL 보유종목 수정' })
        ).toHaveFocus();
    });

    it('keeps focus on the newly opened delete confirm when a lower row was confirming', async () => {
        const user = userEvent.setup();
        setHoldings({ holdings: [HOLDING, SECOND_HOLDING] });
        render(<PortfolioSection />);
        const first = rowFor('애플');
        const second = rowFor('마이크로소프트');

        await user.click(
            within(second).getByRole('button', { name: 'MSFT 보유종목 삭제' })
        );
        await user.click(
            within(first).getByRole('button', { name: 'AAPL 보유종목 삭제' })
        );

        expect(
            within(first).getByRole('button', {
                name: koMessage(
                    'features.portfolio-management.PortfolioSection.eca4ac'
                ),
            })
        ).toHaveFocus();
    });

    it('shows 삭제 확정 (not 삭제 중…) on a row whose confirm opens while another row is deleting', async () => {
        const user = userEvent.setup();
        setHoldings({
            holdings: [HOLDING, SECOND_HOLDING],
            remove: {
                mutateAsync: vi.fn(),
                isPending: true,
                variables: 'AAPL',
            } as unknown as Holdings['remove'],
        });
        render(<PortfolioSection />);
        const second = rowFor('마이크로소프트');

        await user.click(
            within(second).getByRole('button', { name: 'MSFT 보유종목 삭제' })
        );

        expect(
            within(second).getByRole('button', {
                name: koMessage(
                    'features.portfolio-management.PortfolioSection.eca4ac'
                ),
            })
        ).not.toHaveAttribute('aria-disabled');
    });

    it('keeps the pending 삭제 확정 focusable with aria-disabled instead of disabled', async () => {
        const user = userEvent.setup();
        setHoldings({
            holdings: [HOLDING],
            remove: {
                mutateAsync: vi.fn(),
                isPending: true,
                variables: 'AAPL',
            } as unknown as Holdings['remove'],
        });
        render(<PortfolioSection />);
        const row = rowFor('애플');

        await user.click(
            within(row).getByRole('button', { name: 'AAPL 보유종목 삭제' })
        );

        const pendingButton = within(row).getByRole('button', {
            name: koMessage(
                'features.portfolio-management.PortfolioSection.283e16'
            ),
        });
        expect(pendingButton).toHaveAttribute('aria-disabled', 'true');
        expect(pendingButton).toBeEnabled();
    });

    it('does not move focus to the heading when another row opened its delete confirm before the delete resolved', async () => {
        const user = userEvent.setup();
        let resolveDelete: (value: { status: 'ok' }) => void = () => {};
        const { remove } = setHoldings({ holdings: [HOLDING, SECOND_HOLDING] });
        (remove.mutateAsync as ReturnType<typeof vi.fn>).mockReturnValue(
            new Promise(resolve => {
                resolveDelete = resolve;
            })
        );
        render(<PortfolioSection />);
        const first = rowFor('애플');
        const second = rowFor('마이크로소프트');
        await user.click(
            within(first).getByRole('button', { name: 'AAPL 보유종목 삭제' })
        );
        await user.click(
            within(first).getByRole('button', {
                name: koMessage(
                    'features.portfolio-management.PortfolioSection.eca4ac'
                ),
            })
        );
        await user.click(
            within(second).getByRole('button', { name: 'MSFT 보유종목 삭제' })
        );

        await act(async () => {
            resolveDelete({ status: 'ok' });
        });

        expect(
            within(second).getByRole('button', {
                name: koMessage(
                    'features.portfolio-management.PortfolioSection.eca4ac'
                ),
            })
        ).toHaveFocus();
    });

    it('styles the section heading with the shared h2 token', () => {
        setHoldings({ holdings: [] });
        render(<PortfolioSection />);

        const heading = screen.getByRole('heading', { level: 2 });
        for (const token of HEADING_SECTION.split(' ')) {
            expect(heading).toHaveClass(token);
        }
    });

    it('styles the add-form heading with the shared h3 token', () => {
        setHoldings({ holdings: [HOLDING] });
        render(<PortfolioSection />);

        const heading = screen.getByRole('heading', { level: 3 });
        for (const token of HEADING_SUBSECTION.split(' ')) {
            expect(heading).toHaveClass(token);
        }
    });
});
