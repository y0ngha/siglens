import type { Bar } from '@y0ngha/siglens-core';
import { alignLiveTail } from '../yahooLiveTail';

const HOUR = 3600;
const HALF_HOUR = 1800;

/** 2026-08-14(금) KST 시각의 봉. */
function bar(kst: string, over: Partial<Bar> = {}, date = '2026-08-14'): Bar {
    return {
        time: Date.parse(`${date}T${kst}+09:00`) / 1000,
        open: 100,
        high: 110,
        low: 90,
        close: 105,
        volume: 1000,
        ...over,
    };
}
const point = (kst: string, over: Partial<Bar> = {}): Bar =>
    bar(kst, {
        open: 108,
        high: 108,
        low: 108,
        close: 108,
        volume: 0,
        ...over,
    });

describe('alignLiveTail', () => {
    it('빈 목록과 격자에 맞는 마지막 봉은 그대로다', () => {
        const bars = [bar('13:00:00'), bar('14:00:00')];
        expect(alignLiveTail(bars, HOUR)).toBe(bars);
        expect(alignLiveTail([], HOUR)).toEqual([]);
    });

    it('점이 속한 봉에 고가·저가·종가를 합치고 시가와 거래량은 둔다', () => {
        const first = bar('13:00:00');
        expect(
            alignLiveTail(
                [
                    first,
                    bar('14:00:00'),
                    point('14:37:12', { high: 120, low: 80 }),
                ],
                HOUR
            )
        ).toEqual([
            first,
            {
                ...bar('14:00:00'),
                high: 120,
                low: 80,
                close: 108,
                volume: 1000,
            },
        ]);
    });

    it('봉 범위 안의 점은 종가만 바꾼다', () => {
        expect(
            alignLiveTail([bar('14:00:00'), point('14:37:12')], HOUR)
        ).toEqual([bar('14:00:00', { close: 108 })]);
    });

    it('거래량은 봉과 같으면 다시 더하지 않고, 다르면 더한다', () => {
        const volumeWith = (volume: number) =>
            alignLiveTail(
                [bar('14:00:00'), point('14:37:12', { volume })],
                HOUR
            )[0]?.volume;
        expect(volumeWith(1000)).toBe(1000);
        expect(volumeWith(30)).toBe(1030);
    });

    it('새 정보가 없는 점은 사라진다', () => {
        const last = bar('14:00:00');
        expect(
            alignLiveTail([last, point('14:37:12', { close: 105 })], HOUR)
        ).toEqual([last]);
    });

    it('정규장 중 막 시작한 봉이면 점을 그 봉의 시작으로 옮긴다', () => {
        const last = bar('13:00:00');
        const tail = point('14:00:20');
        expect(alignLiveTail([last, tail], HOUR)).toEqual([
            last,
            { ...tail, time: bar('14:00:00').time },
        ]);
    });

    it('마감 뒤의 점은 새 봉이 아니라 그날 마지막 봉의 종가다', () => {
        const first = bar('14:30:00');
        expect(
            alignLiveTail(
                [first, bar('15:00:00'), point('15:30:24')],
                HALF_HOUR
            )
        ).toEqual([first, bar('15:00:00', { close: 108 })]);
    });

    describe('15:00 KST 이후의 납작한 점', () => {
        const FIVE_MINUTES = 300;

        it.each(['15:00:00', '15:05:00', '15:10:12'])(
            '%s에 찍혀도 그날 마지막 봉의 종가로 합친다',
            at => {
                const first = bar('14:50:00');
                expect(
                    alignLiveTail(
                        [first, bar('14:55:00'), point(at)],
                        FIVE_MINUTES
                    )
                ).toEqual([first, bar('14:55:00', { close: 108 })]);
            }
        );

        it('15:00 전(14:00:00, 14:55:00)의 납작한 봉은 장중 새 봉이라 합치지 않는다', () => {
            const hourly = [bar('13:00:00'), point('14:00:00')];
            expect(alignLiveTail(hourly, HOUR)).toBe(hourly);
            const fiveMinutes = [bar('14:50:00'), point('14:55:00')];
            expect(alignLiveTail(fiveMinutes, FIVE_MINUTES)).toBe(fiveMinutes);
        });

        it.each([
            ['거래량이 있으', { volume: 1 }],
            ['시가가 다르', { open: 107 }],
            ['고가가 다르', { high: 109 }],
            ['저가가 다르', { low: 107 }],
        ])('%s면 점이 아니라 봉이다', (_label, over) => {
            const bars = [bar('14:55:00'), point('15:00:00', over)];
            expect(alignLiveTail(bars, FIVE_MINUTES)).toBe(bars);
        });

        it.each(['15:00:00', '15:30:24'])(
            '%s의 점은 그날 봉이 없으면 격자 위든 밖이든 버린다',
            at => {
                const previousDay = bar('14:55:00', {}, '2026-08-13');
                expect(alignLiveTail([point(at)], FIVE_MINUTES)).toEqual([]);
                expect(
                    alignLiveTail([previousDay, point(at)], FIVE_MINUTES)
                ).toEqual([previousDay]);
            }
        );
    });

    describe('정규장 밖에서 거래량을 싣고 온 점', () => {
        const FIVE_MINUTES = 300;
        const afterClose = point('15:30:24', { volume: 500 });

        it('새 봉을 만들지 않고 그날 마지막 봉에 거래량까지 합친다', () => {
            const first = bar('14:50:00');
            expect(
                alignLiveTail(
                    [first, bar('14:55:00'), afterClose],
                    FIVE_MINUTES
                )
            ).toEqual([first, bar('14:55:00', { close: 108, volume: 1500 })]);
        });

        it('그날 봉이 없으면 버린다', () => {
            const previousDay = bar('14:55:00', {}, '2026-08-13');
            expect(alignLiveTail([afterClose], FIVE_MINUTES)).toEqual([]);
            expect(
                alignLiveTail([previousDay, afterClose], FIVE_MINUTES)
            ).toEqual([previousDay]);
        });

        it('개장 전의 점은 전날 봉에 합치지도, 새 봉으로 만들지도 않는다', () => {
            const previousDay = bar('14:55:00', {}, '2026-08-13');
            expect(
                alignLiveTail(
                    [previousDay, point('08:59:30', { volume: 500 })],
                    FIVE_MINUTES
                )
            ).toEqual([previousDay]);
        });
    });

    it('마감 뒤인데 그날 봉이 없으면 점을 버린다', () => {
        const previousDay = bar('15:00:00', {}, '2026-08-13');
        expect(
            alignLiveTail([previousDay, point('15:30:24')], HALF_HOUR)
        ).toEqual([previousDay]);
        expect(alignLiveTail([point('15:30:24')], HALF_HOUR)).toEqual([]);
    });
});
