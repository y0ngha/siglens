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
        openGapPct: vi.fn().mockResolvedValue(null),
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
                wire('ZZZZQ', '2026-12-09', null),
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
    it('시가총액 큰 순으로 싣고 장전 발표는 정규장, 장후 발표는 시간외를 반응으로, 시점을 모르면 반응을 싣지 않는다', async () => {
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
                reaction: null,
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
                reaction: { session: 'after-hours', changePct: -2.5 },
                afterHoursReaction: undefined,
            },
        ]);
        expect(r.extendedChangePct).toHaveBeenCalledWith(
            expect.arrayContaining(['ORCL', 'AAPL', 'NVDA'])
        );
    });

    it('발표 시점을 못 정하면 실적 숫자는 싣고 반응은 싣지 않는다(정규장 등락을 실적 반응으로 쓰지 않는다)', async () => {
        mocks.loadEarningsHintBounded.mockResolvedValue(null);
        mocks.fetchEarningsCalendar.mockResolvedValue(
            normalizeEarningsCalendar([wire('ORCL', '2026-12-09')])
        );
        const r = readers();

        const result = await loadEarningsOutcomes(
            [{ date: '2026-12-09' }],
            'close',
            r
        );

        expect(
            result.map(item => [
                item.symbol,
                item.timing,
                item.epsActual,
                item.reaction,
                item.afterHoursReaction,
            ])
        ).toEqual([['ORCL', null, 1.5, null, undefined]]);
        expect(r.regularChangePct).not.toHaveBeenCalled();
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
            normalizeEarningsCalendar([
                wire('AAPL', '2026-12-09'),
                wire('ORCL', '2026-12-09'),
            ])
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

        // AAPL은 장전(정규장 읽기 실패), ORCL은 장후(확장 시세 읽기 실패).
        expect(
            result.map(item => [item.symbol, item.epsActual, item.reaction])
        ).toEqual([
            ['AAPL', 1.5, null],
            ['ORCL', 1.5, null],
        ]);
        // 읽기 실패는 조용히 삼키지 않고 경고로 남긴다(확장 시세 묶음 1건 + 정규장 1건).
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
    it('전 거래일 발표분과 오늘 이미 나온 실적을 싣고, 오늘 날짜의 실적은 장전이라 프리마켓이 반응이다', async () => {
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

        // 오늘(12-10) 실제치가 있는 NVDA는 장전 발표다. 전 거래일 두 종목은 시점을 못 정해 반응이 없다.
        // 오늘 실제치가 아직 없는 MSFT만 빠진다.
        expect(
            result.map(item => [item.symbol, item.timing, item.reaction])
        ).toEqual([
            ['NVDA', 'bmo', { session: 'pre-market', changePct: -2.5 }],
            ['AAPL', null, null],
            ['ORCL', null, null],
        ]);
        expect(r.regularChangePct).not.toHaveBeenCalled();
        expect(mocks.fetchEarningsCalendar).toHaveBeenCalledWith(
            '2026-12-09',
            '2026-12-10'
        );
    });

    it('전 거래일 장전 발표는 프리마켓 등락이 반응이 아니라 싣지 않고, 장후 발표는 프리마켓이 반응이다', async () => {
        mocks.fetchEarningsCalendar.mockResolvedValue(
            normalizeEarningsCalendar([
                wire('ORCL', '2026-12-09'),
                wire('AAPL', '2026-12-09'),
            ])
        );

        const result = await loadEarningsOutcomes(
            [{ date: '2026-12-09' }, { date: '2026-12-10' }],
            'preopen',
            readers()
        );

        // 힌트: ORCL amc, AAPL bmo(둘 다 12-09 확정).
        expect(
            result.map(item => [item.symbol, item.timing, item.reaction])
        ).toEqual([
            ['AAPL', 'bmo', null],
            ['ORCL', 'amc', { session: 'pre-market', changePct: -2.5 }],
        ]);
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

describe('loadEarningsOutcomes: 발표 시점 추정(힌트가 비었을 때)', () => {
    beforeEach(() => {
        mocks.loadEarningsHintBounded.mockResolvedValue(null);
        mocks.fetchEarningsCalendar.mockResolvedValue(
            normalizeEarningsCalendar([wire('ORCL', '2026-12-09')])
        );
    });

    const extendedOf = (pct: number | null) =>
        vi
            .fn()
            .mockImplementation(
                async (symbols: readonly string[]) =>
                    new Map(symbols.map(symbol => [symbol, pct]))
            );

    it('발표일 시가 갭이 뚜렷하고 시간외가 잠잠하면 장전 발표로 보고 정규장을 반응으로 싣는다(AZO 꼴)', async () => {
        const r = readers({
            openGapPct: vi.fn().mockResolvedValue(3.11),
            extendedChangePct: extendedOf(0.1),
        });

        const [item] = await loadEarningsOutcomes(
            [{ date: '2026-12-09' }],
            'close',
            r
        );

        expect(item.timing).toBe('bmo');
        expect(item.reaction).toEqual({ session: 'regular', changePct: 1.1 });
        expect(r.openGapPct).toHaveBeenCalledWith('ORCL', '2026-12-09');
        expect(r.regularChangePct).toHaveBeenCalledWith('ORCL');
    });

    it('시간외가 뚜렷하고 시가 갭이 잠잠하면 장후 발표로 보고 시간외를 반응으로 싣는다(정규장은 읽지 않는다)', async () => {
        const r = readers({
            openGapPct: vi.fn().mockResolvedValue(0.2),
            extendedChangePct: extendedOf(7.4),
        });

        const [item] = await loadEarningsOutcomes(
            [{ date: '2026-12-09' }],
            'close',
            r
        );

        expect(item.timing).toBe('amc');
        expect(item.reaction).toEqual({
            session: 'after-hours',
            changePct: 7.4,
        });
        expect(r.regularChangePct).not.toHaveBeenCalled();
    });

    it('둘 다 뚜렷하면 시점도 반응도 없다', async () => {
        const [item] = await loadEarningsOutcomes(
            [{ date: '2026-12-09' }],
            'close',
            readers({
                openGapPct: vi.fn().mockResolvedValue(5),
                extendedChangePct: extendedOf(5),
            })
        );

        expect(item.timing).toBeNull();
        expect(item.reaction).toBeNull();
    });

    it('확장 시세가 없으면 일봉을 읽지 않고 시점은 null이다', async () => {
        const r = readers({
            openGapPct: vi.fn().mockResolvedValue(9),
            extendedChangePct: extendedOf(null),
        });

        const [item] = await loadEarningsOutcomes(
            [{ date: '2026-12-09' }],
            'close',
            r
        );

        expect(item.timing).toBeNull();
        expect(r.openGapPct).not.toHaveBeenCalled();
    });

    it('힌트가 시점을 말하면 일봉을 읽지 않는다', async () => {
        mocks.loadEarningsHintBounded.mockResolvedValue(
            hint('2026-12-09', 'after_market')
        );
        const r = readers();

        const [item] = await loadEarningsOutcomes(
            [{ date: '2026-12-09' }],
            'close',
            r
        );

        expect(item.timing).toBe('amc');
        expect(r.openGapPct).not.toHaveBeenCalled();
    });

    it('일봉을 못 읽으면 경고를 남기고 시점은 null이다', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

        const [item] = await loadEarningsOutcomes(
            [{ date: '2026-12-09' }],
            'close',
            readers({
                openGapPct: vi.fn().mockRejectedValue(new Error('bars')),
            })
        );

        expect(item.timing).toBeNull();
        expect(item.reaction).toBeNull();
        expect(warn).toHaveBeenCalledTimes(1);
        warn.mockRestore();
    });

    it('장 시작 전 글에서 전 거래일 실적도 같은 규칙으로 가린다', async () => {
        const [item] = await loadEarningsOutcomes(
            [{ date: '2026-12-09' }, { date: '2026-12-10' }],
            'preopen',
            readers({
                openGapPct: vi.fn().mockResolvedValue(-4),
                extendedChangePct: extendedOf(0.3),
            })
        );

        // 전 거래일 장전 발표: 프리마켓 등락은 반응이 아니다.
        expect(item.timing).toBe('bmo');
        expect(item.reaction).toBeNull();
    });
});

describe('loadEarningsOutcomes (close): 전 거래일 장후 발표', () => {
    const slices = [{ date: '2026-12-09' }, { date: '2026-12-10' }];

    it('전 거래일 장후 발표는 글 날짜의 정규장을 반응으로 싣고 표시를 붙이며, 전 거래일 장전 발표는 뺀다', async () => {
        mocks.fetchEarningsCalendar.mockResolvedValue(
            normalizeEarningsCalendar([
                wire('ORCL', '2026-12-09'),
                wire('AAPL', '2026-12-09'),
                wire('NVDA', '2026-12-10'),
            ])
        );
        const hints: Record<string, ReturnType<typeof hint>> = {
            ORCL: hint('2026-12-09', 'after_market'),
            AAPL: hint('2026-12-09', 'before_market'),
            NVDA: hint('2026-12-10', 'before_market'),
        };
        mocks.loadEarningsHintBounded.mockImplementation(
            async (symbol: string) => hints[symbol] ?? null
        );
        const r = readers();

        const result = await loadEarningsOutcomes(slices, 'close', r);

        expect(
            result.map(({ symbol, reaction, reportedPriorDay }) => ({
                symbol,
                reaction,
                reportedPriorDay,
            }))
        ).toEqual([
            {
                symbol: 'NVDA',
                reaction: { session: 'regular', changePct: 1.1 },
                reportedPriorDay: undefined,
            },
            {
                symbol: 'ORCL',
                reaction: { session: 'regular', changePct: 1.1 },
                reportedPriorDay: true,
            },
        ]);
        expect(r.regularChangePct).toHaveBeenCalledWith('ORCL');
        expect(r.regularChangePct).not.toHaveBeenCalledWith('AAPL');
    });

    it('힌트가 비면 발표일과 글 날짜의 시가 갭을 견줘 시점을 정하고, 못 정하면 뺀다', async () => {
        mocks.loadEarningsHintBounded.mockResolvedValue(null);
        mocks.fetchEarningsCalendar.mockResolvedValue(
            normalizeEarningsCalendar([wire('ORCL', '2026-12-09')])
        );
        const amc = readers({
            openGapPct: vi
                .fn()
                .mockImplementation(async (_symbol: string, date: string) =>
                    date === '2026-12-10' ? 6.2 : 0.1
                ),
        });

        const [item] = await loadEarningsOutcomes(slices, 'close', amc);

        expect(item.timing).toBe('amc');
        expect(item.reportedPriorDay).toBe(true);
        expect(amc.openGapPct).toHaveBeenCalledWith('ORCL', '2026-12-09');
        expect(amc.openGapPct).toHaveBeenCalledWith('ORCL', '2026-12-10');

        const unknown = await loadEarningsOutcomes(
            slices,
            'close',
            readers({ openGapPct: vi.fn().mockResolvedValue(null) })
        );
        expect(unknown).toEqual([]);
    });

    it('시가 갭 읽기가 던지면 그 날짜의 갭은 없는 것으로 보고 시점을 못 정해 뺀다', async () => {
        const warn = vi
            .spyOn(console, 'warn')
            .mockImplementation(() => undefined);
        mocks.loadEarningsHintBounded.mockResolvedValue(null);
        mocks.fetchEarningsCalendar.mockResolvedValue(
            normalizeEarningsCalendar([wire('ORCL', '2026-12-09')])
        );

        const result = await loadEarningsOutcomes(
            slices,
            'close',
            readers({
                openGapPct: vi
                    .fn()
                    .mockImplementation(
                        async (_symbol: string, date: string) => {
                            if (date === '2026-12-10')
                                throw new Error('gap down');
                            return 0.1;
                        }
                    ),
            })
        );

        expect(result).toEqual([]);
        expect(warn).toHaveBeenCalled();
        warn.mockRestore();
    });
});

describe('loadEarningsOutcomes: 인기 목록 밖 대형주(AZO)', () => {
    it('시가총액이 하한을 넘으면 인기 목록에 없어도 싣는다', async () => {
        mocks.fetchEarningsCalendar.mockResolvedValue(
            normalizeEarningsCalendar([
                wire('AZO', '2026-12-08'),
                wire('ORCL', '2026-12-08'),
                wire('TINY', '2026-12-08'),
            ])
        );
        mocks.getProfile.mockImplementation(async (symbol: string) => ({
            symbol,
            marketCap: { AZO: 50.9e9, ORCL: 500e9, TINY: 2e9 }[symbol] ?? 1e9,
        }));

        const result = await loadEarningsOutcomes(
            [{ date: '2026-12-08' }],
            'close',
            readers()
        );

        expect(isNotableSymbol('AZO')).toBe(false);
        expect(result.map(item => item.symbol)).toEqual(['ORCL', 'AZO']);
    });

    it('OTC 심볼 꼴은 시가총액이 커도 프로필을 읽지 않고 뺀다', async () => {
        mocks.fetchEarningsCalendar.mockResolvedValue(
            normalizeEarningsCalendar([
                wire('SKHSF', '2026-12-09'),
                wire('SUTNY', '2026-12-09'),
                wire('ORCL', '2026-12-09'),
            ])
        );
        mocks.getProfile.mockImplementation(async (symbol: string) => ({
            symbol,
            marketCap: 900e9,
        }));

        const result = await loadEarningsOutcomes(
            [{ date: '2026-12-09' }],
            'close',
            readers()
        );

        expect(result.map(item => item.symbol)).toEqual(['ORCL']);
        expect(mocks.getProfile).toHaveBeenCalledTimes(1);
    });

    it('후보가 상한을 넘으면 인기 종목이 먼저, 그다음 매출 예상치가 큰 종목부터 프로필을 읽는다', async () => {
        const unknown = Array.from(
            { length: EARNINGS_OUTCOME_CANDIDATE_LIMIT * 2 },
            (_, i) => `ZZ${String(i).padStart(2, '0')}`
        );
        mocks.fetchEarningsCalendar.mockResolvedValue(
            normalizeEarningsCalendar([
                ...unknown.map((symbol, i) => ({
                    ...wire(symbol, '2026-12-09'),
                    revenueEstimated: (i + 1) * 1e9,
                })),
                wire('AAPL', '2026-12-09'),
            ])
        );
        mocks.getProfile.mockResolvedValue(null);
        mocks.getProfile.mockImplementation(async (symbol: string) => ({
            symbol,
            marketCap: 100e9,
        }));

        await loadEarningsOutcomes(
            [{ date: '2026-12-09' }],
            'close',
            readers()
        );

        const read = mocks.getProfile.mock.calls.map(call => call[0]);
        expect(read).toHaveLength(EARNINGS_OUTCOME_CANDIDATE_LIMIT * 2);
        expect(read).toContain('AAPL');
        // 매출 예상치가 가장 큰 종목은 들고 가장 작은 종목은 밀린다.
        expect(read).toContain('ZZ39');
        expect(read).not.toContain('ZZ00');
    });
});
