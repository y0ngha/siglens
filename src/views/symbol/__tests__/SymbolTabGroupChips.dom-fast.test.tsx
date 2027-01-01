import { render, screen } from '@testing-library/react';
import { koMessage } from '@/shared/test-utils/koMessage';
import { SymbolTabGroupChips } from '@/views/symbol/ui/SymbolTabGroupChips';
import { symbolTabKeys } from '@/views/symbol/utils/symbolTabsConfig';

const US_KEYS = symbolTabKeys(
    'us-equity',
    {
        symbol: 'NFLX',
        name: 'Netflix, Inc.',
    },
    undefined
);

describe('SymbolTabGroupChips', () => {
    it('수급 칸의 구성원을 묶음 순서대로 그리고 지금 페이지 칩만 링크가 아닌 aria-current다', () => {
        render(
            <SymbolTabGroupChips
                symbol="nflx"
                current="options"
                tabKeys={US_KEYS}
            />
        );
        const nav = screen.getByRole('navigation', {
            name: koMessage('shared.symbolTab.flowGroup'),
        });
        expect(Array.from(nav.children, child => child.textContent)).toEqual([
            koMessage('shared.symbolTab.flowsChip'),
            koMessage('shared.symbolTab.options'),
            koMessage('shared.symbolTab.congress'),
        ]);

        const current = screen.getByText(koMessage('shared.symbolTab.options'));
        expect(current.tagName).toBe('SPAN');
        expect(current).toHaveAttribute('aria-current', 'page');

        expect(
            screen.getByRole('link', {
                name: koMessage('shared.symbolTab.flowsChip'),
            })
        ).toHaveAttribute('href', '/NFLX/flows');
        expect(
            screen.getByRole('link', {
                name: koMessage('shared.symbolTab.congress'),
            })
        ).toHaveAttribute('href', '/NFLX/congress');
    });

    it('수급 칩은 칸 이름(수급)과 다른 "투자자 수급"이다', () => {
        render(
            <SymbolTabGroupChips
                symbol="NFLX"
                current="flows"
                tabKeys={US_KEYS}
            />
        );
        expect(
            screen.getByText(koMessage('shared.symbolTab.flowsChip'))
        ).toHaveAttribute('aria-current', 'page');
        expect(
            screen.queryByText(koMessage('shared.symbolTab.flowGroup'), {
                selector: 'span, a',
            })
        ).toBeNull();
    });

    it('기업 칸은 펀더멘털·재무제표 칩이다', () => {
        render(
            <SymbolTabGroupChips
                symbol="NFLX"
                current="fundamental"
                tabKeys={US_KEYS}
            />
        );
        expect(
            screen.getByRole('link', {
                name: koMessage('shared.symbolTab.financials'),
            })
        ).toHaveAttribute('href', '/NFLX/financials');
        expect(
            screen.getByText(koMessage('shared.symbolTab.fundamental'))
        ).toHaveAttribute('aria-current', 'page');
    });

    it.each([
        [
            '한국 주식의 수급(구성원 하나)',
            'flows',
            symbolTabKeys(
                'kr-equity',
                {
                    symbol: '005930.KS',
                    name: 'Samsung Electronics',
                },
                undefined
            ),
        ],
        [
            '미국 ETF의 기업(구성원 하나)',
            'fundamental',
            symbolTabKeys(
                'us-equity',
                {
                    symbol: 'SPY',
                    name: 'SPDR S&P 500 ETF Trust',
                },
                undefined
            ),
        ],
        ['칸에 없는 탭(내 위치)', 'position', US_KEYS],
    ] as const)('%s이면 아무것도 그리지 않는다', (_case, current, tabKeys) => {
        const { container } = render(
            <SymbolTabGroupChips
                symbol="AAPL"
                current={current}
                tabKeys={tabKeys}
            />
        );
        expect(container).toBeEmptyDOMElement();
    });
});
