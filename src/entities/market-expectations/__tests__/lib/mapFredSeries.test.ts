import { describe, expect, it } from 'vitest';
import { mapFredSeries } from '@/entities/market-expectations/lib/mapFredSeries';
import {
    EFFR_CSV,
    T10Y2Y_CSV,
} from '@/shared/api/fred/__tests__/fixtures/fredgraph';
import { parseFredCsv } from '@/shared/api/fred/fredCsv';
import { FRED_SERIES } from '@/shared/config/marketExpectations';

function mapped(id: string, csv: string) {
    const parsed = parseFredCsv(id, csv);
    if (!parsed.ok) throw new Error(`fixture did not parse: ${parsed.reason}`);
    const config = FRED_SERIES.find(series => series.id === id);
    if (config === undefined) throw new Error(`no config for ${id}`);
    return mapFredSeries(parsed.data, config);
}

describe('mapFredSeries (실응답 CSV)', () => {
    const item = mapped('T10Y2Y', T10Y2Y_CSV);

    it('최신 관측값을 채권시장 스칼라로 싣는다', () => {
        expect(item).toMatchObject({
            family: 'bond_implied',
            subject: 'fred:T10Y2Y',
            source: 'fred',
            sourceKind: 'bond_market',
            outcomes: null,
            scalar: { value: 0.14, unit: 'percent' },
            sourceRef: 'T10Y2Y',
        });
    });

    it('asOf는 수집 시각이 아니라 최신 관측일이다', () => {
        expect(item.asOf).toBe('2026-12-09T00:00:00.000Z');
    });

    it('1년 위치는 결측을 빼고 센다(최신 0.14는 13개 중 가장 작다)', () => {
        expect(item.scalar?.pctile1y).toBe(7.7);
    });

    it('정책금리 시리즈는 정책금리 가족이다', () => {
        expect(mapped('EFFR', EFFR_CSV)).toMatchObject({
            family: 'policy_rate',
            subject: 'fred:EFFR',
        });
    });
});
