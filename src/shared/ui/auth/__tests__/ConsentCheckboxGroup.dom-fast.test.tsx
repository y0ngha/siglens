import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { koMessage } from '@/shared/test-utils/koMessage';
import { ConsentCheckboxGroup } from '@/shared/ui/auth/ConsentCheckboxGroup';

describe('ConsentCheckboxGroup', () => {
    function Renderer({
        initialPrivacy = false,
        initialTos = false,
        error,
    }: {
        initialPrivacy?: boolean;
        initialTos?: boolean;
        error?: string;
    } = {}) {
        const [p, setP] = useState(initialPrivacy);
        const [t, setT] = useState(initialTos);
        return (
            <ConsentCheckboxGroup
                privacyChecked={p}
                tosChecked={t}
                onPrivacyChange={setP}
                onTosChange={setT}
                error={error}
            />
        );
    }

    it('renders fieldset with sr-only legend', () => {
        render(<Renderer />);
        expect(
            screen.getByText(koMessage('shared.ui.ConsentCheckboxGroup.1f835a'))
        ).toHaveClass('sr-only');
    });

    it('renders three checkboxes (master + privacy + tos)', () => {
        render(<Renderer />);
        const checkboxes = screen.getAllByRole('checkbox');
        expect(checkboxes).toHaveLength(3);
    });

    it('checking master toggles both individual checkboxes', async () => {
        const user = userEvent.setup();
        render(<Renderer />);
        const master = screen.getByLabelText(
            koMessage('shared.ui.ConsentCheckboxGroup.847c16')
        );
        await user.click(master);
        expect(
            screen.getByLabelText(/개인정보 수집 및 이용 동의/)
        ).toBeChecked();
        expect(screen.getByLabelText(/서비스 이용약관 동의/)).toBeChecked();
    });

    it('unchecking master clears both individuals', async () => {
        const user = userEvent.setup();
        render(<Renderer initialPrivacy initialTos />);
        const master = screen.getByLabelText(
            koMessage('shared.ui.ConsentCheckboxGroup.847c16')
        );
        await user.click(master);
        expect(
            screen.getByLabelText(/개인정보 수집 및 이용 동의/)
        ).not.toBeChecked();
        expect(screen.getByLabelText(/서비스 이용약관 동의/)).not.toBeChecked();
    });

    it('individual checkbox toggle does not affect the other', async () => {
        const user = userEvent.setup();
        render(<Renderer />);
        await user.click(screen.getByLabelText(/개인정보 수집 및 이용 동의/));
        expect(
            screen.getByLabelText(/개인정보 수집 및 이용 동의/)
        ).toBeChecked();
        expect(screen.getByLabelText(/서비스 이용약관 동의/)).not.toBeChecked();
    });

    it('master shows checked when both individuals checked', () => {
        render(<Renderer initialPrivacy initialTos />);
        expect(
            screen.getByLabelText(
                koMessage('shared.ui.ConsentCheckboxGroup.847c16')
            )
        ).toBeChecked();
    });

    it('master shows indeterminate when only one individual checked', () => {
        render(<Renderer initialPrivacy initialTos={false} />);
        const master = screen.getByLabelText(
            koMessage('shared.ui.ConsentCheckboxGroup.847c16')
        ) as HTMLInputElement;
        expect(master.indeterminate).toBe(true);
        expect(master.checked).toBe(false);
    });

    /**
     * 같은 인증 카드의 다른 오류 표면(`ErrorAlert`, `TextField`,
     * `PasswordField`)이 전부 `role="alert"`다. 여기만 polite면 제출 실패라는
     * 같은 사건이 화면마다 다르게 읽힌다.
     */
    it('오류를 형제들과 같은 role=alert로 낸다', () => {
        render(
            <Renderer error="개인정보처리방침과 이용약관에 동의해 주세요." />
        );
        const alert = screen.getByRole('alert');
        expect(alert).toHaveTextContent(
            '개인정보처리방침과 이용약관에 동의해 주세요.'
        );
        // role=alert는 assertive가 암묵값이라 aria-live를 따로 적지 않는다.
        expect(alert).not.toHaveAttribute('aria-live');
        expect(screen.queryByRole('status')).toBeNull();
    });

    it('individual checkboxes are required and aria-required', () => {
        render(<Renderer />);
        const privacy = screen.getByLabelText(
            /개인정보 수집 및 이용 동의/
        ) as HTMLInputElement;
        expect(privacy).toBeRequired();
        expect(privacy).toHaveAttribute('aria-required', 'true');
    });

    it('detail links open in new tab with rel=noopener and aria-label', () => {
        render(<Renderer />);
        const privacyLink = screen.getByLabelText(
            koMessage('shared.ui.ConsentCheckboxGroup.4eafc4')
        );
        expect(privacyLink).toHaveAttribute('target', '_blank');
        expect(privacyLink.getAttribute('rel')).toContain('noopener');
    });

    it('error marks only unchecked rows as invalid via aria-invalid', () => {
        render(<Renderer initialPrivacy={false} initialTos error="에러" />);
        const privacy = screen.getByLabelText(/개인정보 수집 및 이용 동의/);
        const tos = screen.getByLabelText(/서비스 이용약관 동의/);
        expect(privacy).toHaveAttribute('aria-invalid', 'true');
        expect(tos).not.toHaveAttribute('aria-invalid');
    });

    it('error does not mark checked rows as invalid', () => {
        render(<Renderer initialPrivacy initialTos error="에러" />);
        const privacy = screen.getByLabelText(/개인정보 수집 및 이용 동의/);
        const tos = screen.getByLabelText(/서비스 이용약관 동의/);
        expect(privacy).not.toHaveAttribute('aria-invalid');
        expect(tos).not.toHaveAttribute('aria-invalid');
    });
});
