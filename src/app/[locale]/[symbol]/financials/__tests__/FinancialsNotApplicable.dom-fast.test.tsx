import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FinancialsNotApplicable } from '@/app/[locale]/[symbol]/financials/_components/FinancialsNotApplicable';
import { koMessage } from '@/shared/test-utils/koMessage';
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
            tabKeys={symbolTabKeys('us-equity', SPY, undefined)}
        />
    );
}

describe('FinancialsNotApplicable', () => {
    it('ETF: 거짓 장애 안내 대신 없는 이유와 펀드 탭으로 가는 주 버튼을 보인다', () => {
        render(view('etf'));
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
            `${NAME} 재무제표`
        );
        expect(
            screen.getByText(
                koMessage('app.symbol.FinancialsNotApplicable.etfTitle')
            )
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                koMessage('app.symbol.FinancialsNotApplicable.etfBody')
            )
        ).toBeInTheDocument();
        expect(
            screen.queryByText(
                koMessage('app.symbol.FinancialsDegraded.595d2d')
            )
        ).not.toBeInTheDocument();
        const action = screen.getByRole('link', {
            name: koMessage('app.symbol.FinancialsNotApplicable.etfAction'),
        });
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

    it('문구가 탭 줄과 같은 이름(펀드)으로 부르고, 하단 링크도 펀드용이다', () => {
        render(view('etf'));
        const tab = koMessage('shared.symbolTab.fundGroup');
        expect(screen.getByText(/펀드 소개는/)).toHaveTextContent(`${tab} 탭`);
        expect(
            screen.getByRole('link', {
                name: koMessage('shared.crossLink.titleFundamentalFund'),
            })
        ).toHaveAttribute('href', '/SPY/fundamental');
    });

    it('한국 상장 ETF: 펀드 탭이 없으므로 차트 탭으로 보내고 펀드 탭을 말하지 않는다', () => {
        const KR = { symbol: '069500.KS', name: 'KODEX 200' };
        const { container } = render(
            <FinancialsNotApplicable
                category="etf"
                displayName="KODEX 200"
                headingName={symbolHeadingName('KODEX 200', KR.symbol, null)}
                symbol={KR.symbol}
                marketProfile="kr-equity"
                tabKeys={symbolTabKeys('kr-equity', KR, 'etf')}
            />
        );
        expect(
            screen.getByText(
                koMessage('app.symbol.FinancialsNotApplicable.etfChartBody')
            )
        ).toBeInTheDocument();
        expect(
            screen.getByRole('link', {
                name: koMessage(
                    'app.symbol.FinancialsNotApplicable.indexAction'
                ),
            })
        ).toHaveAttribute('href', '/069500.KS');
        expect(container.querySelector('a[href$="/fundamental"]')).toBeNull();
        expect(container).not.toHaveTextContent('펀드 탭');
    });

    it('지수: 차트 탭으로 보낸다', () => {
        render(view('index'));
        expect(
            screen.getByText(
                koMessage('app.symbol.FinancialsNotApplicable.indexTitle')
            )
        ).toBeInTheDocument();
        expect(
            screen.getByRole('link', {
                name: koMessage(
                    'app.symbol.FinancialsNotApplicable.indexAction'
                ),
            })
        ).toHaveAttribute('href', '/SPY');
    });

    it.each([
        ['en', "ETFs don't have financial statements", 'View fund details'],
        ['ja', 'ETFには財務諸表がありません', 'ファンド情報を見る'],
        ['zh', 'ETF没有财务报表', '查看基金信息'],
    ] as const)('%s 로케일 문구', (locale, title, action) => {
        renderWithIntl(view('etf'), { locale });
        expect(screen.getByText(title)).toBeInTheDocument();
        expect(screen.getByRole('link', { name: action })).toBeInTheDocument();
    });
});
