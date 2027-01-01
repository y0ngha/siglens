import { render, screen, within } from '@testing-library/react';
import type { FundOverview } from '@/entities/fund-profile/model';
import { koMessage } from '@/shared/test-utils/koMessage';
import { FundHoldingsCard } from '@/widgets/fundamental/sections/fund/FundHoldingsCard';
import { FundNoticeCard } from '@/widgets/fundamental/sections/fund/FundNoticeCard';
import { FundOverviewCard } from '@/widgets/fundamental/sections/fund/FundOverviewCard';
import { FundWeightsCard } from '@/widgets/fundamental/sections/fund/FundWeightsCard';

const EMPTY: FundOverview = {
    issuer: null,
    expenseRatioPct: null,
    aum: null,
    nav: null,
    inceptionDate: null,
    assetClass: null,
    holdingsCount: null,
    tracks: null,
    leverage: null,
};
const rowsOf = (container: HTMLElement): (string | null)[][] =>
    [...container.querySelectorAll('dl > div')].map(row => [
        row.querySelector('dt')?.textContent ?? null,
        row.querySelector('dd')?.textContent ?? null,
    ]);

describe('FundOverviewCard', () => {
    it('값을 표기법에 맞춰 순서대로 싣고 기준일을 적는다', () => {
        const { container } = render(
            <FundOverviewCard
                symbol="SOXL"
                overview={{
                    issuer: 'Direxion',
                    expenseRatioPct: 0.0945,
                    aum: 12_841_663_210,
                    nav: 41.27816,
                    inceptionDate: '2010-03-11',
                    assetClass: 'Equity',
                    holdingsCount: 1234,
                    tracks: 'S&P 500',
                    leverage: 3,
                }}
                asOf="2026-12-31T23:25:40.088Z"
            />
        );
        expect(rowsOf(container)).toEqual([
            ['운용사', 'Direxion'],
            ['총보수', '0.0945%'],
            ['순자산', 'US$128.4억'],
            ['기준가', 'US$41.28'],
            ['상장일', '2010년 3월 11일'],
            ['자산 종류', '주식'],
            ['보유 종목 수', '1,234'],
            ['따라가는 지수', 'S&P 500'],
            ['하루 수익률 배수', '3배'],
        ]);
        expect(screen.getByText('2026년 12월 31일 기준')).toBeInTheDocument();
    });

    it('모르는 값의 줄은 빼고, 표에 없는 이름은 원문을 쓴다', () => {
        const { container } = render(
            <FundOverviewCard
                symbol="069500.KS"
                overview={{
                    ...EMPTY,
                    assetClass: 'Multi-Asset',
                    tracks: 'Gold',
                    leverage: -2,
                }}
                asOf={null}
            />
        );
        expect(rowsOf(container)).toEqual([
            ['자산 종류', 'Multi-Asset'],
            ['따라가는 지수', '금'],
            ['하루 수익률 배수', '-2배'],
        ]);
        expect(screen.queryByText(/기준$/)).toBeNull();
    });

    it('값이 하나도 없으면 그리지 않는다', () => {
        const { container } = render(
            <FundOverviewCard symbol="SPY" overview={EMPTY} asOf="2026-12-31" />
        );
        expect(container).toBeEmptyDOMElement();
    });
});

