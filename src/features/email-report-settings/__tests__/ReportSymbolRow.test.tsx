const mocks = vi.hoisted(() => ({
    exclude: vi.fn(),
    setMode: vi.fn(),
    refresh: vi.fn(),
    showToast: vi.fn(),
}));

vi.mock('@/entities/email-report/actions/excludeReportSymbolAction', () => ({
    excludeReportSymbolAction: mocks.exclude,
}));
vi.mock('@/entities/email-report/actions/includeReportSymbolAction', () => ({
    includeReportSymbolAction: vi.fn(),
}));
vi.mock('@/entities/email-report/actions/setReportSymbolModeAction', () => ({
    setReportSymbolModeAction: mocks.setMode,
}));
vi.mock('next/navigation', () => ({
    useRouter: () => ({ refresh: mocks.refresh }),
}));
vi.mock('@/shared/ui/ToastProvider', () => ({
    useToast: () => ({ showToast: mocks.showToast, dismiss: vi.fn() }),
}));

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReportSymbolRow } from '@/features/email-report-settings/ui/ReportSymbolRow';

function renderRow(props: { isDetail?: boolean; name?: string | null } = {}) {
    const row = (isDetail: boolean) => (
        <ul>
            <ReportSymbolRow
                symbol="AAPL"
                name={props.name === undefined ? 'Apple' : props.name}
                isDetail={isDetail}
            />
        </ul>
    );
    const view = render(row(props.isDetail ?? true));
    /** 서버가 새로 계산한 값으로 줄을 다시 그린다(`router.refresh()` 뒤의 모습). */
    return { ...view, rerenderAs: (next: boolean) => view.rerender(row(next)) };
}

const detailSwitch = (name = 'Apple') =>
    screen.getByRole('switch', { name: `${name} 상세로 받기` });

