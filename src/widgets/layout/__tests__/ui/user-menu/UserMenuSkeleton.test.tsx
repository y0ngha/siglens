import { render, screen } from '@testing-library/react';
import { koMessage } from '@/shared/test-utils/koMessage';
import { UserMenuSkeleton } from '../../../ui/user-menu/UserMenuSkeleton';

describe('UserMenuSkeleton', () => {
    it('이름 붙은 status로 로딩을 알린다', () => {
        render(<UserMenuSkeleton />);

        expect(
            screen.getByRole('status', {
                name: koMessage('widgets.layout.HeaderUserMenu.ce5200'),
            })
        ).toBeInTheDocument();
    });
});
