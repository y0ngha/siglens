import 'server-only';
import { getEconomicCalendarRange } from '@/entities/economy/api/economicCalendarRangeCache';
import { etDateOf } from '@/entities/economy/lib/calendarWindow';
import { CALENDAR_COUNTRY } from '@/entities/economy/lib/economyCalendarConstants';
import type { CalendarEstimateRow } from '@/entities/market-expectations/lib/consensus';
import { addUtcIsoDays } from '@/shared/lib/isoDate';

/** 지표 예상치를 맞춰 볼 앞날 범위(일). 예측시장의 지표 행은 몇 주 안에 정해지는 것이 대부분이다. */
const CALENDAR_AHEAD_DAYS = 45;

/**
 * 경제 캘린더의 예정 발표(예상치 포함). 읽지 못하면 던진다 — 부르는 쪽이 그 읽기만 비운다(예상치 줄만 빠지고 나머지는
 * 그대로 나간다). 화면 값(`readExpectationsThroughCache` 안)과 시그렌즈 AI 도구가 같은 읽기를 쓴다.
 */
export async function readCalendarEstimates(
    now: Date
): Promise<readonly CalendarEstimateRow[]> {
    // 캘린더 날짜는 ET 기준이라 UTC 날짜를 쓰면 ET 저녁에 하루 앞선다(`get_economy`도 `etDateOf`).
    const from = etDateOf(now);
    const to = addUtcIsoDays(from, CALENDAR_AHEAD_DAYS);
    const rows = await getEconomicCalendarRange(CALENDAR_COUNTRY, from, to);
    return rows.map(row => ({
        dateEt: row.date,
        event: row.event,
        estimate: row.estimate,
        unit: row.unit,
    }));
}
