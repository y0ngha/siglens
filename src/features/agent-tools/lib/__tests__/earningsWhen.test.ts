import {
    CRYPTO_SESSION,
    US_EQUITY_SESSION,
    type MarketSessionSpec,
} from '@y0ngha/siglens-core';
import { describe, expect, it } from 'vitest';
import { earningsWhen } from '@/features/agent-tools/lib/earningsWhen';
import { KR_EQUITY_SESSION } from '@/shared/api/market/sessionSpecFor';
import { MS_PER_DAY } from '@/shared/config/time';

const when = (
    from: string,
    date: string,
    spec: MarketSessionSpec = US_EQUITY_SESSION
) => {
    const days = (Date.parse(date) - Date.parse(from)) / MS_PER_DAY;
    const result = earningsWhen({ date, days, from, session: null, spec });
    return [result?.day, result?.tradingDay];
};

describe('earningsWhen', () => {
    it.each([
        // 2026-12-30은 수요일이다.
        ['당일', '2026-12-30', '2026-12-30', 'today', null],
        ['내일', '2026-12-29', '2026-12-30', 'tomorrow', 'next'],
        ['어제', '2026-12-31', '2026-12-30', '1 day ago', 'last'],
        ['모레', '2026-12-28', '2026-12-30', 'in 2 days', null],
        ['그제', '2026-12-31', '2026-12-29', '2 days ago', null],
        ['주말 너머', '2026-12-18', '2026-12-21', 'in 3 days', 'next'],
        ['주말 앞', '2026-12-21', '2026-12-18', '3 days ago', 'last'],
        ['일요일에 본 월요일', '2026-12-20', '2026-12-21', 'tomorrow', 'next'],
        ['토요일에 본 월요일', '2026-12-19', '2026-12-21', 'in 2 days', 'next'],
    ])('미국 %s: %s에서 본 %s', (_label, from, date, day, tradingDay) => {
        expect(when(from, date)).toEqual([day, tradingDay]);
    });

    it('미국 휴장일(2026-12-25 금)을 끼면 목요일의 다음 거래일은 월요일이다', () => {
        expect(when('2026-12-24', '2026-12-28')).toEqual(['in 4 days', 'next']);
        expect(when('2026-12-28', '2026-12-24')).toEqual([
            '4 days ago',
            'last',
        ]);
        // 휴장일로 적힌 날짜는 거래일이 아니라 'tomorrow'여도 다음 거래일이 아니다.
        expect(when('2026-12-24', '2026-12-25')).toEqual(['tomorrow', null]);
    });

    it('한국은 KRX 달력을 쓴다: 연말 폐장(12-31 목)과 새해(01-01 금)를 끼면 수요일의 다음 거래일은 월요일이다', () => {
        expect(when('2026-12-30', '2027-01-04', KR_EQUITY_SESSION)).toEqual([
            'in 5 days',
            'next',
        ]);
        expect(when('2027-01-04', '2026-12-30', KR_EQUITY_SESSION)).toEqual([
            '5 days ago',
            'last',
        ]);
        expect(when('2026-12-29', '2026-12-30', KR_EQUITY_SESSION)).toEqual([
            'tomorrow',
            'next',
        ]);
    });

    it('24시간 시장에는 거래일 구분이 없다', () => {
        expect(when('2026-12-29', '2026-12-30', CRYPTO_SESSION)).toEqual([
            'tomorrow',
            null,
        ]);
    });

    it('기준일과 장전·장후를 그대로 싣는다', () => {
        expect(
            earningsWhen({
                date: '2026-12-30',
                days: 0,
                from: '2026-12-30',
                session: 'after_market',
                spec: US_EQUITY_SESSION,
            })
        ).toEqual({
            from: '2026-12-30',
            day: 'today',
            tradingDay: null,
            session: 'after_market',
        });
    });

    it('실적일을 모르거나 셀 수 없으면 null이다', () => {
        const base = {
            from: '2026-12-30',
            session: null,
            spec: US_EQUITY_SESSION,
        };
        expect(earningsWhen({ ...base, date: null, days: null })).toBeNull();
        expect(
            earningsWhen({ ...base, date: 'not-a-date', days: null })
        ).toBeNull();
    });
});
