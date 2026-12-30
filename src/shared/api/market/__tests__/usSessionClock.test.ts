import { describe, it, expect } from 'vitest';
import {
    dayMarketWindowAt,
    etDayNumber,
    etDayWallMs,
    etWallClock,
    isoDateOfEtDay,
    isTradingEtDay,
    nextTradingEtDay,
    previousTradingEtDay,
    usSessionDayAt,
} from '@/shared/api/market/usSessionClock';
import { MS_PER_HOUR } from '@/shared/config/time';
import { defined } from '@/shared/test-utils/defined';

const day = (y: number, m: number, d: number) =>
    etDayNumber(Date.UTC(y, m - 1, d, 17));

describe('etDayNumber', () => {
    it('ET 자정 직전·직후는 다른 날짜 번호다', () => {
        // 2026-10-15 23:59 ET = 03:59Z(+1) / 2026-10-16 00:00 ET = 04:00Z(+1)
        const before = etDayNumber(Date.UTC(2026, 9, 16, 3, 59));
        const after = etDayNumber(Date.UTC(2026, 9, 16, 4, 0));
        expect(after - before).toBe(1);
    });

    it('UTC로는 다음 날이지만 ET로는 같은 날인 저녁 시각을 같은 날로 센다', () => {
        const noon = etDayNumber(Date.UTC(2026, 9, 15, 16, 0));
        const evening = etDayNumber(Date.UTC(2026, 9, 16, 0, 30)); // 20:30 EDT
        expect(evening).toBe(noon);
    });
});

describe('etWallClock', () => {
    it('EDT 04:00 ET(08:00Z)는 240분, EST 04:00 ET(09:00Z)도 240분', () => {
        expect(etWallClock(Date.UTC(2026, 9, 15, 8, 0)).minuteOfDay).toBe(240);
        expect(etWallClock(Date.UTC(2026, 11, 15, 9, 0)).minuteOfDay).toBe(240);
    });

    it('날 번호는 etDayNumber와 같다', () => {
        const ms = Date.UTC(2026, 9, 16, 3, 59);
        expect(etWallClock(ms).day).toBe(etDayNumber(ms));
    });
});

describe('etDayWallMs — ET 벽시계를 그 날의 오프셋으로 UTC로 바꾼다', () => {
    it('EDT 날(2026-10-15)의 04:00 ET = 08:00Z', () => {
        expect(etDayWallMs(day(2026, 10, 15), 240)).toBe(
            Date.UTC(2026, 9, 15, 8, 0)
        );
    });

    it('EST 날(2026-12-15)의 04:00 ET = 09:00Z', () => {
        expect(etDayWallMs(day(2026, 12, 15), 240)).toBe(
            Date.UTC(2026, 11, 15, 9, 0)
        );
    });

    it('서머타임 전환 다음 월요일(2026-03-09, EDT)은 전환 전 금요일(EST)과 UTC가 한 시간 다르다', () => {
        expect(etDayWallMs(day(2026, 3, 6), 240)).toBe(
            Date.UTC(2026, 2, 6, 9, 0)
        );
        expect(etDayWallMs(day(2026, 3, 9), 240)).toBe(
            Date.UTC(2026, 2, 9, 8, 0)
        );
    });
});

describe('isTradingEtDay', () => {
    it.each([
        ['평일', day(2026, 10, 15), true],
        ['토요일', day(2026, 10, 17), false],
        ['일요일', day(2026, 10, 18), false],
        ['추수감사절', day(2026, 11, 26), false],
        ['독립기념일 관측일(7/3)', day(2026, 7, 3), false],
        ['반장일도 거래일', day(2026, 11, 27), true],
    ])('%s', (_label, etDay, expected) => {
        expect(isTradingEtDay(etDay)).toBe(expected);
    });
});

describe('previousTradingEtDay', () => {
    it('평일의 직전 거래일은 전날이다', () => {
        expect(previousTradingEtDay(day(2026, 10, 15))).toBe(day(2026, 10, 14));
    });

    it('월요일의 직전 거래일은 금요일이다', () => {
        expect(previousTradingEtDay(day(2026, 10, 19))).toBe(day(2026, 10, 16));
    });

    it('노동절(월) 다음 화요일의 직전 거래일은 금요일이다', () => {
        expect(previousTradingEtDay(day(2026, 9, 8))).toBe(day(2026, 9, 4));
    });

    it('추수감사절(목) 다음 금요일의 직전 거래일은 수요일이다', () => {
        expect(previousTradingEtDay(day(2026, 11, 27))).toBe(day(2026, 11, 25));
    });
});

