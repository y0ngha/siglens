import { render, screen } from '@testing-library/react';
import enMessages from '@/../messages/en.json';
import koMessages from '@/../messages/ko.json';
import type { AssetInfo } from '@/shared/lib/types';
import { withLocale } from '@/shared/test-utils/intlRenderWrapper';
import { koMessage } from '@/shared/test-utils/koMessage';
import { SymbolTabs } from '@/views/symbol/SymbolTabs';

let mockPathname = '/AAPL';

vi.mock('next/navigation', () => ({
    usePathname: () => mockPathname,
}));

vi.mock('next/link', () => ({
    default: ({
        href,
        children,
        ...props
    }: {
        href: string;
        children: React.ReactNode;
        [key: string]: unknown;
    }) => (
        <a href={href} {...props}>
            {children}
        </a>
    ),
}));

// useAssetInfo returns a resolved equity asset so all us-equity tabs are rendered.
// (undefined = loading → shows placeholder div; null = unknown → shows us-equity tabs)
const EQUITY_ASSET: AssetInfo = { symbol: 'AAPL', name: 'Apple Inc.' };
vi.mock('@/entities/ticker/hooks/useAssetInfo', () => ({
    useAssetInfo: vi.fn(() => EQUITY_ASSET),
}));

/** 미국 주식 탭 줄의 칸 라벨 키(`shared.symbolTab`), 줄 순서대로. */
const US_RAIL_LABEL_KEYS = [
    'chart',
    'overall',
    'news',
    'fearGreedShort',
    'company',
    'flowGroup',
] as const;

describe('Symbol Tab Navigation', () => {
    beforeEach(() => {
        mockPathname = '/AAPL';
    });

    it('미국 주식은 여섯 칸을 줄 순서대로 그린다(내 위치 없음)', () => {
        render(<SymbolTabs symbol="AAPL" />);
        expect(
            screen.getAllByRole('link').map(link => link.textContent)
        ).toEqual(
            US_RAIL_LABEL_KEYS.map(key => koMessages.shared.symbolTab[key])
        );
    });

    /**
     * 탭바는 사이트에서 가장 눈에 띄는 내비게이션인데 전 로케일에서 한국어로
     * 남아 있었다 — `aria-label`은 번역되면서 라벨은 모듈 스코프 상수라
     * 추출 대상이 아니었다.
     */
    it('비-ko 로케일에서는 한국어 탭 라벨이 남지 않는다', () => {
        render(withLocale(<SymbolTabs symbol="AAPL" />, 'en'));

        for (const key of US_RAIL_LABEL_KEYS) {
            expect(
                screen.getByText(enMessages.shared.symbolTab[key])
            ).toBeInTheDocument();
        }
        expect(
            screen.queryByText(koMessages.shared.symbolTab.chart)
        ).not.toBeInTheDocument();
    });

    it('marks the chart tab as current when on /{symbol}', () => {
        mockPathname = '/AAPL';
        render(<SymbolTabs symbol="AAPL" />);
        const chartLink = screen.getByText('차트');
        expect(chartLink).toHaveAttribute('aria-current', 'page');
    });

    it('marks the news tab as current when on /{symbol}/news', () => {
        mockPathname = '/AAPL/news';
        render(<SymbolTabs symbol="AAPL" />);
        const newsLink = screen.getByText('뉴스');
        expect(newsLink).toHaveAttribute('aria-current', 'page');
        const chartLink = screen.getByText('차트');
        expect(chartLink).not.toHaveAttribute('aria-current');
    });

    it('/{symbol}/fundamental이면 기업 칸이 지금 페이지다', () => {
        mockPathname = '/AAPL/fundamental';
        render(<SymbolTabs symbol="AAPL" />);
        expect(
            screen.getByText(koMessage('shared.symbolTab.company'))
        ).toHaveAttribute('aria-current', 'page');
    });

    it('/{symbol}/options이면 수급 칸이 켜진다(칸 링크는 /flows라 aria-current는 true)', () => {
        mockPathname = '/AAPL/options';
        render(<SymbolTabs symbol="AAPL" />);
        const flowGroup = screen.getByText(
            koMessage('shared.symbolTab.flowGroup')
        );
        expect(flowGroup).toHaveAttribute('aria-current', 'true');
        expect(flowGroup).toHaveAttribute('href', '/AAPL/flows');
    });

    it('marks the fear-greed tab as current', () => {
        mockPathname = '/AAPL/fear-greed';
        render(<SymbolTabs symbol="AAPL" />);
        expect(
            screen.getByText(koMessage('shared.symbolTab.fearGreedShort'))
        ).toHaveAttribute('aria-current', 'page');
    });

    it('marks the overall tab as current', () => {
        mockPathname = '/AAPL/overall';
        render(<SymbolTabs symbol="AAPL" />);
        expect(screen.getByText('종합')).toHaveAttribute(
            'aria-current',
            'page'
        );
    });

    it('generates correct hrefs with uppercased symbol', () => {
        render(<SymbolTabs symbol="aapl" />);
        const links = screen.getAllByRole('link');
        expect(links[0]).toHaveAttribute('href', '/AAPL');
        expect(links[1]).toHaveAttribute('href', '/AAPL/overall');
        expect(links[2]).toHaveAttribute('href', '/AAPL/news');
    });

    it('has an accessible nav landmark', () => {
        render(<SymbolTabs symbol="AAPL" />);
        const nav = screen.getByRole('navigation', {
            name: koMessage('views.symbol.SymbolTabs.765f05'),
        });
        expect(nav).toBeInTheDocument();
    });
});
