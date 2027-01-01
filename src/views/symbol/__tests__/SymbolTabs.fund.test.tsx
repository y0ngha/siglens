vi.mock('next/navigation', async importOriginal => ({
    ...(await importOriginal<typeof import('next/navigation')>()),
    usePathname: () => '/100000.KS/financials',
}));
const { mockAssetInfo } = vi.hoisted(() => ({ mockAssetInfo: vi.fn() }));
vi.mock('@/entities/ticker/hooks/useAssetInfo', () => ({
    useAssetInfo: mockAssetInfo,
}));

import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { InstrumentKind } from '@/entities/ticker/lib/fundKind';
import { koMessage } from '@/shared/test-utils/koMessage';
import { SymbolTabs } from '@/views/symbol/SymbolTabs';
import { SymbolTabGroupChips } from '@/views/symbol/ui/SymbolTabGroupChips';
import { symbolTabKeys } from '@/views/symbol/utils/symbolTabsConfig';

const KR_LISTED = {
    symbol: '100000.KS',
    name: 'KODEX 200',
    marketProfile: 'kr-equity',
} as const;
const COMPANY = koMessage('shared.symbolTab.company');
const FUND = koMessage('shared.symbolTab.fundGroup');

const companyTab = () => screen.getByRole('link', { name: COMPANY });
const fundTab = () => screen.getByRole('link', { name: FUND });

/** 기업 칸은 펀더멘털과 재무제표를 묶는다. 재무제표 주소에서 칸이 켜지는지가 그 탭이 목록에 있는지를 말한다. */
describe('SymbolTabs: 상품 종류', () => {
    beforeEach(() => {
        mockAssetInfo.mockReturnValue(KR_LISTED);
    });

    it('펀드면 칸 이름이 펀드이고 재무제표 탭이 빠진다', () => {
        render(<SymbolTabs symbol="100000.KS" instrumentKind="etf" />);
        expect(fundTab()).toHaveAttribute('href', '/100000.KS/fundamental');
        expect(fundTab()).not.toHaveAttribute('aria-current');
        expect(screen.queryByText(COMPANY)).toBeNull();
    });

    it('ETF 목록의 종목은 상품 종류를 몰라도 펀드다', () => {
        mockAssetInfo.mockReturnValue({ symbol: 'SPY', name: 'SPY' });
        render(<SymbolTabs symbol="SPY" />);
        expect(fundTab()).toHaveAttribute('href', '/SPY/fundamental');
    });

    it('지수는 재무제표 탭이 없어도 펀드가 아니다', () => {
        mockAssetInfo.mockReturnValue({
            symbol: 'SPX',
            name: 'S&P 500 Index',
            fmpSymbol: '^GSPC',
        });
        render(<SymbolTabs symbol="SPX" />);
        expect(companyTab()).toBeInTheDocument();
        expect(screen.queryByText(FUND)).toBeNull();
    });

    /** 줄과 칩 줄이 같은 판정으로 그려지는가. 칩 줄은 구성원이 둘 이상일 때만 칸 이름을 말한다. */
    it.each<[InstrumentKind, string, string | null]>([
        ['stock', COMPANY, COMPANY],
        ['etf', FUND, null],
        ['etn', FUND, null],
        ['leveraged_etf', FUND, null],
    ])('%s: 탭 줄과 칩 줄의 칸 이름이 어긋나지 않는다', (kind, rail, chips) => {
        render(<SymbolTabs symbol="100000.KS" instrumentKind={kind} />);
        expect(screen.getByRole('link', { name: rail })).toBeInTheDocument();

        const { container } = render(
            <SymbolTabGroupChips
                symbol="100000.KS"
                current="fundamental"
                tabKeys={symbolTabKeys('kr-equity', KR_LISTED, kind)}
            />
        );
        expect(
            container.querySelector('nav')?.getAttribute('aria-label') ?? null
        ).toBe(chips);
    });

    it('회사거나 종류를 모르면 재무제표 탭이 기업 칸에 있다', () => {
        const { rerender } = render(
            <SymbolTabs symbol="100000.KS" instrumentKind="stock" />
        );
        expect(companyTab()).toHaveAttribute('aria-current', 'true');
        rerender(<SymbolTabs symbol="100000.KS" />);
        expect(companyTab()).toHaveAttribute('aria-current', 'true');
    });
});
