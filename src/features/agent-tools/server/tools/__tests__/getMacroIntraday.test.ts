const { readAllInstruments, logDegrade } = vi.hoisted(() => ({
    readAllInstruments: vi.fn(),
    logDegrade: vi.fn(),
}));
vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: () => ({ db: {} }),
}));
vi.mock('@/entities/macro-snapshot/api/macroSnapshotRepository', () => ({
    DrizzleMacroSnapshotRepository: class {
        readAllInstruments = readAllInstruments;
    },
}));
vi.mock('@/shared/lib/logToolDegrade', () => ({
    logToolDegrade: logDegrade,
}));

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    findCoMovements,
    type CoMovementResult,
} from '@/entities/macro-snapshot/lib/coMovement';
import type { MacroSnapshotRow } from '@/entities/macro-snapshot/model';
import {
    INTRADAY_EPISODES_MAX,
    INTRADAY_SLOTS_MAX,
    buildIntradayView,
} from '@/features/agent-tools/lib/macroIntradayView';
import { MACRO_QUOTES_RESULT_MAX_CHARS } from '@/features/agent-tools/lib/truncate';
import { getMacroQuotesTool } from '@/features/agent-tools/server/tools/getMacroQuotes';
import {
    MACRO_SLOT_MS,
    MACRO_SNAPSHOT_RETENTION_MS,
} from '@/shared/config/macroPulse';
import { defined } from '@/shared/test-utils/defined';
import {
    arrayAt,
    numberAt,
    readAt,
    stringAt,
} from '@/shared/test-utils/readAt';

const ctx = {
    userId: 'u',
    tier: 'member' as const,
    locale: 'ko' as const,
    signal: new AbortController().signal,
};
const rt = {
    analysisModel: 'deepseek-v4.1-flash' as const,
    ensureSymbolData: async (): Promise<void> => {},
};

/** 2026-12-10(목) 한국 시간 하루 = 2026-12-09T15:00Z ~ 2026-12-10T15:00Z. */
const DAY_START = Date.parse('2026-12-09T15:00:00.000Z');
const slotAt = (n: number): Date => new Date(DAY_START + n * MACRO_SLOT_MS);

const BASE: Record<string, number> = {
    '^GSPC': 6012.3456,
    '^VIX': 17.1234,
    'CL=F': 70.4321,
};

function snapshotRows(multipliers: readonly Record<string, number>[]) {
    return multipliers.flatMap((mult, n) =>
        Object.entries(BASE).map((entry): MacroSnapshotRow => ({
            slotAt: slotAt(n),
            instrument: entry[0],
            price: entry[1] * (mult[entry[0]] ?? 1),
            changePct: null,
            quoteAt: slotAt(n),
            source: 'yahoo',
        }))
    );
}

const QUIET = {};
const SELL_OFF = { '^GSPC': 0.99, '^VIX': 1.12, 'CL=F': 0.985 };

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-11T02:00:00.000Z'));
});
afterEach(() => {
    vi.useRealTimers();
    vi.resetAllMocks();
});

