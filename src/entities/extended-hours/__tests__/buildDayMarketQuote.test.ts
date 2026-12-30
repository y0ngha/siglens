import { describe, expect, it } from 'vitest';
import { buildDayMarketQuote } from '@/entities/extended-hours/lib/buildDayMarketQuote';
import { isTradeInWindow } from '@/entities/extended-hours/lib/buildExtendedQuote';
import { dayMarketWindowAt } from '@/shared/api/market/usSessionClock';
import { defined } from '@/shared/test-utils/defined';

/** 2026-12-30 13:41 KST — 수요일 데이장. */
const NOW = new Date('2026-12-30T04:41:00Z');
const WINDOW = defined(dayMarketWindowAt(NOW), 'window');
const at = (iso: string): number => Date.parse(iso);
const trade = (iso: string, price = 110) => ({
    price,
    timestampMs: at(iso),
    source: 'fmp' as const,
});
const seconds = (iso: string): number => at(iso) / 1000;

describe('isTradeInWindow — 데이장 창', () => {
    it('이번 데이장 안의 체결만 받는다', () => {
        const check = (iso: string, price?: number): boolean =>
            isTradeInWindow(trade(iso, price), WINDOW, NOW.getTime());
        expect(check('2026-12-30T04:40:00Z')).toBe(true);
        expect(check('2026-12-30T01:00:00Z')).toBe(true);
        // 전날 애프터마켓의 마지막 체결.
        expect(check('2026-12-30T00:59:59Z')).toBe(false);
        // 서버보다 5분 넘게 미래.
        expect(check('2026-12-30T04:47:00Z')).toBe(false);
        expect(check('2026-12-30T04:40:00Z', 0)).toBe(false);
    });
});

describe('buildDayMarketQuote', () => {
    const TRADE = trade('2026-12-30T04:40:00Z');

    it('직전 거래일 종가 대비 등락률을 싣는다', () => {
        expect(
            buildDayMarketQuote(
                TRADE,
                { price: 100, timestampSec: seconds('2026-12-29T21:00:01Z') },
                WINDOW
            )
        ).toEqual({
            price: 110,
            tradedAt: '2026-12-30T04:40:00.000Z',
            changePctFromLastClose: 10,
        });
    });

    it.each([
        ['시각이 없으면', undefined],
        ['동결된 시세면', seconds('2026-12-28T21:00:01Z')],
        ['데이장 체결로 시각이 움직였으면', seconds('2026-12-30T04:39:00Z')],
    ])('기준 %s 등락률만 비운다', (_name, timestampSec) => {
        const quote = buildDayMarketQuote(
            TRADE,
            { price: 100, timestampSec },
            WINDOW
        );
        expect(quote.price).toBe(110);
        expect(quote.changePctFromLastClose).toBeNull();
    });
});
