import { describe, expect, it } from 'vitest';
import {
    anchorPriceOf,
    isWithinPriceDrift,
    pricedProfileTtlSeconds,
    pricedTtmTtlSeconds,
    repriceKeyMetrics,
    repriceProfile,
} from '@/shared/api/fmp/pricedFundamentalsPolicy';
import {
    FMP_FUNDAMENTAL_CACHE_TTL_SECONDS,
    FMP_REPRICED_CACHE_TTL_SECONDS,
    SECONDS_PER_DAY,
} from '@/shared/config/time';

const METRICS = {
    peRatioTTM: 30,
    priceToSalesRatioTTM: 8,
    pbRatioTTM: 50,
    pegRatioTTM: 2,
    enterpriseValueOverEBITDATTM: 20,
    epsTTM: 6.5,
};

const PROFILE = {
    symbol: 'AAPL',
    companyName: 'Apple Inc.',
    sector: 'Technology',
    industry: 'Consumer Electronics',
    marketCap: 3_000_000_000_000,
    ceo: null,
    website: null,
    description: null,
};

describe('anchorPriceOf', () => {
    it('FMP 값에서 되짚은 주가가 지금 주가와 가까우면 그것을 쓴다', () => {
        expect(anchorPriceOf(195, 200)).toBe(195);
    });

    it('통화가 다른 ADR처럼 크게 어긋나면 지금 주가를 쓴다', () => {
        expect(anchorPriceOf(6_200, 200)).toBe(200);
    });

    it.each([null, 0, -3, Number.NaN])(
        '되짚은 주가를 쓸 수 없으면(%j) 지금 주가를 쓴다',
        providerPrice => {
            expect(anchorPriceOf(providerPrice, 200)).toBe(200);
        }
    );

    it('지금 주가를 모르면 null이다', () => {
        expect(anchorPriceOf(195, null)).toBeNull();
    });
});

describe('isWithinPriceDrift', () => {
    it.each([
        [100, 114],
        [100, 86],
        [100, 100],
    ])('기준 %d, 지금 %d이면 비율로 맞춰 쓴다', (anchor, price) => {
        expect(isWithinPriceDrift(anchor, price)).toBe(true);
    });

    it.each([
        ['급등', 100, 116],
        ['5:4 분할', 100, 80],
        ['10:1 분할', 1_000, 100],
        ['1:10 병합', 1, 10],
    ])('%s(기준 %d, 지금 %d)이면 다시 받는다', (_, anchor, price) => {
        expect(isWithinPriceDrift(anchor, price)).toBe(false);
    });

    it('둘 중 하나를 모르면 판정하지 않는다', () => {
        expect(isWithinPriceDrift(null, 100)).toBe(true);
        expect(isWithinPriceDrift(100, null)).toBe(true);
    });
});

describe('repriceProfile', () => {
    it('시가총액에 주가 비율을 곱하고 나머지는 그대로 둔다', () => {
        expect(repriceProfile(PROFILE, 200, 210)).toEqual({
            ...PROFILE,
            marketCap: 3_150_000_000_000,
        });
    });

    it('기준 주가나 지금 주가를 모르면 그대로다', () => {
        expect(repriceProfile(PROFILE, null, 210)).toEqual(PROFILE);
        expect(repriceProfile(PROFILE, 200, null)).toEqual(PROFILE);
    });
});

describe('repriceKeyMetrics', () => {
    it('주가 배수는 비율만큼, EV/EBITDA는 시가총액 몫만 움직이고 EPS는 그대로다', () => {
        expect(repriceKeyMetrics(METRICS, 0.5, 100, 110)).toEqual({
            peRatioTTM: expect.closeTo(33, 10),
            priceToSalesRatioTTM: expect.closeTo(8.8, 10),
            pbRatioTTM: expect.closeTo(55, 10),
            pegRatioTTM: expect.closeTo(2.2, 10),
            enterpriseValueOverEBITDATTM: expect.closeTo(21, 10),
            epsTTM: 6.5,
        });
    });

    it('적자 회사의 음수 PER은 부호를 지키고, 없는 값은 null로 남는다', () => {
        expect(
            repriceKeyMetrics(
                {
                    ...METRICS,
                    peRatioTTM: -20,
                    epsTTM: -5,
                    pegRatioTTM: null,
                },
                1,
                100,
                110
            )
        ).toMatchObject({
            peRatioTTM: expect.closeTo(-22, 10),
            epsTTM: -5,
            pegRatioTTM: null,
        });
    });

    it('EV를 나눌 수 없으면 EV/EBITDA는 받은 값 그대로다', () => {
        expect(
            repriceKeyMetrics(METRICS, null, 100, 110)
                .enterpriseValueOverEBITDATTM
        ).toBe(20);
    });

    it('지금 주가를 모르면 받은 값 그대로다', () => {
        expect(repriceKeyMetrics(METRICS, 0.5, 100, null)).toEqual(METRICS);
    });
});

describe('pricedProfileTtlSeconds', () => {
    it('기준 주가가 있으면 7일, 없으면 하루다', () => {
        expect(pricedProfileTtlSeconds(200)).toBe(
            FMP_REPRICED_CACHE_TTL_SECONDS
        );
        expect(pricedProfileTtlSeconds(null)).toBe(
            FMP_FUNDAMENTAL_CACHE_TTL_SECONDS
        );
    });
});

describe('pricedTtmTtlSeconds', () => {
    const TODAY = '2026-12-01';

    it.each([
        ['발표 다음 날(다음 발표 90일 뒤)', '2027-03-01'],
        ['발표 7일 전', '2026-12-08'],
        ['발표 당일', '2026-12-01'],
        ['지난 실적일', '2026-11-20'],
        ['읽을 수 없는 날짜', 'TBD'],
    ])('%s이면 하루다', (_, earningsDate) => {
        expect(pricedTtmTtlSeconds(earningsDate, TODAY)).toBe(
            FMP_FUNDAMENTAL_CACHE_TTL_SECONDS
        );
    });

    it('일정을 모르면 하루다', () => {
        expect(pricedTtmTtlSeconds(null, TODAY)).toBe(
            FMP_FUNDAMENTAL_CACHE_TTL_SECONDS
        );
    });

    it('방금 발표한 구간은 77일에서 끝난다', () => {
        // 2027-02-16은 77일 뒤, 2027-02-17은 78일 뒤다.
        expect(pricedTtmTtlSeconds('2027-02-16', TODAY)).toBe(
            FMP_REPRICED_CACHE_TTL_SECONDS
        );
        expect(pricedTtmTtlSeconds('2027-02-17', TODAY)).toBe(
            FMP_FUNDAMENTAL_CACHE_TTL_SECONDS
        );
    });

    it('발표 7일 전을 넘기지 않게 줄인다', () => {
        expect(pricedTtmTtlSeconds('2026-12-11', TODAY)).toBe(
            3 * SECONDS_PER_DAY
        );
    });

    it('시각이 붙은 날짜도 읽는다', () => {
        expect(pricedTtmTtlSeconds('2026-12-11T21:00:00Z', TODAY)).toBe(
            3 * SECONDS_PER_DAY
        );
    });
});
