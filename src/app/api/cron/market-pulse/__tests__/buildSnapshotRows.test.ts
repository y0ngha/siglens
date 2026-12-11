import {
    MACRO_FMP_INSTRUMENTS,
    MACRO_YAHOO_INSTRUMENTS,
} from '@/shared/config/macroPulse';
import { buildSnapshotRows } from '../buildSnapshotRows';
import type { PulseQuote, PulseQuotes } from '../types';

const SLOT = new Date('2026-12-10T12:15:00Z');
const QUOTE_AT = new Date('2026-12-10T12:14:00Z');

const quote = (price: number): PulseQuote => ({
    price,
    changePct: 1.5,
    quoteAt: QUOTE_AT,
});

const quotesFor = (symbols: readonly string[]): PulseQuotes =>
    new Map(symbols.map((s, i): [string, PulseQuote] => [s, quote(i + 1)]));

describe('buildSnapshotRows', () => {
    it('모든 지표의 시세가 있으면 소스를 붙여 지표 수만큼 행을 만든다', () => {
        const { rows, missing } = buildSnapshotRows({
            slotAt: SLOT,
            fmp: quotesFor(MACRO_FMP_INSTRUMENTS),
            yahoo: quotesFor(MACRO_YAHOO_INSTRUMENTS),
        });

        expect(missing).toEqual([]);
        expect(rows).toHaveLength(
            MACRO_FMP_INSTRUMENTS.length + MACRO_YAHOO_INSTRUMENTS.length
        );
        expect(rows[0]).toEqual({
            slotAt: SLOT,
            instrument: '^GSPC',
            price: 1,
            changePct: 1.5,
            quoteAt: QUOTE_AT,
            source: 'fmp',
        });
        expect(rows.at(-1)).toMatchObject({
            instrument: '^KQ11',
            source: 'yahoo',
        });
    });

    it('시세가 없거나 null이거나 가격이 유한하지 않은 지표는 행 없이 missing에 남는다', () => {
        const fmp = new Map(quotesFor(MACRO_FMP_INSTRUMENTS));
        fmp.set('^VIX', null);
        fmp.set('GCUSD', { ...quote(1), price: Number.NaN });
        fmp.delete('BTCUSD');

        const { rows, missing } = buildSnapshotRows({
            slotAt: SLOT,
            fmp,
            yahoo: quotesFor(MACRO_YAHOO_INSTRUMENTS),
        });

        expect(missing).toEqual(['^VIX', 'GCUSD', 'BTCUSD']);
        expect(rows.map(r => r.instrument)).not.toContain('^VIX');
        expect(rows).toHaveLength(
            MACRO_FMP_INSTRUMENTS.length - 3 + MACRO_YAHOO_INSTRUMENTS.length
        );
    });

    it.each([0, -1, Number.POSITIVE_INFINITY])(
        '가격이 %s이면 행 없이 missing에 남는다(이 지표들의 가격은 늘 양수다)',
        price => {
            const fmp = new Map(quotesFor(MACRO_FMP_INSTRUMENTS));
            fmp.set('^GSPC', { ...quote(1), price });

            const { rows, missing } = buildSnapshotRows({
                slotAt: SLOT,
                fmp,
                yahoo: quotesFor(MACRO_YAHOO_INSTRUMENTS),
            });

            expect(missing).toEqual(['^GSPC']);
            expect(rows.map(r => r.instrument)).not.toContain('^GSPC');
        }
    );

    it('행을 하나도 못 만든 소스만 emptySources에 남고, 일부만 빠진 소스는 남지 않는다', () => {
        const yahoo = new Map(quotesFor(MACRO_YAHOO_INSTRUMENTS));
        yahoo.set('NG=F', null);

        const partial = buildSnapshotRows({
            slotAt: SLOT,
            fmp: quotesFor(MACRO_FMP_INSTRUMENTS),
            yahoo,
        });
        const yahooOut = buildSnapshotRows({
            slotAt: SLOT,
            fmp: quotesFor(MACRO_FMP_INSTRUMENTS),
            yahoo: new Map(),
        });
        const allOut = buildSnapshotRows({
            slotAt: SLOT,
            fmp: new Map(),
            yahoo: new Map(),
        });

        expect(partial.emptySources).toEqual([]);
        expect(yahooOut.emptySources).toEqual(['yahoo']);
        expect(allOut.emptySources).toEqual(['fmp', 'yahoo']);
    });
});