describe('get_macro_quotes 하루 모드', () => {
    it('같이 움직인 슬롯을 한국 시간 현지 시각과 함께 돌려주고 읽을 범위를 하루로 잡는다', async () => {
        readAllInstruments.mockResolvedValue(
            snapshotRows([QUIET, QUIET, SELL_OFF, SELL_OFF])
        );
        const result = await getMacroQuotesTool(
            { intradayDate: '2026-12-10' },
            ctx,
            rt
        );
        const [from, to] = defined(readAllInstruments.mock.lastCall) as [
            Date,
            Date,
        ];
        // 첫 슬롯의 변화를 재려면 한 슬롯 앞(14:45Z)부터 읽는다.
        expect(from.toISOString()).toBe('2026-12-09T14:45:00.000Z');
        expect(to.toISOString()).toBe('2026-12-10T15:00:00.000Z');
        expect(stringAt(result, 'mode')).toBe('intraday');
        expect(stringAt(result, 'timeZone')).toBe('Asia/Seoul');
        const slots = arrayAt(result, 'slots');
        expect(slots).toHaveLength(1);
        // 00:30Z가 아니라 슬롯 2의 시작 = 2026-12-09T15:30Z = KST 00:30.
        expect(stringAt(slots[0], 'at')).toBe('2026-12-09T15:30:00.000Z');
        expect(stringAt(slots[0], 'local')).toBe('00:30');
        expect(numberAt(slots[0], 'breachedCount')).toBe(3);
        const episodes = arrayAt(result, 'episodes');
        expect(stringAt(episodes[0], 'fromLocal')).toBe('00:30');
        expect(stringAt(episodes[0], 'toLocal')).toBe('00:45');
    });

    it('뉴욕 시간대를 고르면 그 달력 하루와 현지 시각을 쓴다(DST 아님 12월)', async () => {
        readAllInstruments.mockResolvedValue(snapshotRows([QUIET, SELL_OFF]));
        const result = await getMacroQuotesTool(
            { intradayDate: '2026-12-10', timeZone: 'America/New_York' },
            ctx,
            rt
        );
        const [from, to] = defined(readAllInstruments.mock.lastCall) as [
            Date,
            Date,
        ];
        expect(from.toISOString()).toBe('2026-12-10T04:45:00.000Z');
        expect(to.toISOString()).toBe('2026-12-11T05:00:00.000Z');
        expect(stringAt(result, 'timeZone')).toBe('America/New_York');
    });

    it('조용한 날은 같이 움직인 슬롯이 없다고 coverage와 함께 돌려준다', async () => {
        readAllInstruments.mockResolvedValue(snapshotRows([QUIET, QUIET]));
        const result = await getMacroQuotesTool(
            { intradayDate: '2026-12-10' },
            ctx,
            rt
        );
        expect(arrayAt(result, 'slots')).toEqual([]);
        expect(arrayAt(result, 'episodes')).toEqual([]);
        expect(numberAt(readAt(result, 'coverage'), 'slotsRead')).toBe(2);
    });

    it('스냅샷이 하나도 없으면 빈 결과가 아니라 available false다', async () => {
        readAllInstruments.mockResolvedValue([]);
        const result = await getMacroQuotesTool(
            { intradayDate: '2026-12-10' },
            ctx,
            rt
        );
        expect(result).toEqual({
            available: false,
            reason: 'no_snapshots_for_date',
            date: '2026-12-10',
            timeZone: 'Asia/Seoul',
        });
    });

    it('읽기가 실패하면 snapshots_unavailable로 알리고 오류는 기록한다', async () => {
        readAllInstruments.mockRejectedValue(new Error('db down'));
        const result = await getMacroQuotesTool(
            { intradayDate: '2026-12-10' },
            ctx,
            rt
        );
        expect(result).toEqual({
            available: false,
            reason: 'snapshots_unavailable',
        });
        expect(logDegrade).toHaveBeenCalledWith(
            'get_macro_quotes',
            'intraday snapshots',
            expect.any(Error)
        );
    });

    it('30일을 넘긴 날짜는 보관 한도로 거절하고 DB를 읽지 않는다', async () => {
        const result = await getMacroQuotesTool(
            { intradayDate: '2026-11-10' },
            ctx,
            rt
        );
        expect(result).toEqual({
            error: 'date_out_of_retention',
            retentionDays: 30,
        });
        expect(readAllInstruments).not.toHaveBeenCalled();
    });

    it('보관 한도 안의 가장 오래된 하루는 읽는다(경계)', async () => {
        readAllInstruments.mockResolvedValue([]);
        // 2026-11-11 KST 하루의 끝(11-11T15:00Z)은 now(12-11T02:00Z) - 30일(11-11T02:00Z)보다 뒤다.
        await getMacroQuotesTool({ intradayDate: '2026-11-11' }, ctx, rt);
        expect(readAllInstruments).toHaveBeenCalledTimes(1);
    });

    it('하루가 막 시작된 순간(지금이 현지 0시 정각)의 날짜는 아직 읽는다(경계)', async () => {
        readAllInstruments.mockResolvedValue([]);
        vi.setSystemTime(new Date('2026-12-09T15:00:00.000Z'));

        const result = await getMacroQuotesTool(
            { intradayDate: '2026-12-10' },
            ctx,
            rt
        );

        expect(readAllInstruments).toHaveBeenCalledTimes(1);
        expect(stringAt(result, 'reason')).toBe('no_snapshots_for_date');
    });

    it('하루의 끝이 보관 한도와 정확히 같은 날짜는 읽는다(경계)', async () => {
        readAllInstruments.mockResolvedValue([]);
        // 2026-11-10 KST 하루의 끝 = 2026-11-10T15:00Z.
        vi.setSystemTime(
            new Date(
                Date.parse('2026-11-10T15:00:00.000Z') +
                    MACRO_SNAPSHOT_RETENTION_MS
            )
        );

        await getMacroQuotesTool({ intradayDate: '2026-11-10' }, ctx, rt);

        expect(readAllInstruments).toHaveBeenCalledTimes(1);
    });

    it('아직 오지 않은 날짜는 date_in_future와 오늘 날짜를 알린다', async () => {
        const result = await getMacroQuotesTool(
            { intradayDate: '2026-12-12' },
            ctx,
            rt
        );
        expect(result).toEqual({
            error: 'date_in_future',
            today: '2026-12-11',
        });
    });

    it.each([
        [{ intradayDate: ['2026-12-10'] }],
        [{ intradayDate: '2026-02-30' }],
        [{ intradayDate: '12/10' }],
        [{ intradayDate: 20261210 }],
        [{ intradayDate: '2026-12-10', timeZone: 'Europe/London' }],
    ])('잘못된 인자 %j는 invalid_args다', async args => {
        expect(await getMacroQuotesTool(args, ctx, rt)).toEqual({
            error: 'invalid_args',
        });
    });
});