describe('nextTradingEtDay', () => {
    it('평일의 다음 거래일은 다음 날이다', () => {
        expect(nextTradingEtDay(day(2026, 12, 9))).toBe(day(2026, 12, 10));
    });

    it('금요일의 다음 거래일은 월요일이다', () => {
        expect(nextTradingEtDay(day(2026, 10, 16))).toBe(day(2026, 10, 19));
    });

    it('일요일에서도 월요일을 가리킨다', () => {
        expect(nextTradingEtDay(day(2026, 10, 18))).toBe(day(2026, 10, 19));
    });

    it('노동절(월) 앞 금요일의 다음 거래일은 화요일이다', () => {
        expect(nextTradingEtDay(day(2026, 9, 4))).toBe(day(2026, 9, 8));
    });

    it('추수감사절(목) 전날의 다음 거래일은 금요일(반장일)이다', () => {
        expect(nextTradingEtDay(day(2026, 11, 25))).toBe(day(2026, 11, 27));
    });

    it('크리스마스(금) 휴장이면 목요일의 다음 거래일은 월요일이다', () => {
        expect(nextTradingEtDay(day(2026, 12, 24))).toBe(day(2026, 12, 28));
    });

    it('서머타임 시작(3월 둘째 일요일) 주말을 건너 월요일을 가리킨다', () => {
        // 2026-03-08 02:00 ET에 EST → EDT로 바뀐다. 금요일(EST)의 다음 거래일은 월요일(EDT)이다.
        expect(nextTradingEtDay(day(2026, 3, 6))).toBe(day(2026, 3, 9));
    });

    it('서머타임 종료(11월 첫째 일요일) 주말을 건너 월요일을 가리킨다', () => {
        // 2026-11-01 02:00 ET에 EDT → EST로 바뀐다.
        expect(nextTradingEtDay(day(2026, 10, 30))).toBe(day(2026, 11, 2));
    });

    it('previousTradingEtDay와 서로 역함수다', () => {
        const friday = day(2026, 10, 16);
        const monday = nextTradingEtDay(friday);
        expect(monday).not.toBeNull();
        expect(previousTradingEtDay(monday as number)).toBe(friday);
    });
});

describe('usSessionDayAt', () => {
    it('정규 거래일: 09:30 개장·16:00 마감·20:00 애프터 종료', () => {
        expect(usSessionDayAt(new Date('2026-10-15T16:00:00Z'))).toEqual({
            tradingDay: true,
            openMinute: 570,
            closeMinute: 960,
            afterHoursEndMinute: 1200,
        });
    });

    it('반장일(2026-11-27): 13:00 마감, 애프터는 17:00에 끝난다', () => {
        expect(usSessionDayAt(new Date('2026-11-27T17:00:00Z'))).toEqual({
            tradingDay: true,
            openMinute: 570,
            closeMinute: 780,
            afterHoursEndMinute: 1020,
        });
    });

    it('휴장일(추수감사절): 거래일이 아니고, core가 주는 마감 0 대신 정규 마감으로 폴백한다', () => {
        const holiday = usSessionDayAt(new Date('2026-11-26T17:00:00Z'));
        expect(holiday.tradingDay).toBe(false);
        expect(holiday.closeMinute).toBe(960);
    });

    it('주말은 거래일이 아니다', () => {
        expect(
            usSessionDayAt(new Date('2026-10-17T15:00:00Z')).tradingDay
        ).toBe(false);
    });
});

describe('isoDateOfEtDay', () => {
    it('ET 날 번호를 YYYY-MM-DD로 되돌린다', () => {
        expect(isoDateOfEtDay(day(2026, 12, 9))).toBe('2026-12-09');
    });

    it('UTC로는 다음 날인 ET 저녁도 ET 날짜를 돌려준다', () => {
        const etDay = etDayNumber(Date.UTC(2026, 11, 10, 1)); // 2026-12-09 20:00 ET
        expect(isoDateOfEtDay(etDay)).toBe('2026-12-09');
    });
});

describe('dayMarketWindowAt — 데이장(거래일 전날 20:00 ET ~ 그날 04:00 ET)', () => {
    const at = (iso: string) => dayMarketWindowAt(new Date(iso));

    it('겨울에는 한국시간 10:00~18:00이다', () => {
        const window = {
            startMs: Date.UTC(2026, 11, 30, 1, 0),
            endMs: Date.UTC(2026, 11, 30, 9, 0),
            tradingEtDay: day(2026, 12, 30),
        };
        expect(at('2026-12-30T00:59:59Z')).toBeNull();
        expect(at('2026-12-30T01:00:00Z')).toEqual(window);
        // ET 자정을 넘어도 같은 창이다.
        expect(at('2026-12-30T05:30:00Z')).toEqual(window);
        expect(at('2026-12-30T08:59:59Z')).toEqual(window);
        expect(at('2026-12-30T09:00:00Z')).toBeNull();
    });

    it('서머타임에는 한국시간 09:00~17:00이다', () => {
        expect(at('2027-07-14T04:00:00Z')).toEqual({
            startMs: Date.UTC(2027, 6, 14, 0, 0),
            endMs: Date.UTC(2027, 6, 14, 8, 0),
            tradingEtDay: day(2027, 7, 14),
        });
    });

    it('금요일 밤·휴장일 전날 저녁에는 없고, 월요일이 거래일이면 일요일 저녁에 열린다', () => {
        expect(at('2026-12-12T03:00:00Z')).toBeNull(); // 금 22:00 ET
        expect(at('2026-12-25T03:00:00Z')).toBeNull(); // 크리스마스 전날 22:00 ET
        expect(at('2026-12-14T03:00:00Z')?.tradingEtDay).toBe(
            day(2026, 12, 14)
        );
    });

    it('서머타임이 시작한 일요일 저녁도 여덟 시간이다', () => {
        const window = defined(at('2027-03-15T01:30:00Z'), 'window');
        expect(window.endMs - window.startMs).toBe(8 * MS_PER_HOUR);
    });
});
