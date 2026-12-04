import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FinancialsNotApplicable } from '@/app/[locale]/[symbol]/financials/_components/FinancialsNotApplicable';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { symbolHeadingName } from '@/views/symbol/ui/SymbolHeadingName';
import { symbolTabKeys } from '@/views/symbol/utils/symbolTabsConfig';

const NAME = 'S&P500 ETF, SPDR S&P 500 ETF Trust (SPY)';
const SPY = { symbol: 'SPY', name: 'SPDR S&P 500 ETF Trust' };

function view(category: 'etf' | 'index') {
    return (
        <FinancialsNotApplicable
            category={category}
            displayName={NAME}
            headingName={symbolHeadingName(NAME, 'SPY', 'S&P500 ETF')}
            symbol="SPY"
            marketProfile="us-equity"
            tabKeys={symbolTabKeys('us-equity', SPY)}
        />
    );
}

describe('FinancialsNotApplicable', () => {
    it('ETF: 거짓 장애 안내 대신 없는 이유와 펀더멘털로 가는 주 버튼을 보인다', () => {
        render(view('etf'));
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
            `${NAME} 재무제표`
        );
        expect(screen.getByText('ETF는 재무제표가 없어요')).toBeInTheDocument();
        expect(
            screen.getByText(
                '펀드 소개와 가격 흐름은 펀더멘털과 차트에서 볼 수 있어요.'
            )
        ).toBeInTheDocument();
        expect(
            screen.queryByText('재무 데이터를 일시적으로 불러올 수 없어요')
        ).not.toBeInTheDocument();
        const action = screen.getByRole('link', { name: '펀더멘털 보기' });
        expect(action).toHaveAttribute('href', '/SPY/fundamental');
        expect(action.className).toContain('bg-primary-600');
    });

    it('하단 링크는 탭 레일과 같아 재무제표를 가리키지 않는다', () => {
        const { container } = render(view('etf'));
        expect(container.querySelector('a[href="/SPY/financials"]')).toBeNull();
        expect(
            container.querySelector('a[href="/SPY/fundamental"]')
        ).not.toBeNull();
    });

    it('지수: 차트 탭으로 보낸다', () => {
        render(view('index'));
        expect(
            screen.getByText('지수는 재무제표가 없어요')
        ).toBeInTheDocument();
        expect(screen.getByRole('link', { name: '차트 보기' })).toHaveAttribute(
            'href',
            '/SPY'
        );
    });

    it.each([
        ['en', "ETFs don't have financial statements", 'View fundamentals'],
        ['ja', 'ETFには財務諸表がありません', 'ファンダメンタルズを見る'],
        ['zh', 'ETF没有财务报表', '查看基本面'],
    ] as const)('%s 로케일 문구', (locale, title, action) => {
        renderWithIntl(view('etf'), { locale });
        expect(screen.getByText(title)).toBeInTheDocument();
        expect(screen.getByRole('link', { name: action })).toBeInTheDocument();
    });
});
