import { fireEvent, render, screen } from '@testing-library/react';
import { MobileAuthCta } from '../../../ui/mobile-menu/MobileAuthCta';

describe('MobileAuthCta', () => {
    it('회원가입·로그인 링크에 authQuery를 붙인다', () => {
        render(<MobileAuthCta authQuery="?next=%2F" onNavigate={vi.fn()} />);

        expect(screen.getByRole('link', { name: '회원가입' })).toHaveAttribute(
            'href',
            '/signup?next=%2F'
        );
        expect(screen.getByRole('link', { name: '로그인' })).toHaveAttribute(
            'href',
            '/login?next=%2F'
        );
    });

    it('드로어의 일은 이동이라 가입을 채움 버튼으로 세우지 않고, 둘 다 44px 테두리 버튼이다', () => {
        render(<MobileAuthCta authQuery="" onNavigate={vi.fn()} />);

        for (const name of ['로그인', '회원가입']) {
            const link = screen.getByRole('link', { name });
            expect(link.className).not.toContain('bg-primary-600');
            expect(link).toHaveClass('border', 'min-h-11');
        }
    });

    it('링크를 누르면 onNavigate를 부른다', () => {
        const onNavigate = vi.fn();
        render(<MobileAuthCta authQuery="" onNavigate={onNavigate} />);

        fireEvent.click(screen.getByRole('link', { name: '로그인' }));

        expect(onNavigate).toHaveBeenCalledTimes(1);
    });
});
