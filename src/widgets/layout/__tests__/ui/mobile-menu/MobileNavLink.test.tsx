import { fireEvent, render, screen } from '@testing-library/react';
import { MobileNavLink } from '../../../ui/mobile-menu/MobileNavLink';

describe('MobileNavLink', () => {
    it('active면 aria-current="page"와 강조 보더를 단다', () => {
        render(
            <MobileNavLink
                href="/market"
                label="미국"
                active
                onNavigate={vi.fn()}
            />
        );

        const link = screen.getByRole('link', { name: '미국' });
        expect(link).toHaveAttribute('aria-current', 'page');
        expect(link.className).toContain('border-primary-500');
    });

    it('개별 tabindex를 달지 않는다', () => {
        render(
            <MobileNavLink
                href="/market"
                label="미국"
                active={false}
                onNavigate={vi.fn()}
            />
        );

        expect(screen.getByRole('link')).not.toHaveAttribute('tabindex');
    });

    it('클릭하면 onNavigate를 부른다', () => {
        const onNavigate = vi.fn();
        render(
            <MobileNavLink
                href="/market"
                label="미국"
                active={false}
                onNavigate={onNavigate}
            />
        );

        fireEvent.click(screen.getByRole('link'));

        expect(onNavigate).toHaveBeenCalledTimes(1);
    });

    it('외부 링크는 새 탭 안내가 스크린리더용 이름에 붙는다', () => {
        render(
            <MobileNavLink
                href="https://example.com"
                label="레이더"
                active={false}
                external
                newTabLabel="(새 탭)"
                onNavigate={vi.fn()}
            />
        );

        const link = screen.getByRole('link');
        expect(link).toHaveAttribute('target', '_blank');
        expect(link).toHaveAccessibleName('레이더 (새 탭)');
    });

    it('외부 링크라도 안내 문구를 받지 않으면 스크린리더용 꼬리를 그리지 않는다', () => {
        const { container } = render(
            <MobileNavLink
                href="https://example.com"
                label="레이더"
                active={false}
                external
                onNavigate={vi.fn()}
            />
        );

        expect(container.querySelector('.sr-only')).toBeNull();
    });

    it('내부 링크에는 새 탭 안내가 붙지 않는다', () => {
        render(
            <MobileNavLink
                href="/market"
                label="미국"
                active={false}
                newTabLabel="(새 탭)"
                onNavigate={vi.fn()}
            />
        );

        expect(screen.getByRole('link')).toHaveAccessibleName('미국');
    });
});
