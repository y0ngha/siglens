import { describe, expect, it } from 'vitest';
import { mapCftcPositions } from '@/entities/market-expectations/lib/mapCftcPositions';
import tff from '@/shared/api/cftc/__tests__/fixtures/tff.json';
import type { CftcPositionRow } from '@/shared/api/cftc/cftc.types';
import { mapTffRows } from '@/shared/api/cftc/cftcClient';
import {
    CFTC_DISAGGREGATED_CONTRACTS,
    CFTC_TFF_CONTRACTS,
} from '@/shared/config/marketExpectations';

function rowsOf(): CftcPositionRow[] {
    const result = mapTffRows(tff);
    if (!result.ok) throw new Error(`fixture did not map: ${result.reason}`);
    return result.data;
}

const sp500 = CFTC_TFF_CONTRACTS.find(c => c.code === '13874A');
if (sp500 === undefined) throw new Error('S&P config missing');

describe('mapCftcPositions (TFF 실응답)', () => {
    const item = mapCftcPositions(rowsOf(), sp500);

    it('가장 최근 주의 순포지션(롱 − 숏)을 싣는다', () => {
        expect(item).toMatchObject({
            family: 'positioning',
            subject: 'cftc:13874A',
            source: 'cftc',
            sourceKind: 'cftc',
            market: 'us',
            outcomes: null,
            scalar: { value: 181_845 - 430_205, unit: 'contracts' },
        });
    });

    it('asOf는 보고 기준일이고 미결제약정을 유동성에 싣는다', () => {
        expect(item?.asOf).toBe('2026-12-01T00:00:00.000Z');
        expect(item?.liquidity.openInterest).toEqual(expect.any(Number));
    });

    it('받은 주 안의 위치를 센다(최신 순포지션이 두 주 중 더 작다)', () => {
        expect(item?.scalar?.pctile1y).toBe(50);
    });

    it('question은 예측시장 질문 전용이라 null이고 설정의 영어 이름을 label에 둔다', () => {
        expect(item?.question).toBeNull();
        expect(item?.label).toBe('S&P 500 E-mini');
    });

    it('모든 계약 설정은 비어 있지 않은 영어 라벨을 가진다', () => {
        for (const contract of [
            ...CFTC_TFF_CONTRACTS,
            ...CFTC_DISAGGREGATED_CONTRACTS,
        ]) {
            expect(contract.label).toMatch(/^[\x20-\x7E]+$/);
        }
    });

    it('다른 계약의 행은 섞지 않는다', () => {
        const nasdaq = CFTC_TFF_CONTRACTS.find(c => c.code === '209742');
        if (nasdaq === undefined) throw new Error('NQ config missing');

        expect(mapCftcPositions(rowsOf(), nasdaq)?.scalar?.value).toBe(
            52_709 - 70_770
        );
    });

    it('행이 없는 계약은 null이다', () => {
        expect(mapCftcPositions([], sp500)).toBeNull();
    });
});
