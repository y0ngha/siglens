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
vi.mock('@/shared/lib/cn', () => ({
    cn: (...args: unknown[]) =>
        args
            .flat()
            .filter(a => typeof a === 'string' && a.length > 0)
            .join(' '),
}));

import { render, screen } from '@testing-library/react';
import { usePathname } from 'next/navigation';
import React from 'react';
import { koMessage } from '@/shared/test-utils/koMessage';
import { MARKET_SECTION_IDS } from '@/widgets/dashboard/utils/marketSectionIds';
import { HeaderNav } from '../HeaderNav';

function linkByName(name: string): HTMLElement {
    return screen.getByRole('link', { name });
}

/**
 * 헤더 내비는 드롭다운 없이 1단 링크 셋(시장, 신호 종목, 가이드)이다. 시장 구역 안의 이동은 시장 화면 위의 구역 줄이, 지역별 전역 앵커는 푸터 사이트맵이 맡는다.
 */
describe('HeaderNav', () => {
    it('그리는 링크는 시장, 신호 종목, 가이드 셋이고 이 순서다', () => {
        render(<HeaderNav />);

        expect(
            screen
                .getAllByRole('link')
                .map(link => [link.textContent, link.getAttribute('href')])
        ).toEqual([
            [koMessage('widgets.layout.HeaderNav.market'), '/market'],
            [
                koMessage('widgets.layout.HeaderNav.signals'),
                '/market#market-signals',
            ],
            [koMessage('widgets.layout.HeaderNav.guideLink'), '/guide'],
        ]);
    });

    /** 구역 id가 바뀌면 링크가 갈 곳을 잃는다. */
    it('신호 종목 링크는 시장 화면의 신호 구역 id를 가리킨다', () => {
        render(<HeaderNav />);

        expect(
            screen.getByRole('link', {
                name: koMessage('widgets.layout.HeaderNav.signals'),
            })
        ).toHaveAttribute('href', `/market#${MARKET_SECTION_IDS.signals}`);
    });

    it('드롭다운 트리거(버튼)를 두지 않는다', () => {
        render(<HeaderNav />);

        expect(screen.queryAllByRole('button')).toHaveLength(0);
        expect(document.querySelector('[aria-controls]')).toBeNull();
    });

    it('has a navigation landmark', () => {
        render(<HeaderNav />);

        expect(
            screen.getByRole('navigation', { name: /주요 네비게이션/ })
        ).toBeInTheDocument();
    });

    it.each([
        '/market',
        '/market/kr',
        '/market/daily/us',
        '/market/issues/some-slug',
        '/market/expectations',
        '/market/signals/golden-cross',
        '/news',
        '/news/stock',
        '/economy/kr',
        '/fear-greed/crypto',
    ])('시장 구역(%s)에서는 시장이 켜진다', path => {
        vi.mocked(usePathname).mockReturnValue(path);
        render(<HeaderNav />);

        const market = linkByName(koMessage('widgets.layout.HeaderNav.market'));
        expect(market).toHaveAttribute('aria-current', 'page');
        expect(market.className).toContain('border-primary-500');
    });

    it.each(['/', '/AAPL', '/guide', '/marketplace', '/newsletter'])(
        '시장 구역 밖(%s)에서는 시장이 꺼진다',
        path => {
            vi.mocked(usePathname).mockReturnValue(path);
            render(<HeaderNav />);

            expect(
                linkByName(koMessage('widgets.layout.HeaderNav.market'))
            ).not.toHaveAttribute('aria-current');
        }
    );

    it('신호 종목은 같은 화면의 한 구역이라 /market에서도 켜지지 않는다', () => {
        vi.mocked(usePathname).mockReturnValue('/market');
        render(<HeaderNav />);

        expect(
            linkByName(koMessage('widgets.layout.HeaderNav.signals'))
        ).not.toHaveAttribute('aria-current');
    });

    it('renders a direct guide link that is active under /guide', () => {
        vi.mocked(usePathname).mockReturnValue('/guide/indicators/rsi');
        render(<HeaderNav />);

        const link = linkByName('가이드');
        expect(link).toHaveAttribute('href', '/guide');
        expect(link).toHaveAttribute('aria-current', 'page');
    });

    it('does not mark the guide link active elsewhere', () => {
        vi.mocked(usePathname).mockReturnValue('/market');
        render(<HeaderNav />);

        expect(linkByName('가이드')).not.toHaveAttribute('aria-current');
    });

    it('비-ko 로케일 경로에서도 접두사를 떼고 판정한다', () => {
        vi.mocked(usePathname).mockReturnValue('/en/market/kr');
        render(<HeaderNav />);

        expect(
            linkByName(koMessage('widgets.layout.HeaderNav.market'))
        ).toHaveAttribute('aria-current', 'page');
    });

    it('AI 진입점은 내비 밖(Header의 AI에게 묻기 버튼)이 맡는다', () => {
        render(<HeaderNav />);
        expect(screen.queryByRole('link', { name: /AI/ })).toBeNull();
    });
});