describe('FundHoldingsCard', () => {
    const MIX = { stockPct: -36.41, bondPct: 0, cashPct: 136.41, otherPct: 0 };

    it('종목 화면이 있는 심볼만 링크하고 하이픈 표기를 우리 표기로 바꾼다', () => {
        render(
            <FundHoldingsCard
                holdings={[
                    { symbol: 'NVDA', name: 'NVIDIA Corp', weightPct: 7.2 },
                    { symbol: 'BRK-B', name: null, weightPct: 1.7 },
                    { symbol: 'ZZZZQ', name: 'Unknown', weightPct: 1 },
                    { symbol: null, name: 'Cash Fund', weightPct: 0.5 },
                ]}
                assetMix={null}
            />
        );
        expect(screen.getByRole('link', { name: 'NVDA' })).toHaveAttribute(
            'href',
            '/NVDA'
        );
        expect(screen.getByRole('link', { name: 'BRK.B' })).toHaveAttribute(
            'href',
            '/BRK.B'
        );
        expect(screen.getAllByRole('link')).toHaveLength(2);
        const rows = screen.getAllByRole('row').slice(1);
        expect(
            rows.map(row =>
                within(row)
                    .getAllByRole('cell')
                    .map(cell => cell.textContent)
            )
        ).toEqual([
            ['NVDA', 'NVIDIA Corp', '7.20%'],
            ['BRK.B', '-', '1.70%'],
            ['ZZZZQ', 'Unknown', '1.00%'],
            ['-', 'Cash Fund', '0.50%'],
        ]);
    });

    it('보유 종목이 없으면 자산 구성 한 줄을 그린다', () => {
        render(<FundHoldingsCard holdings={[]} assetMix={MIX} />);
        expect(
            screen.getByRole('heading', {
                name: koMessage('widgets.fundamental.fund.assetMix.heading'),
            })
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                '주식 -36.41%, 채권 0.00%, 현금 136.41%, 기타 0.00%'
            )
        ).toBeInTheDocument();
        expect(screen.queryByRole('table')).toBeNull();
    });

    it('둘 다 없으면 그리지 않는다', () => {
        const { container } = render(
            <FundHoldingsCard holdings={[]} assetMix={null} />
        );
        expect(container).toBeEmptyDOMElement();
    });
});

describe('FundWeightsCard', () => {
    const SECTORS = [
        { name: 'Technology', weightPct: 33.46 },
        { name: 'Space', weightPct: 1 },
    ];
    const COUNTRIES = [{ name: 'United States', weightPct: 99.48 }];

    it('두 표를 접어 둔 채 HTML에 남긴다', () => {
        const { container } = render(
            <FundWeightsCard
                sectorWeights={SECTORS}
                countryWeights={COUNTRIES}
            />
        );
        const folds = [...container.querySelectorAll('details')];
        expect(folds.map(fold => fold.open)).toEqual([false, false]);
        expect(folds[0]?.textContent).toContain(
            koMessage('widgets.fundamental.fund.weights.sectors')
        );
        expect(folds[0]?.textContent).toContain('기술33.46%');
        expect(folds[0]?.textContent).toContain('Space1.00%');
        expect(folds[1]?.textContent).toContain(
            koMessage('widgets.fundamental.fund.weights.countries')
        );
        expect(folds[1]?.textContent).toContain('United States99.48%');
    });

    it('목록이 없는 표는 그리지 않는다', () => {
        const { container, rerender } = render(
            <FundWeightsCard sectorWeights={[]} countryWeights={COUNTRIES} />
        );
        expect(container.querySelectorAll('details')).toHaveLength(1);
        rerender(
            <FundWeightsCard sectorWeights={SECTORS} countryWeights={[]} />
        );
        expect(container.querySelectorAll('details')).toHaveLength(1);
        rerender(<FundWeightsCard sectorWeights={[]} countryWeights={[]} />);
        expect(container).toBeEmptyDOMElement();
    });
});

describe('FundNoticeCard', () => {
    it('문장과, 있으면 다음 행동을 그린다', () => {
        const message = koMessage('app.symbol.FundPage.empty');
        const { rerender } = render(<FundNoticeCard message={message} />);
        expect(screen.getByText(message)).toBeInTheDocument();
        expect(screen.queryByRole('button')).toBeNull();
        rerender(
            <FundNoticeCard
                message={message}
                action={<button type="button">차트</button>}
            />
        );
        expect(
            screen.getByRole('button', { name: '차트' })
        ).toBeInTheDocument();
    });
});
