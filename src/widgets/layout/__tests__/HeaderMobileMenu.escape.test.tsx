vi.mock('next/link', () => ({
    default: ({
        href,
        children,
        ...rest
    }: {
        href: string;
        children: React.ReactNode;
        [key: string]: unknown;
    }) => (
        <a href={href} {...rest}>
            {children}
        </a>
    ),
}));
vi.mock('next/navigation', () => ({
    usePathname: vi.fn(() => '/market'),
}));
vi.mock('@/shared/i18n/navigation', () => ({
    usePathname: () => '/market',
    useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

import { fireEvent, screen } from '@testing-library/react';
import { koMessage } from '@/shared/test-utils/koMessage';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { HeaderMobileMenu } from '../HeaderMobileMenu';

/** 닫힌 드로어는 DOM에 남되 `inert`다 — 접근성 트리·탭 순서에서 모두 빠진다. */
function expectDrawerClosed() {
    expect(document.getElementById('mobile-nav-drawer')).toHaveAttribute(
        'inert'
    );
}

/**
 * 드로어에는 Escape 레이어가 하나뿐이다 — 비회원에게 드로어가 보이는 언어·테마는 팝오버가 아니라 접고 펴는
 * 인라인 두 줄(회원 아바타 메뉴와 같은 `PreferencesSection`)이다. Escape 한 번에 드로어가 닫혀야 한다.
 */
describe('HeaderMobileMenu Escape', () => {
    const openDrawer = () =>
        fireEvent.click(
            screen.getByRole('button', {
                name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
            })
        );

    it('회원(인증 CTA 없음) 드로어에는 언어·테마 컨트롤이 없다 — 아바타 메뉴에 있다', () => {
        renderWithIntl(<HeaderMobileMenu />);
        openDrawer();

        expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
        // 줄은 접힌 채 시작하므로 라디오 그룹이 없다는 것만으로는 부족하다 — 여는 줄 자체가 없어야 한다.
        expect(
            screen.queryByRole('button', { name: /^(언어|테마)/ })
        ).not.toBeInTheDocument();
    });

    /**
     * `lg` 미만 비회원 헤더 줄에는 文A·◐ 버튼이 없다(로고, 검색, 내 종목, 메뉴뿐) — 두 설정을 드로어에서 고른다.
     * 한 번에 한 줄만 펼친다.
     */
    it('비회원 드로어에는 언어와 테마 두 줄이 있고, 누른 줄만 펼쳐진다', () => {
        renderWithIntl(<HeaderMobileMenu showAuthCta />);
        openDrawer();

        fireEvent.click(screen.getByRole('button', { name: /^테마/ }));
        expect(
            screen.getByRole('radiogroup', { name: /^테마/ })
        ).toBeInTheDocument();
        expect(
            screen.queryByRole('radiogroup', { name: /^언어/ })
        ).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: /^언어/ }));
        expect(
            screen.getByRole('radiogroup', { name: /^언어/ })
        ).toBeInTheDocument();
        expect(
            screen.queryByRole('radiogroup', { name: /^테마/ })
        ).not.toBeInTheDocument();
    });

    /**
     * 설정을 스크롤 밖에 고정하면 그 높이만큼 내비가 보이는 자리가 줄었다(390×664에서 약 150px).
     * 두 줄은 접힌 채로 시작하고, 내비와 같은 스크롤 영역에 있다.
     */
    it('비회원 드로어의 설정 줄은 접힌 채 시작하고 내비와 같은 스크롤 영역에 있다', () => {
        renderWithIntl(<HeaderMobileMenu showAuthCta />);
        openDrawer();

        const row = screen.getByRole('button', { name: /^테마/ });
        expect(row).toHaveAttribute('aria-expanded', 'false');
        expect(screen.getByRole('button', { name: /^언어/ })).toHaveAttribute(
            'aria-expanded',
            'false'
        );
        expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();

        const scroller = screen
            .getByRole('navigation', { name: '메뉴' })
            .closest('.overflow-y-auto');
        expect(scroller).not.toBeNull();
        expect(scroller).toContainElement(row);
    });

    /** 드로어는 닫혀도 내용을 언마운트하지 않는다 — 펼친 테마 줄이 다음에 열 때까지 남지 않아야 한다. */
    it('펼친 테마 줄은 드로어를 닫았다 다시 열면 접혀 있다', () => {
        renderWithIntl(<HeaderMobileMenu showAuthCta />);
        openDrawer();
        fireEvent.click(screen.getByRole('button', { name: /^테마/ }));
        expect(screen.getByRole('radiogroup')).toBeInTheDocument();

        fireEvent.keyDown(document, { key: 'Escape' });
        expectDrawerClosed();
        openDrawer();

        expect(screen.getByRole('button', { name: /^테마/ })).toHaveAttribute(
            'aria-expanded',
            'false'
        );
        expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
    });

    it('테마를 고른 뒤 Escape 한 번에 드로어가 닫힌다', () => {
        renderWithIntl(<HeaderMobileMenu showAuthCta />);
        openDrawer();
        fireEvent.click(screen.getByRole('button', { name: /^테마/ }));
        fireEvent.click(screen.getByRole('radio', { name: /다크/ }));

        fireEvent.keyDown(document, { key: 'Escape' });

        expectDrawerClosed();
        localStorage.clear();
    });

    it('Escape 한 번에 드로어가 닫힌다', () => {
        renderWithIntl(<HeaderMobileMenu />);
        openDrawer();

        fireEvent.keyDown(document, { key: 'Escape' });

        expectDrawerClosed();
    });
});
