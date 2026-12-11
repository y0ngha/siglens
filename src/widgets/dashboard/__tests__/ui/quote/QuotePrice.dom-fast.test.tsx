import { render, screen } from '@testing-library/react';
import { koMessage } from '@/shared/test-utils/koMessage';
import { QuotePrice } from '@/widgets/dashboard/ui/quote/QuotePrice';

describe('QuotePrice', () => {
    it('통화 기호와 천 단위 구분된 가격을 그린다', () => {
        render(<QuotePrice price={1234.5} currencySymbol="$" />);
        expect(screen.getByText('$1,234.5')).toBeInTheDocument();
    });

    it('시장의 통화 기호를 그대로 쓴다', () => {
        render(<QuotePrice price={70000} currencySymbol="₩" />);
        expect(screen.getByText('₩70,000')).toBeInTheDocument();
    });
});

describe('QuotePrice 소수 자릿수 고정', () => {
    it('자릿수를 넘기지 않으면 끝자리 0을 접는다(기본 표기 그대로)', () => {
        render(<QuotePrice price={773.8} currencySymbol="" />);
        expect(screen.getByText('773.8')).toBeInTheDocument();
    });

    it('자릿수를 넘기면 기호가 없는 지수 포인트도 그 자릿수로 맞춘다', () => {
        render(
            <QuotePrice price={773.8} currencySymbol="" fractionDigits={2} />
        );
        expect(screen.getByText('773.80')).toBeInTheDocument();
    });

    it('통화 기호와 천 단위 구분자를 함께 쓰고 센트 경계를 공용 반올림으로 맞춘다', () => {
        render(
            <QuotePrice
                price={1234.005}
                currencySymbol="$"
                fractionDigits={2}
            />
        );
        expect(screen.getByText('$1,234.01')).toBeInTheDocument();
    });

    it('0을 넘기면 소수 없이 반올림한다', () => {
        render(
            <QuotePrice price={85340.4} currencySymbol="₩" fractionDigits={0} />
        );
        expect(screen.getByText('₩85,340')).toBeInTheDocument();
    });
});

describe('QuotePrice 가격 0', () => {
    describe('시세 조회 실패로 가격이 0일 때', () => {
        it('통화 기호와 0 대신 -를 그리고 스크린리더에는 시세 없음을 알린다', () => {
            render(<QuotePrice price={0} currencySymbol="₩" />);
            expect(screen.getByText('-')).toHaveAttribute(
                'aria-hidden',
                'true'
            );
            expect(
                screen.getByText(
                    koMessage('widgets.dashboard.QuotePrice.unavailable')
                )
            ).toHaveClass('sr-only');
            expect(screen.queryByText(/₩/)).not.toBeInTheDocument();
        });
    });
});
