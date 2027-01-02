import { describe, expect, it } from 'vitest';
import {
    type CurrentTickers,
    findContestedMappings,
    findTickerRenames,
    hasSharedCusip,
    resolveCusipMapConflicts,
} from '../../lib/cusipMapConflicts';

type Row = { cusip: string; symbol: string; source: 'fmp' | 'openfigi' };
const row = (
    cusip: string,
    symbol: string,
    source: Row['source'] = 'fmp'
): Row => ({ cusip, symbol, source });

const SHARED = '084670702';
const NONE = new Map<string, string>();

const NO_TICKERS: CurrentTickers = new Map();
/** SEC list where every ticker is its own company. */
const listed = (...tickers: string[]): CurrentTickers =>
    new Map(tickers.map((ticker, i) => [ticker, i + 1]));

describe('resolveCusipMapConflicts', () => {
    describe('when every CUSIP has one symbol', () => {
        it('returns the rows unchanged with no conflicts', () => {
            const rows = [row('037833100', 'AAPL'), row('594918104', 'MSFT')];
            expect(resolveCusipMapConflicts(rows, NONE, NO_TICKERS)).toEqual({
                rows,
                conflicts: [],
            });
        });

        it('collapses the same (CUSIP, symbol) given twice to its last row, without a conflict', () => {
            expect(
                resolveCusipMapConflicts(
                    [
                        row(SHARED, 'BRK-B', 'fmp'),
                        row(SHARED, 'BRK-B', 'openfigi'),
                    ],
                    NONE,
                    NO_TICKERS
                )
            ).toEqual({
                rows: [row(SHARED, 'BRK-B', 'openfigi')],
                conflicts: [],
            });
        });
    });

    describe('when two symbols claim one CUSIP and the map has no live symbol for it', () => {
        it('keeps the lexicographically smallest symbol', () => {
            const { rows } = resolveCusipMapConflicts(
                [row(SHARED, 'XYZW'), row(SHARED, 'XYZ'), row(SHARED, 'XYZU')],
                NONE,
                NO_TICKERS
            );
            expect(rows).toEqual([row(SHARED, 'XYZ')]);
        });

        it('reports the kept symbol and the dropped ones in sorted order', () => {
            const { conflicts } = resolveCusipMapConflicts(
                [row(SHARED, 'XYZW'), row(SHARED, 'XYZ'), row(SHARED, 'XYZU')],
                NONE,
                NO_TICKERS
            );
            expect(conflicts).toEqual([
                { cusip: SHARED, kept: 'XYZ', dropped: ['XYZU', 'XYZW'] },
            ]);
        });

        it('gives the same answer whatever the input order', () => {
            const forward = resolveCusipMapConflicts(
                [row(SHARED, 'BRKB'), row(SHARED, 'BRK-B')],
                NONE,
                NO_TICKERS
            );
            const backward = resolveCusipMapConflicts(
                [row(SHARED, 'BRK-B'), row(SHARED, 'BRKB')],
                NONE,
                NO_TICKERS
            );
            expect(backward).toEqual(forward);
        });

        it('leaves the other CUSIPs of the input alone', () => {
            const { rows } = resolveCusipMapConflicts(
                [
                    row('037833100', 'AAPL'),
                    row(SHARED, 'BRKB'),
                    row(SHARED, 'BRK-B'),
                ],
                NONE,
                NO_TICKERS
            );
            expect(rows).toEqual([
                row('037833100', 'AAPL'),
                row(SHARED, 'BRK-B'),
            ]);
        });
    });

    describe('when the map already holds the CUSIP under a live symbol', () => {
        const existing = new Map([[SHARED, 'BRKB']]);

        it('keeps the mapped symbol even if it is not the smallest', () => {
            const result = resolveCusipMapConflicts(
                [row(SHARED, 'BRK-B'), row(SHARED, 'BRKB')],
                existing,
                NO_TICKERS
            );
            expect(result).toEqual({
                rows: [row(SHARED, 'BRKB')],
                conflicts: [
                    { cusip: SHARED, kept: 'BRKB', dropped: ['BRK-B'] },
                ],
            });
        });

        it('writes nothing for the CUSIP when the input lacks the mapped symbol', () => {
            const result = resolveCusipMapConflicts(
                [row(SHARED, 'BRK-B')],
                existing,
                NO_TICKERS
            );
            expect(result).toEqual({
                rows: [],
                conflicts: [
                    { cusip: SHARED, kept: 'BRKB', dropped: ['BRK-B'] },
                ],
            });
        });

        it('reports no conflict when the input carries only the mapped symbol', () => {
            expect(
                resolveCusipMapConflicts(
                    [row(SHARED, 'BRKB')],
                    existing,
                    NO_TICKERS
                )
            ).toEqual({ rows: [row(SHARED, 'BRKB')], conflicts: [] });
        });
    });
});

