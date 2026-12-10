import 'server-only';
import { getEconomicCalendarRange } from '@/entities/economy/api/economicCalendarRangeCache';
import { etDateOf } from '@/entities/economy/lib/calendarWindow';
import { CALENDAR_COUNTRY } from '@/entities/economy/lib/economyCalendarConstants';
import { liveExpectationsSource } from '@/entities/market-expectations/api/liveExpectationsSource';
import { readExpectationsInput } from '@/entities/market-expectations/lib/assembleExpectationsDisplay';
import type { ExpectationsSource } from '@/entities/market-expectations/lib/expectationsSource';
import {
    buildOutlook,
    buildToolExpectationsView,
    cryptoWeekAgoSubjects,
    type CalendarEstimateRow,
    type ExpectationsOutlook,
    type ToolExpectationsView,
    type ToolViewQuery,
} from '@/entities/market-expectations/lib/expectationsToolView';
import type { ExpectationFamily } from '@/entities/market-expectations/model';
import { addUtcIsoDays } from '@/shared/lib/isoDate';

/** 도구는 코인 파생까지 포함한 모든 가족을 읽는다(화면은 `crypto_derivs`를 그리지 않는다). */
const TOOL_FAMILIES: readonly ExpectationFamily[] = [
    'policy_rate',
    'macro_print',
    'price_range',
    'event_odds',
    'bond_implied',
    'positioning',
    'crypto_derivs',
];

/** 지표 예상치를 맞춰 볼 앞날 범위(일). 예측시장의 지표 행은 몇 주 안에 정해지는 것이 대부분이다. */
const CALENDAR_AHEAD_DAYS = 45;

export interface ToolExpectationsDeps {
    readonly source: ExpectationsSource;
    readonly readCalendar: (
        now: Date
    ) => Promise<readonly CalendarEstimateRow[]>;
    readonly now: () => Date;
}

/** 경제 캘린더의 예정 발표(예상치 포함). 읽지 못하면 빈 배열이라 컨센서스만 빠지고 나머지는 그대로 나간다. */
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

const LIVE_DEPS: ToolExpectationsDeps = {
    source: liveExpectationsSource,
    readCalendar: readCalendarEstimates,
    now: () => new Date(),
};

/**
 * `get_market_expectations`의 값. 화면과 같은 읽기(`readExpectationsInput`)와 행 조립을 쓰고 코인 파생만 더 읽는다.
 * 캘린더 읽기가 실패해도 예상치 비교(`consensus`)만 비운다.
 */
export async function loadToolExpectations(
    query: ToolViewQuery,
    deps: ToolExpectationsDeps = LIVE_DEPS
): Promise<ToolExpectationsView> {
    const now = deps.now();
    const [input, calendar] = await Promise.all([
        readExpectationsInput(deps.source, now, {
            families: TOOL_FAMILIES,
            extraWeekAgoSubjects: cryptoWeekAgoSubjects,
        }),
        query.topic === 'macro'
            ? deps
                  .readCalendar(now)
                  .catch((): readonly CalendarEstimateRow[] => [])
            : Promise.resolve<readonly CalendarEstimateRow[]>([]),
    ]);
    return buildToolExpectationsView(input, query, calendar);
}

/** 시장 요약·경제 도구가 결과에 싣는 한 덩어리. 읽을 것이 없으면 `null`. */
export async function loadExpectationsOutlook(
    deps: ToolExpectationsDeps = LIVE_DEPS
): Promise<ExpectationsOutlook | null> {
    const input = await readExpectationsInput(deps.source, deps.now(), {
        families: ['policy_rate', 'macro_print'],
    });
    return buildOutlook(input);
}
