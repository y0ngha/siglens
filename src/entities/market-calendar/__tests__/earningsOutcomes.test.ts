import { describe, expect, it } from 'vitest';
import type { FmpEarningsCalendarRow } from '@/shared/api/fmp/marketCalendarClient';
import {
    belongsToArticle,
    isPriorDayReport,
    pickReaction,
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
    it('그 날짜에 실제치가 있는 종목만, 같은 심볼은 한 번(인기 목록 밖 종목도 남는다)', () => {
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
            ['ZZZZQ', 1],
        ]);
    });

    it('한국 종목·펀드·OTC 심볼 꼴(다섯 글자 끝 F·Y)은 뺀다', () => {
        const result = reportedCandidates(
            [
                row('005930.KS'),
                row('035720.KQ'),
                row('SPY'),
                row('SKHSF'),
                row('SUTNY'),
                row('AZO'),
                row('GOOGL'),
            ],
            '2026-12-09'
        );

        expect(result.map(item => item.symbol)).toEqual(['GOOGL', 'AZO']);
    });

    it('인기 목록 밖 종목은 매출 예상치가 큰 순이고 예상치가 없으면 맨 뒤, 같으면 심볼 순이다', () => {
        const rows = [
            row('ZZZB', { revenueEstimated: null }),
            row('ZZZE', { revenueEstimated: 0 }),
            row('ZZZA', { revenueEstimated: 5e9 }),
            row('ZZZD', { revenueEstimated: 5e9 }),
            row('ZZZC', { revenueEstimated: 9e9 }),
            row('AAPL', { revenueEstimated: 1 }),
        ];

        expect(
            reportedCandidates(rows, '2026-12-09').map(item => item.symbol)
        ).toEqual(['AAPL', 'ZZZC', 'ZZZA', 'ZZZD', 'ZZZE', 'ZZZB']);
        expect(topCandidates(rows, 3).map(item => item.symbol)).toEqual([
            'AAPL',
            'ZZZC',
            'ZZZA',
        ]);
    });
});

describe('pickReaction: 시점이 가리키는 세션의 값만 반응이다', () => {
    const base = {
        mode: 'close' as const,
        date: '2026-12-09',
        latestDate: '2026-12-09',
        regularPct: 8.72,
        extendedPct: -2.5,
    };

    it('시점을 모르면 어느 세션의 값도 반응으로 싣지 않는다(정규장 등락을 실적 반응으로 쓰지 않는다)', () => {
        expect(pickReaction({ ...base, timing: null })).toBeNull();
        expect(
            pickReaction({ ...base, timing: null, mode: 'preopen' })
        ).toBeNull();
    });

    it('마감 글: 장전 발표는 정규장, 장후 발표는 시간외다', () => {
        expect(pickReaction({ ...base, timing: 'bmo' })).toEqual({
            session: 'regular',
            changePct: 8.72,
        });
        expect(pickReaction({ ...base, timing: 'amc' })).toEqual({
            session: 'after-hours',
            changePct: -2.5,
        });
    });

    it('마감 글: 해당 세션 값이 없으면 null이다(다른 세션 값으로 대신하지 않는다)', () => {
        expect(
            pickReaction({ ...base, timing: 'bmo', regularPct: null })
        ).toBeNull();
        expect(
            pickReaction({ ...base, timing: 'amc', extendedPct: null })
        ).toBeNull();
    });

    it('장 시작 전 글: 장후 발표는 프리마켓, 오늘 장전 발표도 프리마켓이다', () => {
        const preopen = { ...base, mode: 'preopen' as const };

        expect(pickReaction({ ...preopen, timing: 'amc' })).toEqual({
            session: 'pre-market',
            changePct: -2.5,
        });
        expect(pickReaction({ ...preopen, timing: 'bmo' })).toEqual({
            session: 'pre-market',
            changePct: -2.5,
        });
        expect(
            pickReaction({ ...preopen, timing: 'amc', extendedPct: null })
        ).toBeNull();
    });

    it('장 시작 전 글: 전 거래일 장전 발표는 정규장에서 이미 반응했으므로 프리마켓 등락은 반응이 아니다', () => {
        expect(
            pickReaction({
                ...base,
                mode: 'preopen',
                timing: 'bmo',
                date: '2026-12-08',
                latestDate: '2026-12-09',
            })
        ).toBeNull();
        expect(
            pickReaction({
                ...base,
                mode: 'preopen',
                timing: 'amc',
                date: '2026-12-08',
                latestDate: '2026-12-09',
            })
        ).toEqual({ session: 'pre-market', changePct: -2.5 });
    });

    it('마감 글: 전 거래일 장후 발표는 글 날짜의 정규장이 반응이다(오늘 시간외가 아니다)', () => {
        const prior = { ...base, date: '2026-12-08', latestDate: '2026-12-09' };

        expect(pickReaction({ ...prior, timing: 'amc' })).toEqual({
            session: 'regular',
            changePct: 8.72,
        });
        expect(
            pickReaction({ ...prior, timing: 'amc', regularPct: null })
        ).toBeNull();
    });
});

describe('belongsToArticle·isPriorDayReport: 마감 글의 전 거래일 조각', () => {
    const base = (date: string, timing: 'bmo' | 'amc' | null) => ({
        row: row('ORCL', { date }),
        nameKo: '오라클',
        timing,
    });

    it('마감 글은 글 날짜 실적과 전 거래일 장후 발표만 싣는다(전 거래일 장전·시점 모름은 뺀다)', () => {
        expect(
            belongsToArticle(base('2026-12-09', 'bmo'), 'close', '2026-12-09')
        ).toBe(true);
        expect(
            belongsToArticle(base('2026-12-09', null), 'close', '2026-12-09')
        ).toBe(true);
        expect(
            belongsToArticle(base('2026-12-08', 'amc'), 'close', '2026-12-09')
        ).toBe(true);
        expect(
            belongsToArticle(base('2026-12-08', 'bmo'), 'close', '2026-12-09')
        ).toBe(false);
        expect(
            belongsToArticle(base('2026-12-08', null), 'close', '2026-12-09')
        ).toBe(false);
    });

    it('장 시작 전 글은 거르지 않는다', () => {
        expect(
            belongsToArticle(base('2026-12-08', 'bmo'), 'preopen', '2026-12-09')
        ).toBe(true);
    });

    it('전 거래일 행인지는 마감 글에서만 본다', () => {
        expect(
            isPriorDayReport(
                row('ORCL', { date: '2026-12-08' }),
                'close',
                '2026-12-09'
            )
        ).toBe(true);
        expect(
            isPriorDayReport(
                row('ORCL', { date: '2026-12-09' }),
                'close',
                '2026-12-09'
            )
        ).toBe(false);
        expect(
            isPriorDayReport(
                row('ORCL', { date: '2026-12-08' }),
                'preopen',
                '2026-12-09'
            )
        ).toBe(false);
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

describe('toOutcomes: 전 거래일 발표 표시', () => {
    it('전 거래일 발표 행에만 reportedPriorDay를 붙인다', () => {
        const bases = [
            {
                row: row('A1'),
                nameKo: 'A1',
                timing: 'amc' as const,
                reportedPriorDay: true as const,
            },
            { row: row('A2'), nameKo: 'A2', timing: 'amc' as const },
        ];

        const result = toOutcomes(bases, new Map(), 5);

        expect(result[0].reportedPriorDay).toBe(true);
        expect('reportedPriorDay' in result[1]).toBe(false);
    });
});