describe('findContestedMappings', () => {
    const mapped = (cusip: string, symbol: string) => ({ cusip, symbol });

    it('returns a mapping whose CUSIP another symbol claims', () => {
        expect(
            findContestedMappings(
                [row(SHARED, 'BRKB')],
                [mapped(SHARED, 'BRK-B')]
            )
        ).toEqual([mapped(SHARED, 'BRK-B')]);
    });

    it('ignores a mapping claimed only by its own symbol', () => {
        expect(
            findContestedMappings(
                [row(SHARED, 'BRK-B'), row(SHARED, 'BRK-B', 'openfigi')],
                [mapped(SHARED, 'BRK-B')]
            )
        ).toEqual([]);
    });

    it('returns a mapping when its own symbol and another one both claim the CUSIP', () => {
        expect(
            findContestedMappings(
                [row(SHARED, 'BRK-B'), row(SHARED, 'BRKB')],
                [mapped(SHARED, 'BRK-B')]
            )
        ).toEqual([mapped(SHARED, 'BRK-B')]);
    });

    it('ignores a mapping whose CUSIP no input row carries', () => {
        expect(
            findContestedMappings(
                [row('037833100', 'AAPL')],
                [mapped(SHARED, 'BRK-B')]
            )
        ).toEqual([]);
    });

    it('matches the row-by-row scan on a mixed input, in mapping order', () => {
        const rows = [
            row('A00000001', 'AAA'),
            row('B00000002', 'BBB'),
            row('B00000002', 'BBBW'),
            row('C00000003', 'CCC'),
            row('D00000004', 'DDD'),
        ];
        const existing = [
            mapped('D00000004', 'DDX'),
            mapped('A00000001', 'AAA'),
            mapped('B00000002', 'BBB'),
            mapped('C00000003', 'CCX'),
            mapped('E00000005', 'EEE'),
        ];
        const scanned = existing.filter(m =>
            rows.some(r => r.cusip === m.cusip && r.symbol !== m.symbol)
        );
        expect(findContestedMappings(rows, existing)).toEqual(scanned);
        expect(scanned).toEqual([
            mapped('D00000004', 'DDX'),
            mapped('B00000002', 'BBB'),
            mapped('C00000003', 'CCX'),
        ]);
    });
});

describe('resolveCusipMapConflicts with the current SEC tickers', () => {
    const CUSIP = '852234103';
    const held = new Map([[CUSIP, 'SQ']]);

    it('gives the CUSIP to the current ticker when the live mapped one is no longer current (SQ to XYZ)', () => {
        expect(
            resolveCusipMapConflicts([row(CUSIP, 'XYZ')], held, listed('XYZ'))
        ).toEqual({ rows: [row(CUSIP, 'XYZ')], conflicts: [] });
    });

    it('prefers the current common ticker for a CUSIP the map does not have yet', () => {
        expect(
            resolveCusipMapConflicts(
                [row(CUSIP, 'SQ'), row(CUSIP, 'XYZ')],
                NONE,
                listed('XYZ')
            )
        ).toEqual({
            rows: [row(CUSIP, 'XYZ')],
            conflicts: [{ cusip: CUSIP, kept: 'XYZ', dropped: ['SQ'] }],
        });
    });

    it('prefers the current ticker over an earlier symbol that is not one', () => {
        expect(
            resolveCusipMapConflicts(
                [row(CUSIP, 'ABC'), row(CUSIP, 'XYZ')],
                held,
                listed('XYZ')
            )
        ).toEqual({
            rows: [row(CUSIP, 'XYZ')],
            conflicts: [{ cusip: CUSIP, kept: 'XYZ', dropped: ['ABC'] }],
        });
    });

    it.each([
        ['the mapped ticker is still current', listed('SQ', 'XYZ')],
        ['neither ticker is current', listed('AAPL')],
        ['the list could not be read', NO_TICKERS],
    ])('keeps the mapped symbol when %s', (_label, current) => {
        expect(
            resolveCusipMapConflicts([row(CUSIP, 'XYZ')], held, current)
        ).toEqual({
            rows: [],
            conflicts: [{ cusip: CUSIP, kept: 'SQ', dropped: ['XYZ'] }],
        });
    });

    it('treats the two spellings of a class share as the same ticker', () => {
        expect(
            resolveCusipMapConflicts(
                [row(SHARED, 'BRK.B')],
                new Map([[SHARED, 'BRK-B']]),
                listed('BRK-B')
            ).rows
        ).toEqual([]);
    });
});

