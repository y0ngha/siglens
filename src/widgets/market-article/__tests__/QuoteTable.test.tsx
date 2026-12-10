import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FIXTURE_SECTORS } from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import type { QuoteRow } from '@/entities/market-article/model';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { QuoteTable } from '../ui/QuoteTable';

const LABELS = {
    caption: '섹터 ETF 종가와 등락률',
    name: '이름',
    price: '종가',
    change: '등락률',
};

function renderTable(rows: readonly QuoteRow[], linkSymbols = true) {
    return renderWithIntl(
        <QuoteTable
            labels={LABELS}
            rows={rows}
            currencySymbol="$"
            linkSymbols={linkSymbols}
        />
    );
}

describe('QuoteTable', () => {
    it('운영 형태(반올림 전 실수)의 값을 소수 둘째 자리까지 읽기 좋게 보인다', () => {
        renderTable(FIXTURE_SECTORS);

        const row = screen.getByRole('row', { name: /기술/ });
        // 0.4511111… → +0.45%, 241.8 → $241.8 (가격은 최대 소수 둘째 자리).
        expect(within(row).getByText('+0.45%')).toBeInTheDocument();
        expect(within(row).getByText('$241.8')).toBeInTheDocument();
        expect(
            within(screen.getByRole('row', { name: /에너지/ })).getByText(
                '-0.91%'
            )
        ).toBeInTheDocument();
    });

    it('방향은 색만이 아니라 부호 글자로도 말한다', () => {
        renderTable(FIXTURE_SECTORS);

        expect(screen.getByText('+0.45%')).toHaveClass('text-ui-success-text');
        expect(screen.getByText('-0.34%')).toHaveClass('text-ui-danger-text');
    });

    it('종목 이름은 "이름 (코드)"이고 종목 페이지로 잇는다', () => {
        renderTable(FIXTURE_SECTORS);

        expect(
            screen.getByRole('link', { name: '기술 (XLK)' })
        ).toHaveAttribute('href', '/XLK');
    });

    it('linkSymbols=false면 링크 없이 글자만 둔다(금 선물은 종목 페이지가 없다)', () => {
        renderTable(
            [
                {
                    symbol: 'GCUSD',
                    nameKo: '금',
                    price: 4021.3,
                    changePct: 0.62,
                    asOf: null,
                },
            ],
            false
        );

        expect(screen.queryByRole('link')).not.toBeInTheDocument();
        expect(screen.getByText('금 (GCUSD)')).toBeInTheDocument();
    });

    it('가격 0은 조회 실패라 $0이 아니라 -로 그린다', () => {
        renderTable([
            {
                symbol: 'XLK',
                nameKo: '기술',
                price: 0,
                changePct: 0,
                asOf: null,
            },
        ]);

        const row = screen.getByRole('row', { name: /기술/ });
        expect(within(row).getAllByText('-')).toHaveLength(2);
        expect(within(row).queryByText('$0')).not.toBeInTheDocument();
    });

    it('표 이름은 스크린리더용 caption이고 열 머리글을 가진다', () => {
        renderTable(FIXTURE_SECTORS);

        expect(
            screen.getByRole('table', { name: LABELS.caption })
        ).toBeInTheDocument();
        expect(
            screen.getAllByRole('columnheader').map(h => h.textContent)
        ).toEqual([LABELS.name, LABELS.price, LABELS.change]);
    });
});
