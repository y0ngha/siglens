import { MS_PER_HOUR } from '@/shared/config/time';
import { tradingAdjustedAgeMs } from '../../lib/tradingAdjustedAge';

/** 보정 상한(소스의 비공개 `MAX_ADJUSTED_SPAN_DAYS`)이다. 경계 값은 공개 동작(보정 여부)으로 못 박는다. */
const SPAN_LIMIT_HOURS = 14 * 24;

const at = (iso: string): number => Date.parse(iso);
const hours = (ms: number): number => ms / MS_PER_HOUR;

describe('tradingAdjustedAgeMs', () => {
    it('평일끼리는 나이를 줄이지 않는다', () => {
        // 2026-12-09(수) 10:00 ET → 2026-12-10(목) 12:00 ET (겨울, UTC-5)
        const age = tradingAdjustedAgeMs(
            at('2026-12-09T15:00:00Z'),
            at('2026-12-10T17:00:00Z')
        );

        expect(hours(age)).toBe(26);
    });

    it('금요일 오후 값이 일요일 정오에 43시간 묵어도 휴장 시간을 빼 7시간이다', () => {
        // 금 2026-12-11 17:00 ET = 22:00Z, 일 2026-12-13 12:00 ET = 17:00Z
        const asOf = at('2026-12-11T22:00:00Z');
        const now = at('2026-12-13T17:00:00Z');

        expect(hours(now - asOf)).toBe(43);
        expect(hours(tradingAdjustedAgeMs(asOf, now))).toBe(7);
    });

    it('월요일 장 시작 전에도 주말 48시간이 빠진다', () => {
        // 월 2026-12-14 04:00 ET = 09:00Z
        const age = tradingAdjustedAgeMs(
            at('2026-12-11T22:00:00Z'),
            at('2026-12-14T09:00:00Z')
        );

        // 금 17:00 → 토 00:00 (7h) + 월 00:00 → 04:00 (4h)
        expect(hours(age)).toBe(11);
    });

    it('평일에 수집이 멈추면 휴장일을 건너뛰지 않은 만큼 그대로 낡는다', () => {
        // 월요일 17:00 ET 값이 수요일 20:00 ET(27시간 + 하루)에 있음 — 평일만 지났다.
        const age = tradingAdjustedAgeMs(
            at('2026-12-14T22:00:00Z'),
            at('2026-12-16T22:00:00Z')
        );

        expect(hours(age)).toBe(48);
    });

    it('NYSE 휴장일(추수감사절)도 쉬는 날로 뺀다', () => {
        // 2026-11-26(목)은 추수감사절. 수 11-25 17:00 ET = 22:00Z → 금 11-27 09:00 ET = 14:00Z
        const asOf = at('2026-11-25T22:00:00Z');
        const now = at('2026-11-27T14:00:00Z');

        // 전체 40h에서 목요일 하루 24h를 뺀다.
        expect(hours(now - asOf)).toBe(40);
        expect(hours(tradingAdjustedAgeMs(asOf, now))).toBe(16);
    });

    it('수집 시각이 휴장일 한가운데여도 그 날의 지난 부분만 뺀다', () => {
        // 토 2026-12-12 12:00 ET = 17:00Z → 일 12:00 ET = 17:00Z (24h 전부 휴장)
        const age = tradingAdjustedAgeMs(
            at('2026-12-12T17:00:00Z'),
            at('2026-12-13T17:00:00Z')
        );

        expect(age).toBe(0);
    });

    it('서머타임 전환 주말에도 하루 길이를 시간대로 센다', () => {
        // 2026-03-08(일) 02:00 ET에 서머타임 시작: 일요일은 23시간. 금 3-06 17:00 ET = 22:00Z → 월 3-09 09:00 EDT = 13:00Z
        const asOf = at('2026-03-06T22:00:00Z');
        const now = at('2026-03-09T13:00:00Z');

        // 금 17:00 → 토 00:00 = 7h, 월 00:00 → 09:00 = 9h
        expect(hours(tradingAdjustedAgeMs(asOf, now))).toBe(16);
    });

    it('나이가 0이면 휴장일 한가운데라도 0이다', () => {
        // 토 2026-12-12 12:00 ET
        const moment = at('2026-12-12T17:00:00Z');

        expect(tradingAdjustedAgeMs(moment, moment)).toBe(0);
    });

    it('시각이 정확히 1시간 어긋난(미래) 값은 휴장일이어도 -1시간 그대로다', () => {
        // 토 2026-12-12 12:00 ET → 11:00 ET(`asOf`가 한 시간 뒤)
        expect(
            tradingAdjustedAgeMs(
                at('2026-12-12T17:00:00Z'),
                at('2026-12-12T16:00:00Z')
            ) / MS_PER_HOUR
        ).toBe(-1);
    });

    it('시각이 어긋나(미래) 있으면 음수 그대로 돌려준다', () => {
        expect(
            tradingAdjustedAgeMs(
                at('2026-12-10T12:00:00Z'),
                at('2026-12-10T11:00:00Z')
            )
        ).toBeLessThan(0);
    });

    it('읽을 수 없는 시각은 NaN으로 남아 호출부가 걸러 낸다', () => {
        expect(
            Number.isNaN(
                tradingAdjustedAgeMs(Number.NaN, at('2026-12-10T11:00:00Z'))
            )
        ).toBe(true);
    });

    it('보름이 넘게 묵은 값은 보정하지 않고 나이 그대로다', () => {
        const asOf = at('2026-11-01T00:00:00Z');
        const now = at('2026-12-10T00:00:00Z');

        expect(tradingAdjustedAgeMs(asOf, now)).toBe(now - asOf);
    });

    it('정확히 보름 묵은 값은 아직 보정한다: 달력 순회가 값을 받은 날부터 열여섯 날짜에 걸쳐도 끝 날짜까지 센다', () => {
        // 토 2026-02-28 23:30 EST. 336시간 뒤는 서머타임(3-08 시작) 때문에 일 2026-03-15 00:30 EDT라 날짜가 열다섯 칸 벌어진다.
        const asOf = at('2026-03-01T04:30:00Z');
        const now = asOf + SPAN_LIMIT_HOURS * MS_PER_HOUR;

        expect(hours(now - asOf)).toBe(SPAN_LIMIT_HOURS);
        // 휴장: 토 2-28 0.5h + 일 3-01 24h + 토 3-07 24h + 일 3-08 23h(서머타임 시작일) + 토 3-14 24h + 일 3-15 0.5h = 96h
        expect(hours(tradingAdjustedAgeMs(asOf, now))).toBe(240);
    });

    it('보름에서 1ms만 넘어도 보정하지 않는다', () => {
        const asOf = at('2026-03-01T04:30:00Z');
        const now = asOf + SPAN_LIMIT_HOURS * MS_PER_HOUR + 1;

        expect(tradingAdjustedAgeMs(asOf, now)).toBe(now - asOf);
    });
});
