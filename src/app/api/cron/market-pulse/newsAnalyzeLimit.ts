import { isDeepSeekPeak } from '@/shared/lib/deepSeekPeak';
import type { PulseNewsCategory } from './types';

/** 이 크론이 적재하는 카테고리(순서대로). */
export const PULSE_NEWS_CATEGORIES: readonly PulseNewsCategory[] = [
    'general',
    'stock',
    'crypto',
    'forex',
];

/** `general`이 피크 밖에서 tick(15분)마다 보강하는 기사 수. */
export const GENERAL_OFF_PEAK_ANALYZE_LIMIT = 4;

/** `general`이 DeepSeek 피크에서 tick마다 보강하는 기사 수. */
export const GENERAL_PEAK_ANALYZE_LIMIT = 2;

/** `stock`·`crypto`·`forex`가 피크 밖의 매시 첫 tick에서 보강하는 기사 수. 피크에는 0이다. */
export const HOURLY_OFF_PEAK_ANALYZE_LIMIT = 8;

/** 매시 tick 판정: UTC 분이 이 값보다 작은 tick 하나(15분 간격이라 시간당 한 번). */
const HOURLY_TICK_MINUTE_LIMIT = 15;

/** 하루(UTC) 보강 상한. 이 수에 닿으면 적재는 계속하되 보강은 0건이다(`newsDailyBudget`). */
export const DAILY_ANALYZE_CAP = 800;

/**
 * 카테고리 하나에서 이번 tick에 보강(LLM 카드 분석)할 기사 수의 tick 한도. 0이면 적재만 하고 분석하지 않는다.
 *
 * - `general`: 매 tick. 피크 밖 4건, DeepSeek 피크(`isDeepSeekPeak`) 2건.
 * - `stock`·`crypto`·`forex`: 매시 첫 tick(UTC 분 < 15)에만, 피크 밖 8건. 피크와 나머지 tick은 0건이다.
 *
 * 최악의 하루 보강 수(상한 전, 카테고리 4개 모두 상한까지 채운다고 볼 때):
 * - 평일: 피크 tick 30개(01:00~04:00 13개 + 06:00~10:00 17개), 피크 밖 66개 → general 66×4 + 30×2 = 324.
 *   매시 tick 24개 중 피크 9개, 피크 밖 15개 → 15×8 = 120 × 3카테고리 = 360. 합계 684.
 * - 주말: 피크 없음 → general 96×4 = 384, 매시 24×8×3 = 576. 합계 960.
 * 주말은 800 상한을 넘으므로 상한이 실제로 걸린다. 그래서 최악의 하루는 **800건**이다.
 */
export function newsAnalyzeLimit(
    category: PulseNewsCategory,
    now: Date
): number {
    const peak = isDeepSeekPeak(now);
    if (category === 'general') {
        return peak
            ? GENERAL_PEAK_ANALYZE_LIMIT
            : GENERAL_OFF_PEAK_ANALYZE_LIMIT;
    }
    if (peak || now.getUTCMinutes() >= HOURLY_TICK_MINUTE_LIMIT) return 0;
    return HOURLY_OFF_PEAK_ANALYZE_LIMIT;
}

/** tick 한도를 하루 상한의 남은 몫으로 자른다. 상한에 닿았으면 0이다. */
export function capByDailyBudget(limit: number, used: number): number {
    return Math.max(0, Math.min(limit, DAILY_ANALYZE_CAP - used));
}
