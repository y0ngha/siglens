import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
    FIXTURE_SECTORS,
    FIXTURE_V2_ASSETS,
} from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import type { QuoteRow } from '@/entities/market-article/model';
import { articleAssetPricePrefix } from '@/shared/config/marketArticle';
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
        // 0.4511111… → +0.45%, 241.8 → $241.80 (가격은 소수 둘째 자리로 맞춘다).
        expect(within(row).getByText('+0.45%')).toBeInTheDocument();
        expect(within(row).getByText('$241.80')).toBeInTheDocument();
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
        // 종목 페이지로 잇지 않는 행의 코드(`GCUSD`)는 내부 표기라 독자에게 뜻이 없어 이름만 보인다.
        expect(screen.getByText('금')).toBeInTheDocument();
        expect(screen.queryByText(/GCUSD/)).not.toBeInTheDocument();
    });

    it('linkSymbols=false여도 showSymbolCode=true로 코드를 보일 수 있다', () => {
        renderWithIntl(
            <QuoteTable
                labels={LABELS}
                rows={[
                    {
                        symbol: 'GCUSD',
                        nameKo: '금',
                        price: 4021.3,
                        changePct: 0.62,
                        asOf: null,
                    },
                ]}
                currencySymbol="$"
                linkSymbols={false}
                showSymbolCode
            />
        );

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

describe('QuoteTable: 전 거래일 같은 시각 대비 열 (스냅샷 v2)', () => {
    const V2_LABELS = { ...LABELS, vsSameTime: '전 거래일 같은 시각 대비' };

    function renderAssets(labels: typeof V2_LABELS | typeof LABELS) {
        return renderWithIntl(
            <QuoteTable
                labels={labels}
                rows={FIXTURE_V2_ASSETS}
                currencySymbol="$"
                currencyFor={symbol => articleAssetPricePrefix(symbol, '$')}
                linkSymbols={false}
            />
        );
    }

    it('값이 있는 행이 있고 라벨이 있으면 열을 더하고 값은 부호와 함께 소수 둘째 자리로 보인다', () => {
        renderAssets(V2_LABELS);

        expect(
            screen.getAllByRole('columnheader').map(h => h.textContent)
        ).toEqual([
            V2_LABELS.name,
            V2_LABELS.price,
            V2_LABELS.change,
            V2_LABELS.vsSameTime,
        ]);
        const wti = screen.getByRole('row', { name: /WTI/ });
        expect(within(wti).getByText('-1.36%')).toHaveClass(
            'text-ui-danger-text'
        );
        expect(
            within(screen.getByRole('row', { name: /천연가스/ })).getByText(
                '+4.55%'
            )
        ).toHaveClass('text-ui-success-text');
    });

    it('값이 없는 행은 이 열만 -로 두고 나머지 열은 그대로 그린다', () => {
        renderAssets(V2_LABELS);

        const dollar = screen.getByRole('row', { name: /달러 인덱스/ });
        expect(within(dollar).getByText('+0.10%')).toBeInTheDocument();
        expect(
            within(dollar)
                .getAllByRole('cell')
                .map(c => c.textContent)
        ).toEqual(['104.25', '+0.10%', '-']);
    });

    it('새 자산 행을 모두 보인다', () => {
        renderAssets(V2_LABELS);

        expect(
            screen
                .getAllByRole('row')
                .slice(1)
                .map(r => r.firstChild?.textContent)
        ).toEqual([
            '금',
            '나스닥 100',
            'WTI',
            '천연가스',
            '달러 인덱스',
            '원/달러',
            '비트코인',
        ]);
    });

    it('가격 앞 기호는 자산마다 다르다: 지수·달러 인덱스는 없음, 환율은 원, 나머지는 달러', () => {
        renderAssets(V2_LABELS);

        const priceOf = (name: RegExp) =>
            within(screen.getByRole('row', { name })).getAllByRole('cell')[0]
                .textContent;
        expect({
            gold: priceOf(/^금/),
            ndx: priceOf(/나스닥 100/),
            wti: priceOf(/WTI/),
            dollar: priceOf(/달러 인덱스/),
            krw: priceOf(/원\/달러/),
            btc: priceOf(/비트코인/),
        }).toEqual({
            gold: '$4,021.30',
            ndx: '21,500.5',
            wti: '$58.20',
            dollar: '104.25',
            krw: '₩1,432.50',
            btc: '$101,250.75',
        });
    });

    it('v1 글(값이 있는 행이 없다)은 라벨을 넘겨도 열이 없다', () => {
        renderWithIntl(
            <QuoteTable
                labels={V2_LABELS}
                rows={FIXTURE_SECTORS}
                currencySymbol="$"
                linkSymbols
            />
        );

        expect(
            screen.getAllByRole('columnheader').map(h => h.textContent)
        ).toEqual([LABELS.name, LABELS.price, LABELS.change]);
    });

    it('라벨을 안 넘기면 값이 있어도 열을 그리지 않는다', () => {
        renderAssets(LABELS);

        expect(screen.getAllByRole('columnheader')).toHaveLength(3);
    });

    describe('원화 업종 표', () => {
        const ROWS: QuoteRow[] = [
            {
                symbol: '091160.KS',
                nameKo: '반도체',
                price: 85_340,
                changePct: 1.2,
                asOf: null,
            },
        ];

        function renderKrw(options: {
            priceFractionDigits?: number;
            showSymbolCode?: boolean;
        }) {
            return renderWithIntl(
                <QuoteTable
                    labels={LABELS}
                    rows={ROWS}
                    currencySymbol="₩"
                    linkSymbols={false}
                    {...options}
                />
            );
        }

        it('원 단위로 소수 없이 보이고 종목 코드를 숨기면 이름만 보인다', () => {
            renderKrw({ priceFractionDigits: 0, showSymbolCode: false });

            const row = screen.getByRole('row', { name: /반도체/ });
            expect(within(row).getByText('₩85,340')).toBeInTheDocument();
            expect(within(row).getByText('반도체')).toBeInTheDocument();
            expect(screen.queryByText(/091160/)).not.toBeInTheDocument();
        });

        it('옵션이 없으면 소수 둘째 자리로 보이고, 종목 페이지로 잇지 않는 행은 코드를 숨긴다', () => {
            renderKrw({});

            expect(screen.getByText('₩85,340.00')).toBeInTheDocument();
            expect(screen.getByText('반도체')).toBeInTheDocument();
            expect(screen.queryByText(/091160/)).not.toBeInTheDocument();
        });
    });
});
