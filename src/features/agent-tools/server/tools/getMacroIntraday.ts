import 'server-only';
import { roundNumbersDeep } from '@/entities/bars/lib/roundIndicators';
import { loadCoMovementsBetween } from '@/entities/macro-snapshot/api/loadMacroDay';
import { buildIntradayView } from '@/features/agent-tools/lib/macroIntradayView';
import {
    MACRO_SNAPSHOT_RETENTION_DAYS,
    MACRO_SNAPSHOT_RETENTION_MS,
} from '@/shared/config/macroPulse';
import { addUtcIsoDays } from '@/shared/lib/isoDate';
import { logToolDegrade } from '@/shared/lib/logToolDegrade';
import { zonedDate, zonedWallClockToUtc } from '@/shared/lib/marketSessionDate';

/** `timeZone` 인자의 열거값과 기본값. 사용자가 한국어로 묻는 것이 기본이라 서울이 먼저다. */
export const INTRADAY_TIME_ZONES = ['Asia/Seoul', 'America/New_York'] as const;
type IntradayTimeZone = (typeof INTRADAY_TIME_ZONES)[number];

const DATE_ARG = /^\d{4}-\d{2}-\d{2}$/;

function isTimeZone(value: unknown): value is IntradayTimeZone {
    return (
        typeof value === 'string' &&
        (INTRADAY_TIME_ZONES as readonly string[]).includes(value)
    );
}

function isDateArg(value: unknown): value is string {
    return (
        typeof value === 'string' &&
        DATE_ARG.test(value) &&
        addUtcIsoDays(value, 0) === value
    );
}

/**
 * `get_macro_quotes`의 하루 모드: `date`(`timeZone` 현지 달력 하루, 00:00~24:00)의 15분 슬롯에서 여러 지표가 임계값을
 * 넘어 같이 움직인 슬롯과 에피소드를 코드가 계산해 돌려준다("몇 시부터 무엇이 같이 움직였나"). 스냅샷은 30일만 보관해
 * 그보다 오래된 날짜는 거절한다. 읽기가 실패하면 빈 결과가 아니라 `available: false`다(SERVER.md#SA-18).
 */
export async function getMacroIntraday(args: {
    date: unknown;
    timeZone: unknown;
}): Promise<Record<string, unknown>> {
    if (
        (args.timeZone !== undefined && !isTimeZone(args.timeZone)) ||
        !isDateArg(args.date)
    )
        return { error: 'invalid_args' };
    const zone: IntradayTimeZone = isTimeZone(args.timeZone)
        ? args.timeZone
        : 'Asia/Seoul';
    const date = args.date;
    const now = new Date();
    const from = zonedWallClockToUtc(date, 0, zone);
    const to = zonedWallClockToUtc(addUtcIsoDays(date, 1), 0, zone);
    if (from.getTime() > now.getTime())
        return { error: 'date_in_future', today: zonedDate(now, zone) };
    if (to.getTime() < now.getTime() - MACRO_SNAPSHOT_RETENTION_MS)
        return {
            error: 'date_out_of_retention',
            retentionDays: MACRO_SNAPSHOT_RETENTION_DAYS,
        };
    try {
        const result = await loadCoMovementsBetween(from, to);
        if (result.slotsRead === 0)
            return {
                available: false,
                reason: 'no_snapshots_for_date',
                date,
                timeZone: zone,
            };
        return roundNumbersDeep({
            asOf: now.toISOString(),
            source: 'SIGLENS 15-minute macro snapshots (index, futures, yields, dollar, gold, oil, bitcoin)',
            mode: 'intraday',
            date,
            timeZone: zone,
            window: { from: from.toISOString(), to: to.toISOString() },
            ...buildIntradayView(result, zone),
        });
    } catch (error) {
        logToolDegrade('get_macro_quotes', 'intraday snapshots', error);
        return { available: false, reason: 'snapshots_unavailable' };
    }
}
