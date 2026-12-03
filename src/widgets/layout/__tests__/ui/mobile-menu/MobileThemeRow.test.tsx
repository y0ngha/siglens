import { fireEvent, render, screen } from '@testing-library/react';
import { MobileThemeRow } from '../../../ui/mobile-menu/MobileThemeRow';

const themeRow = () => screen.getByRole('button', { name: /^테마/ });

describe('MobileThemeRow', () => {
    afterEach(() => {
        localStorage.clear();
    });

    it('처음엔 접혀 있고 줄에 현재 값이 보인다', () => {
        render(<MobileThemeRow />);

        expect(themeRow()).toHaveAttribute('aria-expanded', 'false');
        expect(themeRow()).toHaveTextContent('시스템 설정');
        expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
    });

    it('줄을 누르면 선택지가 펼쳐지고, 펼친 그룹을 가리킨다', () => {
        render(<MobileThemeRow />);

        fireEvent.click(themeRow());

        const group = screen.getByRole('radiogroup', { name: /^테마/ });
        expect(themeRow()).toHaveAttribute('aria-expanded', 'true');
        expect(group.closest('[id]')?.id).toBe(
            themeRow().getAttribute('aria-controls')
        );
    });

    it('다시 누르면 접힌다', () => {
        render(<MobileThemeRow />);
        fireEvent.click(themeRow());

        fireEvent.click(themeRow());

        expect(themeRow()).toHaveAttribute('aria-expanded', 'false');
        expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
    });

    it('고르면 줄의 현재 값이 따라 바뀐다', () => {
        render(<MobileThemeRow />);
        fireEvent.click(themeRow());

        fireEvent.click(screen.getByRole('radio', { name: /다크/ }));

        expect(themeRow()).toHaveTextContent('다크');
    });

    it('이름과 현재 값 사이에 실제 공백이 있다', () => {
        // REACT.md#AX-4 — jsdom의 접근 이름 계산은 공백을 스스로 넣으므로 textContent로 본다.
        render(<MobileThemeRow />);

        expect(themeRow().textContent).toBe('테마 시스템 설정');
    });
});