describe('ReportSymbolRow', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.exclude.mockResolvedValue({ status: 'ok' });
        mocks.setMode.mockResolvedValue({ status: 'ok' });
    });

    it('이름과 심볼, 서버가 계산한 값의 "상세" 스위치, "빼기" 버튼을 그린다', () => {
        renderRow({ isDetail: false });

        expect(screen.getByText('Apple')).toBeInTheDocument();
        expect(screen.getByText('AAPL')).toBeInTheDocument();
        expect(screen.getByText('상세')).toBeInTheDocument();
        expect(detailSwitch()).not.toBeChecked();
        expect(
            screen.getByRole('button', { name: 'Apple 리포트에서 빼기' })
        ).toHaveTextContent('빼기');
    });

    it('이름이 없으면 심볼 하나만 보이고 컨트롤 이름에도 심볼을 쓴다', () => {
        renderRow({ name: null });

        expect(screen.getAllByText('AAPL')).toHaveLength(1);
        expect(detailSwitch('AAPL')).toBeChecked();
        expect(
            screen.getByRole('button', { name: 'AAPL 리포트에서 빼기' })
        ).toBeInTheDocument();
    });

    describe('상세 스위치', () => {
        it('끄면 요약으로 바로 저장하고, 스위치를 먼저 움직인 뒤 새로고침하고 토스트로 알린다', async () => {
            const user = userEvent.setup();
            const { rerenderAs } = renderRow({ isDetail: true });

            await user.click(detailSwitch());

            expect(mocks.setMode).toHaveBeenCalledWith({
                symbol: 'AAPL',
                mode: 'summary',
            });
            await waitFor(() => expect(mocks.refresh).toHaveBeenCalledTimes(1));
            expect(mocks.showToast).toHaveBeenCalledWith({
                message: '저장했어요',
            });
            // 새로고침이 서버의 새 계산을 가져오면 그 값이 스위치가 된다.
            rerenderAs(false);
            await waitFor(() => expect(detailSwitch()).not.toBeChecked());
        });

        it('켜면 상세로 저장한다', async () => {
            const user = userEvent.setup();
            renderRow({ isDetail: false });

            await user.click(detailSwitch());

            expect(mocks.setMode).toHaveBeenCalledWith({
                symbol: 'AAPL',
                mode: 'detail',
            });
        });

        it('직접 고른 상세가 이미 상한이면 켜지지 않고 그 이유를 알린다', async () => {
            mocks.setMode.mockResolvedValue({
                status: 'error',
                code: 'detail_limit_reached',
                message: '상세는 5개까지예요. 다른 종목을 먼저 꺼 주세요.',
            });
            const user = userEvent.setup();
            renderRow({ isDetail: false });

            await user.click(detailSwitch());

            await waitFor(() =>
                expect(mocks.showToast).toHaveBeenCalledWith({
                    message: '상세는 5개까지예요. 다른 종목을 먼저 꺼 주세요.',
                })
            );
            await waitFor(() => expect(detailSwitch()).not.toBeChecked());
            expect(mocks.refresh).not.toHaveBeenCalled();
        });

        it('액션이 던지면 서버 값으로 되돌리고 일반 실패 문구로 알린다', async () => {
            mocks.setMode.mockRejectedValue(new Error('network'));
            const user = userEvent.setup();
            renderRow({ isDetail: true });

            await user.click(detailSwitch());

            await waitFor(() =>
                expect(mocks.showToast).toHaveBeenCalledWith({
                    message: '처리하지 못했어요. 잠시 후 다시 시도해 주세요.',
                })
            );
            await waitFor(() => expect(detailSwitch()).toBeChecked());
        });

        it('저장이 가는 동안은 누른 값을 보이며 진행 중이고, 다시 눌러도 요청이 겹치지 않는다', async () => {
            const pending = Promise.withResolvers<{ status: 'ok' }>();
            mocks.setMode.mockReturnValue(pending.promise);
            const user = userEvent.setup();
            renderRow({ isDetail: true });

            await user.click(detailSwitch());

            await waitFor(() =>
                expect(detailSwitch()).toHaveAttribute('aria-busy', 'true')
            );
            expect(detailSwitch()).not.toBeChecked();
            await user.click(detailSwitch());
            expect(mocks.setMode).toHaveBeenCalledTimes(1);

            pending.resolve({ status: 'ok' });
            await waitFor(() =>
                expect(detailSwitch()).not.toHaveAttribute('aria-busy')
            );
        });
    });

    describe('빼기', () => {
        it('누르면 빼기 액션을 심볼과 함께 부른 뒤 새로고침하고 토스트로 알린다', async () => {
            const user = userEvent.setup();
            renderRow();

            await user.click(
                screen.getByRole('button', { name: 'Apple 리포트에서 빼기' })
            );

            await waitFor(() => expect(mocks.refresh).toHaveBeenCalledTimes(1));
            expect(mocks.exclude).toHaveBeenCalledWith({ symbol: 'AAPL' });
            expect(mocks.showToast).toHaveBeenCalledWith({
                message: '리포트에서 뺐어요: Apple',
            });
            expect(mocks.setMode).not.toHaveBeenCalled();
        });

        it('액션이 오류 결과를 주면 그 문구로 토스트하고 새로고침하지 않는다', async () => {
            mocks.exclude.mockResolvedValue({
                status: 'error',
                code: 'limit_reached',
                message: '리포트에서 뺄 수 있는 종목은 최대 200개예요.',
            });
            const user = userEvent.setup();
            renderRow();

            await user.click(
                screen.getByRole('button', { name: 'Apple 리포트에서 빼기' })
            );

            await waitFor(() =>
                expect(mocks.showToast).toHaveBeenCalledWith({
                    message: '리포트에서 뺄 수 있는 종목은 최대 200개예요.',
                })
            );
            expect(mocks.refresh).not.toHaveBeenCalled();
        });

        it('요청이 끝날 때까지 aria-disabled로 표시하고(포커스 유지) 다시 눌러도 액션은 한 번만 나간다', async () => {
            const pending = Promise.withResolvers<{ status: 'ok' }>();
            mocks.exclude.mockReturnValue(pending.promise);
            const user = userEvent.setup();
            renderRow();
            const button = screen.getByRole('button', {
                name: 'Apple 리포트에서 빼기',
            });

            await user.click(button);

            await waitFor(() =>
                expect(button).toHaveAttribute('aria-disabled', 'true')
            );
            expect(button).not.toBeDisabled();
            await user.click(button);
            expect(mocks.exclude).toHaveBeenCalledTimes(1);

            pending.resolve({ status: 'ok' });
            await waitFor(() =>
                expect(button).not.toHaveAttribute('aria-disabled')
            );
        });
    });
});
