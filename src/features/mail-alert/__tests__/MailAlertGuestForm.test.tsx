const actions = vi.hoisted(() => ({ request: vi.fn(), confirm: vi.fn() }));
vi.mock('@/entities/mail-alert/actions/requestMailAlertCodeAction', () => ({
    requestMailAlertCodeAction: actions.request,
}));
vi.mock('@/entities/mail-alert/actions/confirmMailAlertAction', () => ({
    confirmMailAlertAction: actions.confirm,
}));

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { MailAlertConfirmState } from '@/entities/mail-alert/model';
import { MailAlertGuestForm } from '@/features/mail-alert/ui/MailAlertGuestForm';
import { withLocale } from '@/shared/test-utils/intlRenderWrapper';
import { koMessage } from '@/shared/test-utils/koMessage';

const SIGNUP = koMessage('features.mail-alert.signupLink');
const LOGIN = koMessage('features.mail-alert.loginLink');

/** 주소를 넣고 코드를 받아 확인까지 누른다. 확인 결과는 `confirmed`다. */
async function confirmWith(
    confirmed: MailAlertConfirmState,
    onSubscribed?: (maskedEmail: string) => void
) {
    const user = userEvent.setup();
    actions.request.mockResolvedValue({
        status: 'code_sent',
        email: 'a@example.com',
    });
    actions.confirm.mockResolvedValue(confirmed);
    render(
        withLocale(
            <MailAlertGuestForm
                topic={{ kind: 'fear_greed', market: 'us' }}
                accountEmail={null}
                onSubscribed={onSubscribed}
            />,
            'ko'
        )
    );
    await user.type(screen.getByLabelText('이메일'), 'a@example.com');
    await user.click(
        screen.getByRole('button', {
            name: koMessage('features.mail-alert.sendCode'),
        })
    );
    await user.type(
        await screen.findByLabelText(
            koMessage('features.mail-alert.codeLabel')
        ),
        '482917'
    );
    await user.click(
        screen.getByRole('button', {
            name: koMessage('features.mail-alert.confirm'),
        })
    );
}

beforeEach(() => {
    vi.clearAllMocks();
});

describe('MailAlertGuestForm 코드 확인 뒤', () => {
    it('다음 화면을 호출자가 맡으면 가린 주소로 알리고 완료 문구는 그리지 않는다', async () => {
        const onSubscribed = vi.fn();
        await confirmWith(
            {
                status: 'subscribed',
                maskedEmail: 'a***@example.com',
                signInToManage: false,
            },
            onSubscribed
        );

        await vi.waitFor(() =>
            expect(onSubscribed).toHaveBeenCalledWith('a***@example.com')
        );
        expect(screen.queryByRole('link', { name: SIGNUP })).toBeNull();
    });

    it('코드가 틀리면 호출자에게 알리지 않는다', async () => {
        const onSubscribed = vi.fn();
        await confirmWith({ status: 'wrong_code' }, onSubscribed);

        await screen.findByLabelText(
            koMessage('features.mail-alert.codeLabel')
        );
        expect(actions.confirm).toHaveBeenCalled();
        expect(onSubscribed).not.toHaveBeenCalled();
    });

    it('회원 계정의 주소면 호출자에게 넘기지 않고 로그인 안내만 보인다', async () => {
        const onSubscribed = vi.fn();
        await confirmWith(
            {
                status: 'subscribed',
                maskedEmail: 'a***@example.com',
                signInToManage: true,
            },
            onSubscribed
        );

        expect(
            await screen.findByRole('link', { name: LOGIN })
        ).toBeInTheDocument();
        expect(screen.queryByRole('link', { name: SIGNUP })).toBeNull();
        expect(onSubscribed).not.toHaveBeenCalled();
    });

    it('호출자가 없으면 완료 문구에 가입 안내만 붙는다(로그인 안내는 없다)', async () => {
        await confirmWith({
            status: 'subscribed',
            maskedEmail: 'a***@example.com',
            signInToManage: false,
        });

        expect(
            await screen.findByRole('link', { name: SIGNUP })
        ).toBeInTheDocument();
        expect(screen.queryByRole('link', { name: LOGIN })).toBeNull();
    });
});
