import { render } from '@testing-library/react';
import { koMessage } from '@/shared/test-utils/koMessage';
import { SymbolHeaderPrice } from '@/views/symbol/ui/header/SymbolHeaderPrice';

const text = (node: Element | null) => node?.textContent ?? '';

describe('SymbolHeaderPrice', () => {
    it('가격, 등락률, 세션 날짜를 보인다', () => {
        const { container } = render(
            <SymbolHeaderPrice
                close={{
                    price: 195.7,
                    changePercent: 0.67,
                    date: '2026-12-21',
                }}
                marketProfile="us-equity"
            />
        );
        const line = text(container.querySelector('p'));
        expect(line).toContain('195.70');
        expect(line).toContain('+0.67%');
        expect(line).toContain('12월 21일 종가');
        expect(container.querySelector('time')).toHaveAttribute(
            'datetime',
            '2026-12-21'
        );
    });

    it('앞 봉이 없어 등락률을 모르면 가격과 날짜만 보인다', () => {
        const { container } = render(
            <SymbolHeaderPrice
                close={{
                    price: 70000,
                    changePercent: null,
                    date: '2026-12-21',
                }}
                marketProfile="kr-equity"
            />
        );
        const line = text(container.querySelector('p'));
        expect(line).toContain('70,000');
        expect(line).not.toContain('%');
    });

    it('반올림해 0이 되는 변화는 보합이다', () => {
        const { container } = render(
            <SymbolHeaderPrice
                close={{
                    price: 99999.5,
                    changePercent: -0.0005,
                    date: '2026-12-21',
                }}
                marketProfile="us-equity"
            />
        );
        const line = container.querySelector('p');
        expect(line).toHaveTextContent(koMessage('shared.ui.misc.flatChange'));
        expect(line?.innerHTML).not.toContain('text-ui-danger-text');
    });
});
