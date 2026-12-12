const mocks = vi.hoisted(() => ({
    fetchEarningsCalendar: vi.fn(),
    loadEarningsHintBounded: vi.fn(),
    getTickerDisplayNames: vi.fn(),
    getProfile: vi.fn(),
}));
vi.mock('server-only', () => ({}));
vi.mock('@/shared/api/fmp/marketCalendarClient', async importOriginal => ({
    ...(await importOriginal<
        typeof import('@/shared/api/fmp/marketCalendarClient')
    >()),
    fetchEarningsCalendar: mocks.fetchEarningsCalendar,
}));
vi.mock('@/entities/analyst-views/server/loadEarningsHint', () => ({
    loadEarningsHintBounded: mocks.loadEarningsHintBounded,
}));
vi.mock('@/entities/ticker/server/koreanNameStore', () => ({
    getTickerDisplayNames: mocks.getTickerDisplayNames,
}));
vi.mock('@/shared/api/fmp/getFundamentalDataProvider', () => ({
    getFundamentalDataProvider: () => ({ getProfile: mocks.getProfile }),
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { normalizeEarningsCalendar } from '@/shared/api/fmp/marketCalendarClient';
import { SECTOR_STOCKS } from '@/shared/config/dashboard-tickers';
import { POPULAR_TICKERS } from '@/shared/config/popular-tickers';
import {
    loadEarningsOutcomes,
    type EarningsReactionReaders,
} from '../api/loadEarningsOutcomes';
import { EARNINGS_OUTCOME_CANDIDATE_LIMIT } from '../lib/earningsOutcomes';
import { isNotableSymbol } from '../lib/selectNotable';

const wire = (
    symbol: string,
    date: string,
    eps: number | null = 1.5
): Record<string, unknown> => ({
    symbol,
    date,
    epsActual: eps,
    epsEstimated: 1.2,
    revenueActual: eps === null ? null : 10_000_000_000,
    revenueEstimated: 9_000_000_000,
});

const hint = (date: string, session: 'before_market' | 'after_market') => ({
    date,
    isEstimate: false,
    session,
    callAt: null,
});

const CAPS: Record<string, number> = {
    AAPL: 3_000e9,
    ORCL: 500e9,
    NVDA: 4_000e9,
    SMALLCO: 1e9,
};

function readers(
    overrides: Partial<EarningsReactionReaders> = {}
): EarningsReactionReaders {
    return {
        regularChangePct: vi.fn().mockResolvedValue(1.1),
        extendedChangePct: vi
            .fn()
            .mockImplementation(
                async (symbols: readonly string[]) =>
                    new Map(symbols.map(symbol => [symbol, -2.5]))
            ),
        ...overrides,
    };
}

beforeEach(() => {
    vi.clearAllMocks();
    mocks.getTickerDisplayNames.mockResolvedValue({
        ORCL: { koreanName: '오라클' },
    });
    mocks.getProfile.mockImplementation(async (symbol: string) =>
        symbol in CAPS ? { symbol, marketCap: CAPS[symbol] } : null
    );
    const hints: Record<string, ReturnType<typeof hint>> = {
        ORCL: hint('2026-12-09', 'after_market'),
        AAPL: hint('2026-12-09', 'before_market'),
    };
    mocks.loadEarningsHintBounded.mockImplementation(
        async (symbol: string) => hints[symbol] ?? null
    );
});

describe('loadEarningsOutcomes: 후보 조회', () => {
    it('프로필을 못 읽은 후보는 건너뛰고 읽은 후보만 싣는다', async () => {
        // MSFT는 `CAPS`에 없어 프로필이 null이다.
        mocks.fetchEarningsCalendar.mockResolvedValue(
            normalizeEarningsCalendar([
                wire('AAPL', '2026-12-09'),
                wire('MSFT', '2026-12-09'),
            ])
        );

        const result = await loadEarningsOutcomes(
            [{ date: '2026-12-09' }],
            'close',
            readers()
        );

        expect(result.map(item => item.symbol)).toEqual(['AAPL']);
    });

    it('후보가 하나도 없으면 던지지 않고 빈 배열이며 시세 출처를 부르지 않는다', async () => {
        mocks.fetchEarningsCalendar.mockResolvedValue(
            normalizeEarningsCalendar([
                wire('AAPL', '2026-12-10'),
                wire('ZZZZQ', '2026-12-09'),
            ])
        );
        const r = readers();

        const result = await loadEarningsOutcomes(
            [{ date: '2026-12-09' }],
            'close',
            r
        );

        expect(result).toEqual([]);
        expect(r.extendedChangePct).not.toHaveBeenCalled();
        expect(r.regularChangePct).not.toHaveBeenCalled();
    });

    it('프로필은 후보 상한의 두 배까지 읽는다', async () => {
        const symbols = [
            ...POPULAR_TICKERS,
            ...SECTOR_STOCKS.map(s => s.symbol),
        ]
            .filter(isNotableSymbol)
            .filter((symbol, index, all) => all.indexOf(symbol) === index)
            .slice(0, EARNINGS_OUTCOME_CANDIDATE_LIMIT * 3);
        mocks.fetchEarningsCalendar.mockResolvedValue(
            normalizeEarningsCalendar(
                symbols.map(symbol => wire(symbol, '2026-12-09'))
            )
        );
        mocks.getProfile.mockImplementation(async (symbol: string) => ({
            symbol,
            marketCap: 100e9,
        }));

        await loadEarningsOutcomes(
            [{ date: '2026-12-09' }],
            'close',
            readers()
        );

        expect(symbols).toHaveLength(EARNINGS_OUTCOME_CANDIDATE_LIMIT * 3);
        expect(mocks.getProfile).toHaveBeenCalledTimes(
            EARNINGS_OUTCOME_CANDIDATE_LIMIT * 2
        );
    });
});

describe('loadEarningsOutcomes (close)', () => {
    it('시가총액 큰 순으로 싣고 정규장 반응을, 시간외 시세가 있으면 시간외 반응도 붙인다', async () => {
        mocks.fetchEarningsCalendar.mockResolvedValue(
            normalizeEarningsCalendar([
                wire('ORCL', '2026-12-09'),
                wire('AAPL', '2026-12-09'),
                wire('NVDA', '2026-12-09'),
            ])
        );
        const r = readers({
            extendedChangePct: vi
                .fn()
                .mockImplementation(
                    async (symbols: readonly string[]) =>
                        new Map(
                            symbols.map(symbol => [
                                symbol,
                                symbol === 'ORCL' ? -2.5 : null,
                            ])
                        )
                ),
        });

        const result = await loadEarningsOutcomes(
            [{ date: '2026-12-09' }],
            'close',
            r
        );

        expect(
            result.map(
                ({ symbol, nameKo, timing, reaction, afterHoursReaction }) => ({
                    symbol,
                    nameKo,
                    timing,
                    reaction,
                    afterHoursReaction,
                })
            )
        ).toEqual([
            {
                symbol: 'NVDA',
                nameKo: expect.any(String),
                timing: null,
                reaction: { session: 'regular', changePct: 1.1 },
                afterHoursReaction: undefined,
            },
            {
                symbol: 'AAPL',
                nameKo: expect.any(String),
                timing: 'bmo',
                reaction: { session: 'regular', changePct: 1.1 },
                afterHoursReaction: undefined,
            },
            {
                symbol: 'ORCL',
                nameKo: '오라클',
                timing: 'amc',
                reaction: { session: 'regular', changePct: 1.1 },
                afterHoursReaction: { session: 'after-hours', changePct: -2.5 },
            },
        ]);
        expect(r.extendedChangePct).toHaveBeenCalledWith(
            expect.arrayContaining(['ORCL', 'AAPL', 'NVDA'])
        );
    });

    it('발표 시점 힌트가 없어도(다음 분기로 넘어간 뒤) 실적과 반응을 싣는다', async () => {
        mocks.loadEarningsHintBounded.mockResolvedValue(null);
        mocks.fetchEarningsCalendar.mockResolvedValue(
            normalizeEarningsCalendar([wire('ORCL', '2026-12-09')])
        );

        const result = await loadEarningsOutcomes(
            [{ date: '2026-12-09' }],
            'close',
            readers()
        );

        expect(
            result.map(item => [item.symbol, item.timing, item.reaction])
        ).toEqual([['ORCL', null, { session: 'regular', changePct: 1.1 }]]);
    });

    it('시가총액이 하한 미만이거나 실제치가 없는 종목은 뺀다', async () => {
        mocks.fetchEarningsCalendar.mockResolvedValue(
            normalizeEarningsCalendar([
                wire('AAPL', '2026-12-09', null),
                wire('ORCL', '2026-12-09'),
            ])
        );
        mocks.getProfile.mockImplementation(async (symbol: string) => ({
            symbol,
            marketCap: symbol === 'ORCL' ? 49e9 : 3_000e9,
        }));

        const result = await loadEarningsOutcomes(
            [{ date: '2026-12-09' }],
            'close',
            readers()
        );

        expect(result).toEqual([]);
    });

    it('반응 시세를 못 읽어도 실적은 싣고 반응만 null이다', async () => {
        mocks.fetchEarningsCalendar.mockResolvedValue(
            normalizeEarningsCalendar([wire('ORCL', '2026-12-09')])
        );

        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

        const result = await loadEarningsOutcomes(
            [{ date: '2026-12-09' }],
            'close',
            readers({
                regularChangePct: vi.fn().mockRejectedValue(new Error('x')),
                extendedChangePct: vi.fn().mockRejectedValue(new Error('x')),
            })
        );

        expect(
            result.map(item => [item.reaction, item.afterHoursReaction])
        ).toEqual([[null, undefined]]);
        // 읽기 실패는 조용히 삼키지 않고 경고로 남긴다(정규장 1건 + 확장 시세 1건).
        expect(warn).toHaveBeenCalledTimes(2);
        warn.mockRestore();
    });

    it('FMP가 던지면 던진다', async () => {
        mocks.fetchEarningsCalendar.mockRejectedValue(new Error('fmp'));

        await expect(
            loadEarningsOutcomes([{ date: '2026-12-09' }], 'close', readers())
        ).rejects.toThrow('fmp');
    });

    it('빈 응답은 실패다', async () => {
        mocks.fetchEarningsCalendar.mockResolvedValue([]);

        await expect(
            loadEarningsOutcomes([{ date: '2026-12-09' }], 'close', readers())
        ).rejects.toThrow('empty');
    });

    it('후보 프로필을 하나도 못 읽으면 실패다', async () => {
        mocks.fetchEarningsCalendar.mockResolvedValue(
            normalizeEarningsCalendar([wire('ORCL', '2026-12-09')])
        );
        mocks.getProfile.mockRejectedValue(new Error('x'));

        await expect(
            loadEarningsOutcomes([{ date: '2026-12-09' }], 'close', readers())
        ).rejects.toThrow('market cap');
    });
});

describe('loadEarningsOutcomes (preopen)', () => {
    it('전 거래일 발표분과 오늘 이미 나온 실적을 시점 구분 없이 싣고 반응은 프리마켓이다', async () => {
        mocks.fetchEarningsCalendar.mockResolvedValue(
            normalizeEarningsCalendar([
                wire('ORCL', '2026-12-09'),
                wire('AAPL', '2026-12-09'),
                wire('NVDA', '2026-12-10'),
                wire('MSFT', '2026-12-10', null),
            ])
        );
        mocks.loadEarningsHintBounded.mockResolvedValue(null);
        const r = readers();

        const result = await loadEarningsOutcomes(
            [{ date: '2026-12-09' }, { date: '2026-12-10' }],
            'preopen',
            r
        );

        // 시점 힌트가 비어도 빠지지 않는다. 오늘 실제치가 아직 없는 MSFT만 빠진다.
        expect(
            result.map(item => [item.symbol, item.timing, item.reaction])
        ).toEqual([
            ['NVDA', null, { session: 'pre-market', changePct: -2.5 }],
            ['AAPL', null, { session: 'pre-market', changePct: -2.5 }],
            ['ORCL', null, { session: 'pre-market', changePct: -2.5 }],
        ]);
        expect(r.regularChangePct).not.toHaveBeenCalled();
        expect(mocks.fetchEarningsCalendar).toHaveBeenCalledWith(
            '2026-12-09',
            '2026-12-10'
        );
    });

    it('확정된 힌트가 있으면 발표 시점을 라벨로만 붙인다', async () => {
        mocks.fetchEarningsCalendar.mockResolvedValue(
            normalizeEarningsCalendar([wire('ORCL', '2026-12-09')])
        );

        const result = await loadEarningsOutcomes(
            [{ date: '2026-12-09' }],
            'preopen',
            readers()
        );

        expect(result.map(item => item.timing)).toEqual(['amc']);
    });
});
