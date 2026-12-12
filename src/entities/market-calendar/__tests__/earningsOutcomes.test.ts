import { describe, expect, it } from 'vitest';
import type { FmpEarningsCalendarRow } from '@/shared/api/fmp/marketCalendarClient';
import {
    rankByMarketCap,
    reportedCandidates,
    toOutcomes,
    topCandidates,
} from '../lib/earningsOutcomes';

const row = (
    symbol: string,
    overrides: Partial<FmpEarningsCalendarRow> = {}
): FmpEarningsCalendarRow => ({
    symbol,
    date: '2026-12-09',
    epsActual: 1,
    epsEstimated: 0.9,
    revenueActual: 100,
    revenueEstimated: 90,
    ...overrides,
});

describe('reportedCandidates', () => {
    it('그 날짜에 실제치가 있는 주요 종목만, 같은 심볼은 한 번', () => {
        const result = reportedCandidates(
            [
                row('AAPL'),
                row('AAPL', { epsActual: 9 }),
                row('MSFT', { date: '2026-12-10' }),
                row('NVDA', { epsActual: null, revenueActual: null }),
                row('NVDA', { epsActual: null, revenueActual: 5 }),
                row('ZZZZQ'),
            ],
            '2026-12-09'
        );

        expect(result.map(item => [item.symbol, item.epsActual])).toEqual([
            ['AAPL', 1],
            ['NVDA', null],
        ]);
    });
});

describe('reportedCandidates 순서', () => {
    it('FMP 응답 순서와 상관없이 주요 종목 우선순위로 나온다', () => {
        const rows = ['ORCL', 'AAPL', 'NVDA', 'MSFT'].map(symbol =>
            row(symbol)
        );

        expect(
            reportedCandidates(rows, '2026-12-09').map(item => item.symbol)
        ).toEqual(['AAPL', 'MSFT', 'NVDA', 'ORCL']);
        expect(
            reportedCandidates([...rows].reverse(), '2026-12-09').map(
                item => item.symbol
            )
        ).toEqual(['AAPL', 'MSFT', 'NVDA', 'ORCL']);
    });
});

describe('우선순위가 심볼 순서와 다를 때', () => {
    // 우선순위는 NVDA가 GOOGL보다 앞이지만 심볼 순으로는 GOOGL이 앞이다.
    it('후보는 우선순위가 먼저고 심볼 순은 우선순위가 같을 때만 쓴다', () => {
        const rows = [row('GOOGL'), row('NVDA')];

        expect(
            reportedCandidates(rows, '2026-12-09').map(item => item.symbol)
        ).toEqual(['NVDA', 'GOOGL']);
        expect(topCandidates(rows, 2).map(item => item.symbol)).toEqual([
            'NVDA',
            'GOOGL',
        ]);
    });

    it('우선순위가 같은(목록 밖) 심볼은 심볼 순이다', () => {
        const rows = [row('ZZZZQ'), row('AAAAQ')];

        expect(topCandidates(rows, 2).map(item => item.symbol)).toEqual([
            'AAAAQ',
            'ZZZZQ',
        ]);
    });
});

describe('reportedCandidates: 실제치 한쪽만 있을 때', () => {
    it('주당순이익만 있고 매출이 없어도 발표된 것이다', () => {
        const result = reportedCandidates(
            [row('AAPL', { revenueActual: null })],
            '2026-12-09'
        );

        expect(result.map(item => item.symbol)).toEqual(['AAPL']);
    });
});

describe('rankByMarketCap', () => {
    const caps = new Map([
        ['AAPL', 3_000e9],
        ['MSFT', 3_000e9],
        ['ORCL', 500e9],
        ['SMALL', 49_999_999_999],
        ['EDGE', 50_000_000_000],
    ]);

    it('하한 이상만(하한 값 포함) 큰 순, 같으면 심볼 순, 시가총액 모르면 뺀다', () => {
        const rows = ['EDGE', 'SMALL', 'MSFT', 'ORCL', 'AAPL', 'NOCAP'].map(
            symbol => ({ symbol })
        );

        expect(rankByMarketCap(rows, caps).map(r => r.symbol)).toEqual([
            'AAPL',
            'MSFT',
            'ORCL',
            'EDGE',
        ]);
    });
});

describe('topCandidates', () => {
    it('주요 종목 우선순위(같으면 심볼 순)로 다시 줄 세워 limit건만 남긴다', () => {
        const rows = ['NVDA', 'MSFT', 'AAPL', 'ORCL'].map(symbol =>
            row(symbol)
        );

        expect(topCandidates(rows, 3).map(item => item.symbol)).toEqual([
            'AAPL',
            'MSFT',
            'NVDA',
        ]);
        expect(
            topCandidates([...rows].reverse(), 3).map(item => item.symbol)
        ).toEqual(['AAPL', 'MSFT', 'NVDA']);
    });
});

describe('toOutcomes', () => {
    it('상위 limit건만 싣고 반응이 없으면 null, 시간외 반응은 있을 때만 필드를 둔다', () => {
        const bases = ['A1', 'A2', 'A3'].map(symbol => ({
            row: row(symbol),
            nameKo: symbol,
            timing: 'amc' as const,
        }));

        const result = toOutcomes(
            bases,
            new Map([
                [
                    'A1',
                    {
                        reaction: {
                            session: 'regular' as const,
                            changePct: 1,
                        },
                        afterHoursReaction: {
                            session: 'after-hours' as const,
                            changePct: 2,
                        },
                    },
                ],
                ['A2', { reaction: null, afterHoursReaction: null }],
            ]),
            2
        );

        expect(
            result.map(item => [
                item.symbol,
                item.reaction,
                item.afterHoursReaction,
            ])
        ).toEqual([
            [
                'A1',
                { session: 'regular', changePct: 1 },
                { session: 'after-hours', changePct: 2 },
            ],
            ['A2', null, undefined],
        ]);
        expect('afterHoursReaction' in result[1]).toBe(false);
    });
});
