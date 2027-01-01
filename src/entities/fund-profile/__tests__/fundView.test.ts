import { describe, expect, it } from 'vitest';
import { ETF_WEIGHTS_MAX, FUND_HOLDINGS_MAX } from '../lib/fundComposition';
import {
    buildFundView,
    hasFundOverview,
    hasIndexableFundFacts,
} from '../lib/fundView';
import type { FundView } from '../model';
import {
    BOND_HOLDINGS,
    BOND_PROFILE,
    EQUITY_HOLDINGS,
    EQUITY_PROFILE,
} from './fundFixtures';

const equity = buildFundView(
    { profile: EQUITY_PROFILE, funds: EQUITY_HOLDINGS },
    { kind: 'etf', tracks: 'S&P 500' }
);

describe('buildFundView', () => {
    it('주식 펀드는 개요, 상위 보유 종목, 비중을 싣고 자산 구성은 뺀다', () => {
        expect(equity.overview).toEqual({
            issuer: 'Sample Advisors',
            expenseRatioPct: 0.0945,
            aum: 612_345_000_000,
            nav: 601.23,
            inceptionDate: '1993-01-22',
            assetClass: 'Equity',
            holdingsCount: 503,
            tracks: 'S&P 500',
            leverage: null,
        });
        expect(equity.holdings).toEqual(
            EQUITY_HOLDINGS.holdings.slice(0, FUND_HOLDINGS_MAX)
        );
        expect(equity.assetMix).toBeNull();
        expect(equity.sectorWeights).toEqual([
            { name: 'Technology', weightPct: 33.46 },
            { name: 'Healthcare', weightPct: 10.2 },
        ]);
        expect(equity.countryWeights).toEqual([
            { name: 'United States', weightPct: 99.48 },
        ]);
        expect(equity.asOf).toBe('2026-12-31T03:25:40.088Z');
    });

    it('국가 목록은 상한까지만 싣는다', () => {
        const countryWeights = Array.from(
            { length: ETF_WEIGHTS_MAX + 3 },
            (_, i) => ({ name: `C${i}`, weightPct: 20 - i })
        );
        expect(
            buildFundView(
                { profile: { ...EQUITY_PROFILE, countryWeights }, funds: null },
                undefined
            ).countryWeights
        ).toHaveLength(ETF_WEIGHTS_MAX);
    });

    it('주식 밖 자산을 담는 펀드는 보유 종목과 섹터 대신 자산 구성을 싣는다', () => {
        const bond = buildFundView(
            { profile: BOND_PROFILE, funds: BOND_HOLDINGS },
            { kind: 'etf' }
        );
        expect(bond.holdings).toEqual([]);
        expect(bond.sectorWeights).toEqual([]);
        expect(bond.assetMix).toEqual(BOND_HOLDINGS.assetMix);
        expect(bond.countryWeights).toHaveLength(1);
    });

    it('공급자 데이터가 없으면 이름에서 읽은 값만 남는다', () => {
        const korean = buildFundView(
            { profile: null, funds: null },
            { kind: 'inverse_etf', leverage: -2, tracks: 'KOSPI 200' }
        );
        expect(korean.overview).toMatchObject({
            tracks: 'KOSPI 200',
            leverage: -2,
            issuer: null,
        });
        expect(korean).toMatchObject({
            holdings: [],
            assetMix: null,
            sectorWeights: [],
            countryWeights: [],
            asOf: null,
        });
        expect(hasFundOverview(korean)).toBe(true);
        expect(
            hasFundOverview(
                buildFundView({ profile: null, funds: null }, { kind: 'etf' })
            )
        ).toBe(false);
    });
});

describe('0이나 음수로 온 값', () => {
    const zeros = buildFundView(
        {
            profile: {
                ...EQUITY_PROFILE,
                aum: 0,
                nav: -1,
                holdingsCount: 0,
                expenseRatioPct: 0,
            },
            funds: EQUITY_HOLDINGS,
        },
        undefined
    );

    it('순자산, 기준가, 보유 종목 수는 없는 값이고 보수 0%는 값이다', () => {
        expect(zeros.overview).toMatchObject({
            aum: null,
            nav: null,
            holdingsCount: null,
            expenseRatioPct: 0,
        });
    });

    it('음수 보수는 없는 값이다', () => {
        expect(
            buildFundView(
                {
                    profile: { ...EQUITY_PROFILE, expenseRatioPct: -0.1 },
                    funds: null,
                },
                undefined
            ).overview.expenseRatioPct
        ).toBeNull();
    });

    it('순자산 0은 색인 조건의 값으로 세지 않는다', () => {
        expect(hasIndexableFundFacts(zeros)).toBe(true);
        expect(
            hasIndexableFundFacts({
                ...zeros,
                overview: { ...zeros.overview, inceptionDate: null },
            })
        ).toBe(false);
    });
});

describe('hasIndexableFundFacts', () => {
    const withOverview = (over: Partial<FundView['overview']>): FundView => ({
        ...equity,
        overview: { ...equity.overview, ...over },
    });

    it.each([
        ['셋 다 있음', {}, true],
        ['총보수 없음', { expenseRatioPct: null }, true],
        ['순자산 없음', { aum: null }, true],
        ['상장일 없음', { inceptionDate: null }, true],
        ['상장일만 있음', { expenseRatioPct: null, aum: null }, false],
        ['총보수만 있음', { aum: null, inceptionDate: null }, false],
    ])('보유 종목이 있을 때 %s → %s', (_label, over, expected) => {
        expect(hasIndexableFundFacts(withOverview(over))).toBe(expected);
    });

    it('보유 종목이 없으면 개요 값이 다 있어도 색인하지 않는다', () => {
        expect(hasIndexableFundFacts({ ...equity, holdings: [] })).toBe(false);
    });
});
