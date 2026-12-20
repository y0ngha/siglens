// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { claimShownToday } from '@/shared/lib/funnel/shownDedupe';
import { LOCAL_STORAGE_FUNNEL_METER_SHOWN_KEY } from '@/shared/lib/storageKeys';

const DAY1 = new Date('2026-10-18T03:00:00Z');
const BEFORE_MIDNIGHT = new Date('2026-10-18T14:59:59Z');
const AFTER_MIDNIGHT = new Date('2026-10-18T15:00:00Z');

describe('claimShownToday', () => {
    beforeEach(() => {
        window.localStorage.clear();
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('같은 (종목, 상태)는 같은 KST 날짜에 한 번만 true다', () => {
        expect(claimShownToday('AAPL', 'revealed', DAY1)).toBe(true);
        expect(claimShownToday('AAPL', 'revealed', DAY1)).toBe(false);
        expect(claimShownToday('aapl', 'revealed', BEFORE_MIDNIGHT)).toBe(
            false
        );
    });

    it('종목이나 상태가 다르면 따로 센다', () => {
        expect(claimShownToday('AAPL', 'revealed', DAY1)).toBe(true);
        expect(claimShownToday('MSFT', 'revealed', DAY1)).toBe(true);
        expect(claimShownToday('AAPL', 'exhausted', DAY1)).toBe(true);
    });

    it('분석 결과 노출(seen)은 미터 상태와 따로 센다', () => {
        expect(claimShownToday('AAPL', 'revealed', DAY1)).toBe(true);
        expect(claimShownToday('AAPL', 'seen', DAY1)).toBe(true);
        expect(claimShownToday('AAPL', 'seen', DAY1)).toBe(false);
        expect(claimShownToday('AAPL', 'revealed', DAY1)).toBe(false);
        expect(
            JSON.parse(
                window.localStorage.getItem(
                    LOCAL_STORAGE_FUNNEL_METER_SHOWN_KEY
                ) ?? 'null'
            )
        ).toEqual({ date: '2026-10-18', keys: ['AAPL:revealed', 'AAPL:seen'] });
    });

    it('seen도 KST 날짜 경계에서 다시 true다', () => {
        expect(claimShownToday('AAPL', 'seen', BEFORE_MIDNIGHT)).toBe(true);
        expect(claimShownToday('AAPL', 'seen', AFTER_MIDNIGHT)).toBe(true);
    });

    it('KST 자정을 넘기면 다시 true다', () => {
        expect(claimShownToday('AAPL', 'revealed', BEFORE_MIDNIGHT)).toBe(true);
        expect(claimShownToday('AAPL', 'revealed', AFTER_MIDNIGHT)).toBe(true);
    });

    it('깨진 저장값은 무시하고 새로 기록한다', () => {
        window.localStorage.setItem(
            LOCAL_STORAGE_FUNNEL_METER_SHOWN_KEY,
            '{not json'
        );
        expect(claimShownToday('AAPL', 'revealed', DAY1)).toBe(true);
    });

    it.each([
        ['keys가 배열이 아니다', { date: '2026-10-18', keys: 'AAPL:revealed' }],
        [
            'keys에 문자열이 아닌 값이 섞였다',
            { date: '2026-10-18', keys: ['AAPL:revealed', 1] },
        ],
        ['keys가 없다', { date: '2026-10-18' }],
    ])(
        '모양이 틀린 저장값(%s)은 오늘 기록이 없는 것으로 보고 새로 쓴다',
        (_label, stored) => {
            window.localStorage.setItem(
                LOCAL_STORAGE_FUNNEL_METER_SHOWN_KEY,
                JSON.stringify(stored)
            );
            expect(claimShownToday('AAPL', 'revealed', DAY1)).toBe(true);
            expect(
                JSON.parse(
                    window.localStorage.getItem(
                        LOCAL_STORAGE_FUNNEL_METER_SHOWN_KEY
                    ) ?? 'null'
                )
            ).toEqual({ date: '2026-10-18', keys: ['AAPL:revealed'] });
        }
    );

    it('저장소가 막혀 있어도 메모리 기록은 KST 날짜가 바뀌면 비운다', () => {
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
            throw new Error('blocked');
        });
        const day = new Date('2026-11-05T03:00:00Z');
        const nextDay = new Date('2026-11-06T03:00:00Z');
        expect(claimShownToday('TSLA', 'seen', day)).toBe(true);
        expect(claimShownToday('TSLA', 'seen', day)).toBe(false);
        expect(claimShownToday('TSLA', 'seen', nextDay)).toBe(true);
        expect(claimShownToday('TSLA', 'seen', nextDay)).toBe(false);
    });

    it('저장소가 막혀 있으면 페이지 수명 메모리로 중복을 막고 던지지 않는다', () => {
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
            throw new Error('blocked');
        });
        const later = new Date('2026-11-02T03:00:00Z');
        expect(claimShownToday('NVDA', 'exhausted', later)).toBe(true);
        expect(claimShownToday('NVDA', 'exhausted', later)).toBe(false);
    });
});
