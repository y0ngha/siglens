const mocks = vi.hoisted(() => ({
    exclude: vi.fn(),
    include: vi.fn(),
    refresh: vi.fn(),
    showToast: vi.fn(),
}));

vi.mock('@/entities/email-report/actions/excludeReportSymbolAction', () => ({
    excludeReportSymbolAction: mocks.exclude,
}));
vi.mock('@/entities/email-report/actions/includeReportSymbolAction', () => ({
    includeReportSymbolAction: mocks.include,
}));
vi.mock('next/navigation', () => ({
    useRouter: () => ({ refresh: mocks.refresh }),
}));
vi.mock('@/shared/ui/ToastProvider', () => ({
    useToast: () => ({ showToast: mocks.showToast, dismiss: vi.fn() }),
}));

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ReportSymbolChip } from '@/features/email-report-settings/ui/ReportSymbolChip';

function renderChip(props: {
    mode: 'include' | 'clear';
    name?: string | null;
}) {
    return render(
        <ul>
            <ReportSymbolChip
                symbol="AAPL"
                name={props.name === undefined ? 'Apple' : props.name}
                mode={props.mode}
            />
        </ul>
    );
}

describe('ReportSymbolChip', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.exclude.mockResolvedValue({ status: 'ok' });
        mocks.include.mockResolvedValue({ status: 'ok' });
    });

    describe('include 모드(뺀 칩)', () => {
        it('이름이 든 라벨의 다시 넣기 버튼을 그리고, 누르면 넣기 액션을 부른 뒤 새로고침하고 토스트로 알린다', async () => {
            const user = userEvent.setup();
            renderChip({ mode: 'include' });

            const button = screen.getByRole('button', {
                name: 'Apple 리포트에 다시 넣기',
            });
            expect(button).toHaveTextContent('다시 넣기');
            await user.click(button);

            await waitFor(() => expect(mocks.refresh).toHaveBeenCalledTimes(1));
            expect(mocks.include).toHaveBeenCalledWith({ symbol: 'AAPL' });
            expect(mocks.exclude).not.toHaveBeenCalled();
            expect(mocks.showToast).toHaveBeenCalledWith({
                message: '리포트에 다시 넣었어요: Apple',
            });
        });
    });

    describe('clear 모드(지운 종목의 제외 기록 칩)', () => {
        it('기록 지우기 버튼을 그리고, 누르면 넣기 액션으로 기록을 지운 뒤 새로고침한다', async () => {
            const user = userEvent.setup();
            renderChip({ mode: 'clear', name: null });

            const button = screen.getByRole('button', {
                name: 'AAPL 제외 기록 지우기',
            });
            expect(button).toHaveTextContent('기록 지우기');
            await user.click(button);

            await waitFor(() => expect(mocks.refresh).toHaveBeenCalledTimes(1));
            expect(mocks.include).toHaveBeenCalledWith({ symbol: 'AAPL' });
            expect(mocks.exclude).not.toHaveBeenCalled();
        });
    });

    describe('실패와 중복 호출', () => {
        it('액션이 오류 결과를 주면 그 문구로 토스트하고 새로고침하지 않는다', async () => {
            mocks.include.mockResolvedValue({
                status: 'error',
                code: 'storage_unavailable',
                message:
                    '리포트에 다시 넣지 못했어요. 잠시 후 다시 시도해 주세요.',
            });
            const user = userEvent.setup();
            renderChip({ mode: 'include' });

            await user.click(screen.getByRole('button'));

            await waitFor(() =>
                expect(mocks.showToast).toHaveBeenCalledWith({
                    message:
                        '리포트에 다시 넣지 못했어요. 잠시 후 다시 시도해 주세요.',
                })
            );
            expect(mocks.refresh).not.toHaveBeenCalled();
        });

        it('액션이 던지면 일반 실패 문구로 토스트한다', async () => {
            mocks.include.mockRejectedValue(new Error('network'));
            const user = userEvent.setup();
            renderChip({ mode: 'include' });

            await user.click(screen.getByRole('button'));

            await waitFor(() =>
                expect(mocks.showToast).toHaveBeenCalledWith({
                    message: '처리하지 못했어요. 잠시 후 다시 시도해 주세요.',
                })
            );
            expect(mocks.refresh).not.toHaveBeenCalled();
        });

        it('요청이 끝날 때까지 aria-disabled로 표시하고(포커스 유지) 다시 눌러도 액션은 한 번만 나간다', async () => {
            let resolve!: (value: { status: 'ok' }) => void;
            mocks.include.mockReturnValue(
                new Promise(r => {
                    resolve = r;
                })
            );
            const user = userEvent.setup();
            renderChip({ mode: 'include' });
            const button = screen.getByRole('button');
            expect(button).not.toHaveAttribute('aria-disabled');

            await user.click(button);

            await waitFor(() =>
                expect(button).toHaveAttribute('aria-disabled', 'true')
            );
            expect(button).not.toBeDisabled();
            await user.click(button);
            expect(mocks.include).toHaveBeenCalledTimes(1);

            resolve({ status: 'ok' });
            await waitFor(() =>
                expect(button).not.toHaveAttribute('aria-disabled')
            );
        });
    });
});
