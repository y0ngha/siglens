// @vitest-environment jsdom
vi.mock('next-intl/server', () => ({
    getTranslations: vi.fn(async () => (key: string) => `t:${key}`),
}));
vi.mock('@/views/watchlist/WatchlistPageContent', () => ({
    WatchlistPageContent: () => <p>목록 본문</p>,
}));
vi.mock('@/shared/ui/LocaleLink', () => ({
    LocaleLink: ({
        href,
        prefetch,
        className,
        children,
    }: {
        href: string;
        prefetch?: boolean;
        className?: string;
        children: React.ReactNode;
    }) => (
        <a href={href} data-prefetch={String(prefetch)} className={className}>
            {children}
        </a>
    ),
}));

import { render, screen } from '@testing-library/react';
import { WatchlistShell } from '@/app/[locale]/watchlist/_components/WatchlistShell';
import { koMessage } from '@/shared/test-utils/koMessage';

describe('WatchlistShell', () => {
    it('main 랜드마크 안에 내 종목 h1 제목을 둔다', async () => {
        render(await WatchlistShell());
        expect(screen.getByRole('main')).toContainElement(
            screen.getByRole('heading', {
                level: 1,
                name: koMessage('widgets.my-stocks.title'),
            })
        );
    });

    it('내 종목 머리의 관심 탭이 현재 화면이고, 보유 탭은 /portfolio로 prefetch 없이 간다', async () => {
        render(await WatchlistShell());
        const tabs = screen.getByRole('navigation', {
            name: koMessage('widgets.my-stocks.tabsLabel'),
        });
        expect(tabs).toContainElement(
            screen.getByText(koMessage('widgets.my-stocks.tabWatchlist'))
        );
        expect(
            screen.getByText(koMessage('widgets.my-stocks.tabWatchlist'))
        ).toHaveAttribute('aria-current', 'page');
        const holdings = screen.getByRole('link', {
            name: koMessage('widgets.my-stocks.tabHoldings'),
        });
        expect(holdings).toHaveAttribute('href', '/portfolio');
        expect(holdings).toHaveAttribute('data-prefetch', 'false');
    });

    it('교차 링크(내 포트폴리오 보기)는 탭 머리로 대신해 따로 두지 않는다', async () => {
        render(await WatchlistShell());
        expect(screen.getAllByRole('link')).toHaveLength(1);
    });

    it('탭 안내 한 줄은 관심 탭의 문구다', async () => {
        render(await WatchlistShell());
        expect(screen.getByText('t:page.subtitle')).toBeInTheDocument();
    });

    it('클라이언트 목록 본문을 함께 렌더한다', async () => {
        render(await WatchlistShell());
        expect(screen.getByText('목록 본문')).toBeInTheDocument();
    });
});