describe('findTickerRenames', () => {
    const mapped = [{ cusip: '1', symbol: 'SQ' }];

    it('reports a mapped ticker replaced by a current one', () => {
        expect(
            findTickerRenames(
                [{ cusip: '1', symbol: 'XYZ' }],
                mapped,
                listed('XYZ')
            )
        ).toEqual([{ from: 'SQ', to: 'XYZ' }]);
    });

    it.each([
        ['a new CUSIP', { cusip: '2', symbol: 'XYZ' }, ['XYZ']],
        ['the same symbol', { cusip: '1', symbol: 'SQ' }, []],
        ['a newcomer that is not current', { cusip: '1', symbol: 'SQW' }, []],
        [
            'a mapped ticker that is current',
            { cusip: '1', symbol: 'XYZ' },
            ['SQ', 'XYZ'],
        ],
    ])('ignores %s', (_label, written, current) => {
        expect(
            findTickerRenames([written], mapped, listed(...current))
        ).toEqual([]);
    });
});

describe('derivative listings are never a ticker change', () => {
    const CUSIP = '852234103';
    const held = new Map([[CUSIP, 'SQ']]);

    it.each(['XYZ-PA', 'XYZ-A', 'XYZW'])(
        'refuses %s, a listing of the same company as the shorter current ticker',
        derivative => {
            const tickers = new Map([
                ['XYZ', 7],
                [derivative, 7],
            ]);
            expect(
                resolveCusipMapConflicts(
                    [row(CUSIP, derivative)],
                    held,
                    tickers
                ).rows
            ).toEqual([]);
            expect(
                findTickerRenames(
                    [{ cusip: CUSIP, symbol: derivative }],
                    [{ cusip: CUSIP, symbol: 'SQ' }],
                    tickers
                )
            ).toEqual([]);
        }
    );

    it('accepts a ticker that only shares its first letters with another company (TEAD next to TE)', () => {
        expect(
            resolveCusipMapConflicts(
                [row(CUSIP, 'TEAD')],
                held,
                listed('TE', 'TEAD')
            ).rows
        ).toEqual([row(CUSIP, 'TEAD')]);
    });

    it.each(['ACME-PA', 'ACMEW'])(
        'refuses %s when the old common ticker itself is missing from the list',
        derivative => {
            expect(
                resolveCusipMapConflicts(
                    [row(CUSIP, derivative)],
                    new Map([[CUSIP, 'ACME']]),
                    listed(derivative)
                ).rows
            ).toEqual([]);
        }
    );

    it.each([
        ['CRA', 'CRAI'],
        ['FI', 'FISV'],
        ['ABC', 'ABCDE'],
        ['ACME', 'ACMEXY'],
        ['ACME', 'BCMEW'],
    ])('accepts %s to %s as a ticker change', (from, to) => {
        expect(
            resolveCusipMapConflicts(
                [row(CUSIP, to)],
                new Map([[CUSIP, from]]),
                listed(to)
            ).rows
        ).toEqual([row(CUSIP, to)]);
    });
});

describe('a claimant outside the SEC list', () => {
    it('is never a rename target, one-letter tickers included', () => {
        expect(
            findTickerRenames(
                [{ cusip: '1', symbol: 'Z' }],
                [{ cusip: '1', symbol: 'SQ' }],
                listed('AAPL')
            )
        ).toEqual([]);
    });
});

describe('hasSharedCusip', () => {
    it('is true only when two symbols claim one CUSIP', () => {
        expect(hasSharedCusip([row('1', 'SQ'), row('1', 'XYZ')])).toBe(true);
        expect(hasSharedCusip([row('1', 'SQ'), row('1', 'SQ')])).toBe(false);
        expect(hasSharedCusip([row('1', 'SQ'), row('2', 'XYZ')])).toBe(false);
    });
});
