import { describe, expect, it } from 'vitest';
import {
    dvolExpectation,
    fundingExpectation,
} from '@/entities/market-expectations/lib/mapCryptoDerivs';
import dvolBtc from '@/shared/api/deribit/__tests__/fixtures/dvolBtc.json';
import { mapDvol } from '@/shared/api/deribit/dvol';
import binanceBtc from '@/shared/api/perpFunding/__tests__/fixtures/binancePremiumIndexBtc.json';
import okxBtc from '@/shared/api/perpFunding/__tests__/fixtures/okxFundingRateBtc.json';
import {
    mapBinanceFunding,
    mapOkxFunding,
} from '@/shared/api/perpFunding/fundingRates';

describe('dvolExpectation (Deribit 실응답)', () => {
    const parsed = mapDvol('BTC', dvolBtc);
    if (!parsed.ok) throw new Error(`fixture did not map: ${parsed.reason}`);
    const item = dvolExpectation(parsed.data);

    it('최신 봉의 종가를 내재 변동성 스칼라로 싣는다', () => {
        expect(item).toMatchObject({
            family: 'crypto_derivs',
            subject: 'dvol:BTC',
            market: 'crypto',
            source: 'deribit',
            sourceKind: 'derivatives',
            scalar: { value: parsed.data.latest.close, unit: 'percent' },
        });
    });

    it('asOf는 최신 봉의 시각이다', () => {
        expect(item.asOf).toBe(
            new Date(parsed.data.latest.timestamp).toISOString()
        );
    });
});

describe('fundingExpectation (거래소 실응답)', () => {
    it('Binance 응답은 소수 비율을 %로 바꿔 binance 출처로 싣는다', () => {
        const rate = mapBinanceFunding('BTC', binanceBtc);
        if (rate === null) throw new Error('fixture did not map');

        const item = fundingExpectation(rate);

        expect(item).toMatchObject({
            subject: 'funding:BTC',
            source: 'binance',
            sourceKind: 'derivatives',
            scalar: { unit: 'percent_per_8h' },
        });
        expect(item.scalar?.value).toBeCloseTo(rate.rate * 100, 10);
    });

    it('OKX 응답은 okx 출처다(대체 거래소를 숨기지 않는다)', () => {
        const rate = mapOkxFunding('BTC', okxBtc);
        if (rate === null) throw new Error('fixture did not map');

        expect(fundingExpectation(rate).source).toBe('okx');
    });
});