describe('buildIntradayView', () => {
    const wideRows = (slotCount: number): MacroSnapshotRow[] => {
        const instruments = [
            '^GSPC',
            '^DJI',
            '^IXIC',
            '^RUT',
            '^NDX',
            'ES=F',
            'NQ=F',
            '^VIX',
            'GCUSD',
            'BTCUSD',
            '^TNX',
            '2YY=F',
            'DX-Y.NYB',
            'KRW=X',
            'CL=F',
            'NG=F',
        ];
        return Array.from({ length: slotCount }, (_, n) =>
            instruments.map((instrument, k): MacroSnapshotRow => ({
                slotAt: slotAt(n * 2),
                instrument,
                // 슬롯마다 번갈아 크게 움직여 모든 슬롯이 임계값을 넘고 끊겨 있다.
                price: (100 + k) * (n % 2 === 0 ? 1 : 1.03),
                changePct: null,
                quoteAt: slotAt(n * 2),
                source: 'yahoo',
            }))
        ).flat();
    };

    it('임계값에 모든 지표가 걸린 최악의 결과도 도구 결과 상한 안에 든다', () => {
        // 슬롯 3개마다 하나는 쉬어서(1, 4, 7, ...번째가 정지) 두 슬롯짜리 에피소드가 여럿 생긴다.
        const rows = Array.from({ length: 24 }, (_, n) =>
            wideRows(1).map((r): MacroSnapshotRow => ({
                ...r,
                slotAt: slotAt(n),
                quoteAt: null,
                price: r.price * 1.03 ** (n - Math.floor((n + 2) / 3)),
            }))
        ).flat();
        const result = findCoMovements(rows);
        expect(result.episodes.length).toBeGreaterThan(INTRADAY_EPISODES_MAX);
        const view = buildIntradayView(result, 'Asia/Seoul');
        expect(JSON.stringify(view).length).toBeLessThan(
            MACRO_QUOTES_RESULT_MAX_CHARS
        );
        expect(view.slots).toHaveLength(INTRADAY_SLOTS_MAX);
        expect(view.episodes).toHaveLength(INTRADAY_EPISODES_MAX);
        expect(view.episodesOmitted).toBe(
            result.episodes.length - INTRADAY_EPISODES_MAX
        );
    });

    it('슬롯은 상한까지만 싣고 잘린 수를 알리며 시간 순으로 돌려준다', () => {
        const rows = Array.from({ length: 12 }, (_, n) =>
            wideRows(1).map((r): MacroSnapshotRow => ({
                ...r,
                slotAt: slotAt(n),
                quoteAt: null,
                price: r.price * (n % 2 === 0 ? 1 : 1.03),
            }))
        ).flat();
        const result = findCoMovements(rows);
        const view = buildIntradayView(result, 'Asia/Seoul');
        expect(result.slots.length).toBe(11);
        expect(view.slots).toHaveLength(INTRADAY_SLOTS_MAX);
        expect(view.slotsOmitted).toBe(11 - INTRADAY_SLOTS_MAX);
        const times = view.slots.map(s => s.at);
        expect(times).toEqual(times.toSorted());
    });

    it('슬롯이 상한을 넘으면 지표를 많이 넘은 순으로, 같으면 이른 순으로 남기고 시간 순으로 돌려준다', () => {
        const counts = [3, 5, 4, 5, 3, 4, 3];
        // 일부러 늦은 슬롯부터 넣어, 같은 개수끼리의 순서를 입력 순서가 아니라 시각이 정하게 한다.
        const slots = counts
            .map((breachCount, n) => ({
                slotAt: slotAt(n),
                moves: [],
                breachCount,
                groupCount: 2,
            }))
            .toReversed();
        const result: CoMovementResult = {
            slotsRead: 7,
            firstSlot: slotAt(0),
            lastSlot: slotAt(6),
            slots,
            episodes: [],
        };

        const view = buildIntradayView(result, 'Asia/Seoul');

        expect(view.slots.map(s => s.at)).toEqual(
            [0, 1, 2, 3, 5].map(n => slotAt(n).toISOString())
        );
        expect(view.slots.map(s => s.breachedCount)).toEqual([3, 5, 4, 5, 4]);
        expect(view.slotsOmitted).toBe(2);
    });
});
