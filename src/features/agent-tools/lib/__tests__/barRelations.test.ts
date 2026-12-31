import {
    CRYPTO_SESSION,
    US_EQUITY_SESSION,
    type Bar,
} from '@y0ngha/siglens-core';
import { describe, expect, it } from 'vitest';
import {
    barClockAt,
    candleDirection,
    finishedVolume,
    maPositionView,
} from '@/features/agent-tools/lib/barRelations';
import { KR_EQUITY_SESSION } from '@/shared/api/market/sessionSpecFor';

const at = (iso: string): number => Date.parse(iso) / 1000;
const barAt = (iso: string, volume: number): Bar => ({
    time: at(iso),
    open: 10,
    high: 11,
    low: 9,
    close: 10,
    volume,
});

describe('candleDirection', () => {
    it.each([
        [10, 10.01, 'up'],
        [10, 9.99, 'down'],
        [10, 10, 'flat'],
    ])('시가 %d, 종가 %d → %s', (open, close, expected) => {
        expect(candleDirection({ open, close })).toBe(expected);
    });

    it('시가나 종가가 유한하지 않으면 flat이 아니라 null이다', () => {
        expect(candleDirection({ open: Number.NaN, close: 10 })).toBeNull();
        expect(candleDirection({ open: 10, close: Number.NaN })).toBeNull();
    });
});

describe('maPositionView', () => {
    it('거리의 부호대로 위·아래로 나누고 짧은 기간부터 적는다', () => {
        expect(
            maPositionView({ 200: -0.1, 60: -0.0001, 50: 0.0001, 5: 0.02 })
        ).toEqual({
            above: ['MA5', 'MA50'],
            below: ['MA60', 'MA200'],
            at: [],
        });
    });

    it('가격이 평균과 같으면(부동소수 잡음 포함) at이고, 그보다 크면 한쪽이다', () => {
        expect(
            maPositionView({ 5: 0, 20: 1e-9, 60: -1e-9, 120: 2e-9, 200: -2e-9 })
        ).toEqual({
            above: ['MA120'],
            below: ['MA200'],
            at: ['MA5', 'MA20', 'MA60'],
        });
    });

    it('평균을 모르는 기간은 어느 목록에도 넣지 않는다', () => {
        expect(maPositionView({ 5: 0.1, 200: null })).toEqual({
            above: ['MA5'],
            below: [],
            at: [],
        });
    });
});

describe('barClockAt', () => {
    it('시세 지연만큼 앞선 시각이 데이터가 닿은 시각이다', () => {
        const now = new Date('2026-12-30T06:40:00Z');
        expect(barClockAt(KR_EQUITY_SESSION, now, 20)).toEqual({
            session: KR_EQUITY_SESSION,
            now: new Date('2026-12-30T06:20:00Z'),
        });
        expect(barClockAt(KR_EQUITY_SESSION, now, 0).now).toEqual(now);
    });
});

describe('finishedVolume', () => {
    // 2026-12-30(수) 미국 장중의 5분봉: 14:30Z 개장, 22번째 봉은 16:15Z에 시작한다.
    const fiveMin = Array.from({ length: 22 }, (_, i) =>
        barAt(
            new Date(Date.UTC(2026, 11, 30, 14, 30 + i * 5)).toISOString(),
            { 20: 300, 21: 3 }[i] ?? 100
        )
    );
    const clock = (now: string) =>
        barClockAt(US_EQUITY_SESSION, new Date(now), 0);

    it('차는 중인 마지막 봉을 건너뛰고 그 앞 봉의 배수와 봉을 준다', () => {
        const found = finishedVolume(
            fiveMin,
            '5Min',
            clock('2026-12-30T16:19:59Z')
        );
        expect(found?.bar.time).toBe(at('2026-12-30T16:10:00Z'));
        expect(found?.ratio).toBe(3);
    });

    it('봉이 끝나는 순간부터 그 봉이 마지막으로 끝난 봉이다', () => {
        const found = finishedVolume(
            fiveMin,
            '5Min',
            clock('2026-12-30T16:20:00Z')
        );
        expect(found?.bar.time).toBe(at('2026-12-30T16:15:00Z'));
        // 3 ÷ (19 × 100 + 300) / 20
        expect(found?.ratio).toBeCloseTo(3 / 110, 10);
    });

    it('일봉은 그날 정규장이 끝나야 끝난 봉이다(반장 포함)', () => {
        // 2026-12-24는 13:00 ET(18:00Z)에 닫힌다.
        const daily = [barAt('2026-12-23', 100), barAt('2026-12-24', 5)];
        const lastDay = (now: string) =>
            finishedVolume(daily, '1Day', clock(now))?.bar.time;
        expect(lastDay('2026-12-24T17:59:00Z')).toBe(at('2026-12-23'));
        expect(lastDay('2026-12-24T18:00:00Z')).toBe(at('2026-12-24'));
    });

    it('한국 일봉은 마감 뒤에도 지연 시세가 다 찰 때까지 끝나지 않은 봉이다', () => {
        const daily = [barAt('2026-12-29', 100), barAt('2026-12-30', 5)];
        const lastDay = (now: string) =>
            finishedVolume(
                daily,
                '1Day',
                barClockAt(KR_EQUITY_SESSION, new Date(now), 20)
            )?.bar.time;
        // 15:30 KST 마감 = 06:30Z, 지연 20분.
        expect(lastDay('2026-12-30T06:49:00Z')).toBe(at('2026-12-29'));
        expect(lastDay('2026-12-30T06:50:00Z')).toBe(at('2026-12-30'));
    });

    it('24시간 시장의 일봉은 UTC 날짜가 지나야 끝난다', () => {
        const daily = [barAt('2026-12-29', 100), barAt('2026-12-30', 5)];
        const lastDay = (now: string) =>
            finishedVolume(
                daily,
                '1Day',
                barClockAt(CRYPTO_SESSION, new Date(now), 0)
            )?.bar.time;
        expect(lastDay('2026-12-30T23:59:00Z')).toBe(at('2026-12-29'));
        expect(lastDay('2026-12-31T00:00:00Z')).toBe(at('2026-12-30'));
    });

    it('앞 봉이 20개에 못 미치면 배수만 null이고 봉은 준다', () => {
        const found = finishedVolume(
            fiveMin.slice(0, 20),
            '5Min',
            clock('2026-12-30T21:00:00Z')
        );
        expect(found?.ratio).toBeNull();
        expect(found?.bar.time).toBe(fiveMin[19]?.time);
    });

    it('끝난 봉이 하나도 없으면 null이다', () => {
        expect(
            finishedVolume(
                fiveMin.slice(0, 1),
                '5Min',
                clock('2026-12-30T14:31:00Z')
            )
        ).toBeNull();
        expect(
            finishedVolume([], '5Min', clock('2026-12-30T14:31:00Z'))
        ).toBeNull();
    });
});
