import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FlowsDegraded } from '@/app/[locale]/[symbol]/flows/FlowsDegraded';
import { koMessage } from '@/shared/test-utils/koMessage';

describe('FlowsDegraded', () => {
    it('h1은 하나이고 표시 이름을 담는다(SEO 계약)', () => {
        render(
            <FlowsDegraded
                displayName="애플"
                symbol="AAPL"
                krListing={false}
                isFund={false}
            />
        );
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
            '애플 기관과 공매도 수급'
        );
    });

    it('일시 장애 안내와 크로스링크를 그린다', () => {
        render(
            <FlowsDegraded
                displayName="애플"
                symbol="AAPL"
                krListing={false}
                isFund={false}
            />
        );
        expect(
            screen.getByText(koMessage('app.symbol.flows.degradedTitle'))
        ).toBeInTheDocument();
        expect(
            screen.getByRole('region', {
                name: koMessage('shared.ui.CrossLinkCards.next'),
            })
        ).toBeInTheDocument();
    });

    it('펀드면 종합 분석 링크의 설명에 실적이 없다', () => {
        render(
            <FlowsDegraded
                displayName="SPY"
                symbol="SPY"
                krListing={false}
                isFund
            />
        );
        expect(
            screen.getByText(
                koMessage('shared.crossLink.descriptionOverallFund')
            )
        ).toBeInTheDocument();
    });

    it('한국 종목은 DART 지분공시 제목과 안내를 쓴다', () => {
        render(
            <FlowsDegraded
                displayName="삼성전자"
                symbol="005930.KS"
                krListing
                isFund={false}
            />
        );
        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
            '삼성전자 대량보유와 임원 지분 공시'
        );
        expect(
            screen.getByText(/대량보유와 임원 지분 공시를 보실 수 있어요/)
        ).toBeInTheDocument();
    });
});
