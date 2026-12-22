import type { Bar } from '@y0ngha/siglens-core';
import { sessionCloseOf } from '@/entities/bars/lib/sessionClose';

const bar = (date: string, close: number): Bar => ({
    time: Date.parse(`${date}T00:00:00Z`) / 1000,
    open: close,
    high: close,
    low: close,
    close,
    volume: 1,
});

describe('sessionCloseOf', () => {
    it('마지막 봉의 종가, 전일 대비 등락률, 세션 날짜를 낸다', () => {
        expect(
            sessionCloseOf([bar('2026-12-18', 100), bar('2026-12-21', 102)])
        ).toEqual({ price: 102, changePercent: 2, date: '2026-12-21' });
    });

    it('앞 봉이 없으면 등락률만 비운다', () => {
        expect(sessionCloseOf([bar('2026-12-21', 102)])).toEqual({
            price: 102,
            changePercent: null,
            date: '2026-12-21',
        });
    });

    it('봉이 없거나 종가가 0이면 null이다', () => {
        expect(sessionCloseOf([])).toBeNull();
        expect(sessionCloseOf([bar('2026-12-21', 0)])).toBeNull();
    });
});
