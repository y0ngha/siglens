const search = vi.hoisted(() => ({ value: 'u=user-1&sig=abc' }));

vi.mock('next/navigation', async importOriginal => ({
    ...(await importOriginal<typeof import('next/navigation')>()),
    useSearchParams: () => new URLSearchParams(search.value),
}));
vi.mock('@/features/email-report-unsubscribe/hooks/useUnsubscribeEmailReport');

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useUnsubscribeEmailReport } from '@/features/email-report-unsubscribe/hooks/useUnsubscribeEmailReport';
import { UnsubscribeConfirm } from '@/features/email-report-unsubscribe/ui/UnsubscribeConfirm';
import { koMessage } from '@/shared/test-utils/koMessage';

type HookReturn = ReturnType<typeof useUnsubscribeEmailReport>;

function setup(overrides: Partial<HookReturn> = {}) {
    const mutate = vi.fn();
    vi.mocked(useUnsubscribeEmailReport).mockReturnValue({
        mutate,
        data: undefined,
        isPending: false,
        isError: false,
        ...overrides,
    } as unknown as HookReturn);
    return { mutate };
}

describe('UnsubscribeConfirm', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        search.value = 'u=user-1&sig=abc';
    });

    it('링크를 연 것만으로는 끄지 않고, 버튼을 누르면 쿼리의 id·서명으로 요청한다', async () => {
        const { mutate } = setup();
        render(<UnsubscribeConfirm />);

        expect(mutate).not.toHaveBeenCalled();
        await userEvent.click(
            screen.getByRole('button', {
                name: koMessage(
                    'features.email-report-unsubscribe.UnsubscribeConfirm.0fcf72'
                ),
            })
        );

        expect(mutate).toHaveBeenCalledWith({
            userId: 'user-1',
            signature: 'abc',
        });
    });

    it('쿼리가 빠지면 잘못된 링크 안내만 보인다', () => {
        search.value = 'u=user-1';
        setup();
        render(<UnsubscribeConfirm />);

        expect(screen.getByRole('alert')).toHaveTextContent(
            '수신 거부 링크가 맞지 않아요'
        );
        expect(screen.queryByRole('button')).not.toBeInTheDocument();
        // 버튼이 없으니 "아래 버튼을 누르면…" 안내도 없고, 출구는 메일 설정이다.
        expect(screen.queryByText(/아래 버튼을 누르면/)).toBeNull();
        expect(
            screen.getByRole('link', {
                name: koMessage(
                    'features.email-report-unsubscribe.UnsubscribeConfirm.83a2ba'
                ),
            })
        ).toHaveAttribute('href', '/email-report');
    });

    it('확인 전에만 "아래 버튼을 누르면…" 안내를 보인다', () => {
        setup();
        render(<UnsubscribeConfirm />);
        expect(screen.getByText(/아래 버튼을 누르면/)).toBeInTheDocument();
    });

    it('성공하면 완료 안내와 계정 설정 링크를 보이고 버튼을 내린다', () => {
        setup({ data: { status: 'ok' } });
        render(<UnsubscribeConfirm />);

        expect(
            screen.getByText(
                koMessage(
                    'features.email-report-unsubscribe.UnsubscribeConfirm.c13cc8'
                )
            )
        ).toBeInTheDocument();
        expect(
            screen.getByRole('link', {
                name: koMessage(
                    'features.email-report-unsubscribe.UnsubscribeConfirm.83a2ba'
                ),
            })
        ).toBeInTheDocument();
        expect(screen.queryByRole('button')).not.toBeInTheDocument();
        expect(screen.queryByText(/아래 버튼을 누르면/)).toBeNull();
    });

    it('서버 오류 결과의 문구를 보인다', () => {
        setup({
            data: {
                status: 'error',
                code: 'invalid_link',
                message: '서버 문구',
            },
        });
        render(<UnsubscribeConfirm />);

        expect(screen.getByRole('alert')).toHaveTextContent('서버 문구');
    });

    it('요청 자체가 실패하면 일반 실패 문구를 보인다', () => {
        setup({ isError: true });
        render(<UnsubscribeConfirm />);

        expect(screen.getByRole('alert')).toHaveTextContent(
            '수신 거부를 하지 못했어요'
        );
    });

    it('처리 중에도 버튼을 aria-disabled로만 막아 키보드 포커스가 버튼에 남는다', async () => {
        setup();
        const { rerender } = render(<UnsubscribeConfirm />);
        await userEvent.click(
            screen.getByRole('button', {
                name: koMessage(
                    'features.email-report-unsubscribe.UnsubscribeConfirm.0fcf72'
                ),
            })
        );

        setup({ isPending: true });
        rerender(<UnsubscribeConfirm />);
        const button = screen.getByRole('button', {
            name: koMessage(
                'features.email-report-unsubscribe.UnsubscribeConfirm.24cd06'
            ),
        });

        expect(button).toHaveAttribute('aria-disabled', 'true');
        expect(button).not.toBeDisabled();
        expect(button).toHaveFocus();
    });

    it('처리 중에 다시 눌러도 요청하지 않는다', async () => {
        const { mutate } = setup({ isPending: true });
        render(<UnsubscribeConfirm />);

        await userEvent.click(
            screen.getByRole('button', {
                name: koMessage(
                    'features.email-report-unsubscribe.UnsubscribeConfirm.24cd06'
                ),
            })
        );

        expect(mutate).not.toHaveBeenCalled();
    });
});
