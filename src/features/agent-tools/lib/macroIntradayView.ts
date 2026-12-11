import type {
    CoMoveEpisode,
    CoMoveSlot,
    CoMovementResult,
} from '@/entities/macro-snapshot/lib/coMovement';
import {
    CO_MOVE_MIN_GROUPS,
    CO_MOVE_MIN_INSTRUMENTS,
    CO_MOVE_RULES,
    MACRO_SLOT_MINUTES,
    macroChangeUnit,
    type MacroInstrument,
} from '@/shared/config/macroPulse';
import { cachedDateTimeFormat } from '@/shared/lib/intlFormatCache';

/** 결과에 싣는 "같이 움직인 슬롯"의 상한. 더 많으면 함께 움직인 지표 수가 많은 순으로 남기고 나머지 수를 알린다. */
export const INTRADAY_SLOTS_MAX = 5;
/** 결과에 싣는 에피소드 상한(시간 순 앞에서부터). */
export const INTRADAY_EPISODES_MAX = 4;

/** 모델이 지표를 부르는 이름. 키는 `macro_snapshots.instrument`와 같다. */
const INSTRUMENT_LABEL: Record<MacroInstrument, string> = {
    '^GSPC': 'S&P 500',
    '^DJI': 'Dow Jones',
    '^IXIC': 'Nasdaq Composite',
    '^RUT': 'Russell 2000',
    '^NDX': 'Nasdaq 100',
    'ES=F': 'S&P 500 futures',
    'NQ=F': 'Nasdaq 100 futures',
    '^VIX': 'VIX',
    GCUSD: 'Gold',
    BTCUSD: 'Bitcoin',
    '^TNX': 'US 10-year yield',
    '2YY=F': 'US 2-year yield',
    'DX-Y.NYB': 'US dollar index',
    'KRW=X': 'USD/KRW',
    '^KS11': 'KOSPI',
    '^KQ11': 'KOSDAQ',
    'CL=F': 'WTI crude oil',
    'NG=F': 'Natural gas',
};

function labelOf(instrument: string): string {
    return Object.hasOwn(INSTRUMENT_LABEL, instrument)
        ? INSTRUMENT_LABEL[instrument as MacroInstrument]
        : instrument;
}

function localClock(at: Date, timeZone: string): string {
    return cachedDateTimeFormat('en-GB', {
        timeZone,
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
    }).format(at);
}

function slotView(slot: CoMoveSlot, timeZone: string) {
    const breached = slot.moves.filter(m => m.breach);
    const others = Object.fromEntries(
        slot.moves.filter(m => !m.breach).map(m => [m.instrument, m.change])
    );
    return {
        at: slot.slotAt.toISOString(),
        local: localClock(slot.slotAt, timeZone),
        breachedCount: slot.breachCount,
        groupCount: slot.groupCount,
        moves: breached.map(m => ({
            instrument: m.instrument,
            change: m.change,
        })),
        others,
    };
}

function episodeView(episode: CoMoveEpisode, timeZone: string) {
    return {
        from: episode.from.toISOString(),
        to: episode.to.toISOString(),
        fromLocal: localClock(episode.from, timeZone),
        toLocal: localClock(episode.to, timeZone),
        slots: episode.slots,
        instruments: episode.instruments,
    };
}

/**
 * `findCoMovements` 결과를 도구 결과로 옮긴다. 상한을 넘는 슬롯은 함께 움직인 지표가 많은 순(같으면 이른 순)으로
 * 남기고 시간 순으로 다시 늘어놓으며, 잘린 수를 `slotsOmitted`로 알린다. 에피소드는 시간 순 앞에서부터다.
 * `local`은 `timeZone`의 현지 시각(24시간제 HH:mm)이다.
 */
export function buildIntradayView(result: CoMovementResult, timeZone: string) {
    const ranked = result.slots.toSorted(
        (a, b) =>
            b.breachCount - a.breachCount ||
            a.slotAt.getTime() - b.slotAt.getTime()
    );
    const kept = ranked
        .slice(0, INTRADAY_SLOTS_MAX)
        .toSorted((a, b) => a.slotAt.getTime() - b.slotAt.getTime());
    // 이름·단위·임계값은 슬롯마다 되풀이하지 않고 한 번만 싣는다(결과가 도구 상한을 넘지 않게).
    const instruments = Object.fromEntries(
        Object.entries(CO_MOVE_RULES).map(([instrument, rule]) => [
            instrument,
            {
                name: labelOf(instrument),
                threshold: rule.threshold,
                unit: macroChangeUnit(instrument),
            },
        ])
    );
    return {
        coverage: {
            slotsRead: result.slotsRead,
            firstSlot: result.firstSlot?.toISOString() ?? null,
            lastSlot: result.lastSlot?.toISOString() ?? null,
        },
        rule: {
            slotMinutes: MACRO_SLOT_MINUTES,
            minInstruments: CO_MOVE_MIN_INSTRUMENTS,
            minGroups: CO_MOVE_MIN_GROUPS,
            instruments,
        },
        episodes: result.episodes
            .slice(0, INTRADAY_EPISODES_MAX)
            .map(e => episodeView(e, timeZone)),
        episodesOmitted: Math.max(
            0,
            result.episodes.length - INTRADAY_EPISODES_MAX
        ),
        slots: kept.map(s => slotView(s, timeZone)),
        slotsOmitted: result.slots.length - kept.length,
    };
}
