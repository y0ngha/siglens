import { describe, expect, it } from 'vitest';
import { reactionWindow } from '../lib/reactionWindow';
import type { MacroPricePoint } from '../model';

const point = (iso: string, price: number): MacroPricePoint => ({
    slotAt: new Date(iso),
    price,
});

// 사건 13:30Z(08:30 EST 지표 발표 등), 기준은 13:15 슬롯, 반응 +30분은 14:00 슬롯.
const EVENT = new Date('2026-12-10T13:30:00.000Z');
const SERIES = [
    point('2026-12-10T13:00:00.000Z', 99),
    point('2026-12-10T13:15:00.000Z', 100),
    point('2026-12-10T13:30:00.000Z', 101),
    point('2026-12-10T13:45:00.000Z', 102),
    point('2026-12-10T14:00:00.000Z', 103),
    point('2026-12-10T14:15:00.000Z', 104),
];

describe('reactionWindow', () => {
    it('%: 사건 이전 마지막 슬롯(13:15)을 기준으로 +30분 슬롯(14:00)과 비교한다', () => {
        const r = reactionWindow('^GSPC', SERIES, EVENT, 30);
        expect(r?.baseline.price).toBe(100);
        expect(r?.reaction.price).toBe(103);
        expect(r?.unit).toBe('pct');
        expect(r?.change).toBeCloseTo(3, 10);
    });

    it('사건과 같은 시작의 슬롯(13:30)은 기준이 아니다', () => {
        const r = reactionWindow('^GSPC', SERIES, EVENT, 15);
        expect(r?.baseline.slotAt.toISOString()).toBe(
            '2026-12-10T13:15:00.000Z'
        );
    });

    it('입력 순서와 무관하다', () => {
        const shuffled = [...SERIES].reverse();
        expect(reactionWindow('^GSPC', shuffled, EVENT, 30)).toEqual(
            reactionWindow('^GSPC', SERIES, EVENT, 30)
        );
    });

    it.each(['^TNX', '2YY=F'])('%s는 bp로 계산한다(차이 x 100)', instrument => {
        const rates = [
            point('2026-12-10T13:15:00.000Z', 4.25),
            point('2026-12-10T14:00:00.000Z', 4.3),
        ];
        const r = reactionWindow(instrument, rates, EVENT, 30);
        expect(r?.unit).toBe('bp');
        expect(r?.change).toBeCloseTo(5, 10);
    });

    it('하락은 음수다', () => {
        const down = [
            point('2026-12-10T13:15:00.000Z', 200),
            point('2026-12-10T14:00:00.000Z', 190),
        ];
        expect(reactionWindow('CL=F', down, EVENT, 30)?.change).toBeCloseTo(
            -5,
            10
        );
    });

    it('기준 슬롯이 없으면 null이다', () => {
        const after = SERIES.filter(p => p.slotAt >= EVENT);
        expect(reactionWindow('^GSPC', after, EVENT, 30)).toBeNull();
    });

    it('기준 슬롯이 2슬롯(30분)보다 오래됐으면 null이다', () => {
        const stale = [
            point('2026-12-10T12:45:00.000Z', 100),
            point('2026-12-10T14:00:00.000Z', 103),
        ];
        expect(reactionWindow('^GSPC', stale, EVENT, 30)).toBeNull();
        const edge = [
            point('2026-12-10T13:00:00.000Z', 100),
            point('2026-12-10T14:00:00.000Z', 103),
        ];
        expect(reactionWindow('^GSPC', edge, EVENT, 30)?.change).toBeCloseTo(
            3,
            10
        );
    });

    it('반응 슬롯이 없거나 목표에서 한 슬롯 넘게 밀리면 null이다', () => {
        const none = SERIES.filter(
            p => p.slotAt < new Date('2026-12-10T14:00:00.000Z')
        );
        expect(reactionWindow('^GSPC', none, EVENT, 30)).toBeNull();
        const gap = [
            point('2026-12-10T13:15:00.000Z', 100),
            point('2026-12-10T14:30:00.000Z', 105),
        ];
        expect(reactionWindow('^GSPC', gap, EVENT, 30)).toBeNull();
    });

    it('%인데 기준 가격이 0이면 null이고 bp는 계산된다', () => {
        const zero = [
            point('2026-12-10T13:15:00.000Z', 0),
            point('2026-12-10T14:00:00.000Z', 1),
        ];
        expect(reactionWindow('^GSPC', zero, EVENT, 30)).toBeNull();
        expect(reactionWindow('^TNX', zero, EVENT, 30)?.change).toBeCloseTo(
            100,
            10
        );
    });

    it('기준 경계: 정확히 2슬롯 앞은 계산하고 +1ms 더 앞이면 null이다', () => {
        const after = point('2026-12-10T14:00:00.000Z', 103);
        const exact = [point('2026-12-10T13:00:00.000Z', 100), after];
        expect(reactionWindow('^GSPC', exact, EVENT, 30)).not.toBeNull();
        const over = [point('2026-12-10T12:59:59.999Z', 100), after];
        expect(reactionWindow('^GSPC', over, EVENT, 30)).toBeNull();
    });

    it('반응 경계: 정확히 1슬롯 늦은 건 계산하고 +1ms 더 늦으면 null이다', () => {
        const base = point('2026-12-10T13:15:00.000Z', 100);
        const exact = [base, point('2026-12-10T14:15:00.000Z', 104)];
        expect(reactionWindow('^GSPC', exact, EVENT, 30)).not.toBeNull();
        const over = [base, point('2026-12-10T14:15:00.001Z', 104)];
        expect(reactionWindow('^GSPC', over, EVENT, 30)).toBeNull();
    });

    it('빈 입력은 null이다', () => {
        expect(reactionWindow('^GSPC', [], EVENT, 30)).toBeNull();
    });
});

describe('reactionWindow: 연속 선물의 월물 교체', () => {
    const series = (afterChangePct: number): MacroPricePoint[] => [
        { ...point('2026-12-10T13:15:00.000Z', 100), changePct: 0.1 },
        { ...point('2026-12-10T13:30:00.000Z', 100), changePct: 0.1 },
        {
            ...point('2026-12-10T13:45:00.000Z', 103),
            changePct: afterChangePct,
        },
        {
            ...point('2026-12-10T14:00:00.000Z', 103),
            changePct: afterChangePct,
        },
    ];

    it('기준과 반응 사이에서 월물이 바뀌면 null이다', () => {
        expect(reactionWindow('ES=F', series(0.1), EVENT, 30)).toBeNull();
    });

    it('같은 월물의 움직임이면 그대로 잰다', () => {
        expect(
            reactionWindow('ES=F', series(3.1), EVENT, 30)?.change
        ).toBeCloseTo(3, 10);
    });
});
