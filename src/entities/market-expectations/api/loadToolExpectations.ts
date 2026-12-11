import 'server-only';
import { liveExpectationsSource } from '@/entities/market-expectations/api/liveExpectationsSource';
import { readCalendarEstimates } from '@/entities/market-expectations/api/readCalendarEstimates';
import { readExpectationsInput } from '@/entities/market-expectations/lib/assembleExpectationsDisplay';
import type { CalendarEstimateRow } from '@/entities/market-expectations/lib/consensus';
import type { ExpectationsSource } from '@/entities/market-expectations/lib/expectationsSource';
import {
    buildOutlook,
    buildToolExpectationsView,
    cryptoWeekAgoSubjects,
    type ExpectationsOutlook,
    type ToolExpectationsView,
    type ToolViewQuery,
} from '@/entities/market-expectations/lib/expectationsToolView';
import type { ExpectationFamily } from '@/entities/market-expectations/model';
import { CRYPTO_DERIVS_ENABLED } from '@/shared/config/marketExpectations';

/** 도구는 표시 가능한 모든 가족을 읽는다. 코인 파생(`crypto_derivs`)은 `CRYPTO_DERIVS_ENABLED`가 켜졌을 때만 읽는다. */
const TOOL_FAMILIES: readonly ExpectationFamily[] = [
    'policy_rate',
    'macro_print',
    'price_range',
    'event_odds',
    'bond_implied',
    'positioning',
    ...(CRYPTO_DERIVS_ENABLED ? (['crypto_derivs'] as const) : []),
];

export interface ToolExpectationsDeps {
    readonly source: ExpectationsSource;
    readonly readCalendar: (
        now: Date
    ) => Promise<readonly CalendarEstimateRow[]>;
    readonly now: () => Date;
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
