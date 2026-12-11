import { describe, expect, it } from 'vitest';
import type {
    NaverIndexInvestorFlow,
    NaverKospi200Futures,
} from '@/shared/api/naver/naverIndexMarket';
import {
    isQuotedOnKstDate,
    KR_FUTURES_NAME,
    KR_FUTURES_SYMBOL,
    toCloseFuturesRows,
    toInvestorFlowRows,
    toPreopenFuturesRows,
} from '../krMarketExtras';

const DATE = '2026-12-11';
const PREVIOUS = '2026-12-10';

function flow(
    market: NaverIndexInvestorFlow['market'],
    bizdate = DATE
): NaverIndexInvestorFlow {
    return {
        market,
        bizdate,
        foreignNet: -17_931,
        institutionNet: -4_418,
        individualNet: 16_843,
    };
}

function futures(tradedAt: string): NaverKospi200Futures {
    return {
        price: 773.804,
        changePct: -5.521,
        tradedAt,
        marketStatus: 'CLOSE',
    };
}

describe('toInvestorFlowRows', () => {
    it('두 시장 모두 기대한 거래일이면 코스피·코스닥 행을 만든다', () => {
        expect(
            toInvestorFlowRows([flow('KOSPI'), flow('KOSDAQ')], DATE)
        ).toEqual([
            {
                market: 'kospi',
                sessionDate: DATE,
                foreignNet: -17_931,
                institutionNet: -4_418,
                individualNet: 16_843,
            },
            {
                market: 'kosdaq',
                sessionDate: DATE,
                foreignNet: -17_931,
                institutionNet: -4_418,
                individualNet: 16_843,
            },
        ]);
    });

    it('한 시장이 빠져 있으면 한쪽만 싣지 않고 빈 배열이다', () => {
        expect(toInvestorFlowRows([flow('KOSPI')], DATE)).toEqual([]);
        expect(toInvestorFlowRows([flow('KOSDAQ')], DATE)).toEqual([]);
    });

    it('한 시장의 거래일이 어긋나면 그 시장을 빼서 빈 배열이다', () => {
        expect(
            toInvestorFlowRows([flow('KOSPI'), flow('KOSDAQ', PREVIOUS)], DATE)
        ).toEqual([]);
    });

    it('두 시장 모두 거래일이 어긋나면 빈 배열이다', () => {
        expect(
            toInvestorFlowRows(
                [flow('KOSPI', PREVIOUS), flow('KOSDAQ', PREVIOUS)],
                DATE
            )
        ).toEqual([]);
    });
});

describe('toCloseFuturesRows', () => {
    it('그날 00:00 KST 정각 체결이면 싣고 값을 소수 둘째 자리로 반올림한다', () => {
        // 2026-12-11T00:00:00+09:00 = 2026-12-10T15:00:00Z
        expect(
            toCloseFuturesRows(futures('2026-12-10T15:00:00.000Z'), DATE)
        ).toEqual([
            {
                symbol: KR_FUTURES_SYMBOL,
                nameKo: KR_FUTURES_NAME,
                price: 773.8,
                changePct: -5.52,
                asOf: '2026-12-10T15:00:00.000Z',
            },
        ]);
    });

    it('00:00 KST 1ms 전 체결은 전날이라 싣지 않는다', () => {
        expect(
            toCloseFuturesRows(futures('2026-12-10T14:59:59.999Z'), DATE)
        ).toEqual([]);
    });

    it('그날 23:59 KST 체결은 싣고 다음 날 00:00 KST 체결은 싣지 않는다', () => {
        expect(
            toCloseFuturesRows(futures('2026-12-11T14:59:59.000Z'), DATE)
        ).toHaveLength(1);
        expect(
            toCloseFuturesRows(futures('2026-12-11T15:00:00.000Z'), DATE)
        ).toEqual([]);
    });
});

describe('toPreopenFuturesRows', () => {
    // 전 거래일 15:30 KST = 06:30Z, 오늘 개장 09:00 KST = 전날 24:00Z(= 2026-12-11T00:00Z).
    it('전 거래일 마감(15:30 KST) 정각 체결부터 싣는다', () => {
        expect(
            toPreopenFuturesRows(
                futures('2026-12-10T06:30:00.000Z'),
                DATE,
                PREVIOUS
            )
        ).toHaveLength(1);
    });

    it('마감 1ms 전 체결(장중 값)은 싣지 않는다', () => {
        expect(
            toPreopenFuturesRows(
                futures('2026-12-10T06:29:59.999Z'),
                DATE,
                PREVIOUS
            )
        ).toEqual([]);
    });

    it('개장(09:00 KST) 1ms 전 체결까지 싣는다', () => {
        expect(
            toPreopenFuturesRows(
                futures('2026-12-10T23:59:59.999Z'),
                DATE,
                PREVIOUS
            )
        ).toHaveLength(1);
    });

    it('개장 정각 체결은 싣지 않는다', () => {
        expect(
            toPreopenFuturesRows(
                futures('2026-12-11T00:00:00.000Z'),
                DATE,
                PREVIOUS
            )
        ).toEqual([]);
    });
});

describe('isQuotedOnKstDate', () => {
    it('시각을 모르면(undefined) 낡은 것으로 본다', () => {
        expect(isQuotedOnKstDate(undefined, DATE)).toBe(false);
    });

    it('NaN과 Infinity는 낡은 것으로 본다', () => {
        expect(isQuotedOnKstDate(Number.NaN, DATE)).toBe(false);
        expect(isQuotedOnKstDate(Number.POSITIVE_INFINITY, DATE)).toBe(false);
    });

    it('KST 날짜 경계에서 갈린다', () => {
        const startSec = Date.parse('2026-12-10T15:00:00Z') / 1000;
        expect(isQuotedOnKstDate(startSec, DATE)).toBe(true);
        expect(isQuotedOnKstDate(startSec - 1, DATE)).toBe(false);
        expect(isQuotedOnKstDate(startSec + 86_399, DATE)).toBe(true);
        expect(isQuotedOnKstDate(startSec + 86_400, DATE)).toBe(false);
    });
});
