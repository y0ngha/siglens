import { MACRO_SLOT_MINUTES } from '@/shared/config/macroPulse';
import { isDeepSeekPeak } from '@/shared/lib/deepSeekPeak';
import type { PulseNewsCategory } from './types';

/** 이 크론이 늘 적재하는 FMP 카테고리(순서대로). */
export const PULSE_NEWS_CATEGORIES: readonly PulseNewsCategory[] = [
    'general',
    'stock',
    'crypto',
    'forex',
];

/** 한국 단계(`MARKET_ISSUES_KR_ENABLED`)가 켜졌을 때 이 크론이 맡는 네이버 시장 뉴스. 마지막에 돈다(FMP 카테고리가 먼저). */
export const PULSE_KR_NEWS_CATEGORY: PulseNewsCategory = 'kr';

/** 이 tick에 적재할 카테고리: FMP 네 개와, 한국 단계가 켜졌으면 한국. */
export function pulseNewsCategories(
    krEnabled: boolean
): readonly PulseNewsCategory[] {
    return krEnabled
        ? [...PULSE_NEWS_CATEGORIES, PULSE_KR_NEWS_CATEGORY]
        : PULSE_NEWS_CATEGORIES;
}

/** `general`이 피크 밖에서 tick(15분)마다 보강하는 기사 수. */
const GENERAL_OFF_PEAK_ANALYZE_LIMIT = 4;

/** `general`이 DeepSeek 피크에서 tick마다 보강하는 기사 수. */
const GENERAL_PEAK_ANALYZE_LIMIT = 2;

/** `kr`이 피크 밖에서 tick(15분)마다 보강하는 기사 수. 한국 장중(UTC 00~06시)이 피크와 겹쳐 매시 방식이면 장중 기사가 보강되지 않는다. */
const KR_OFF_PEAK_ANALYZE_LIMIT = 3;

/** `kr`이 DeepSeek 피크에서 tick마다 보강하는 기사 수. */
const KR_PEAK_ANALYZE_LIMIT = 2;

/** `stock`·`crypto`·`forex`가 피크 밖의 매시 첫 tick에서 보강하는 기사 수. 피크에는 0이다. */
const HOURLY_OFF_PEAK_ANALYZE_LIMIT = 8;

/** 하루(UTC) 보강 상한. 이 수에 닿으면 적재는 계속하되 보강은 0건이다(`newsDailyBudget`). */
const DAILY_ANALYZE_CAP = 800;

/**
 * 카테고리 하나에서 이번 tick에 보강(LLM 카드 분석)할 기사 수의 tick 한도. 0이면 적재만 하고 분석하지 않는다.
 *
 * - `general`: 매 tick. 피크 밖 4건, DeepSeek 피크(`isDeepSeekPeak`) 2건.
 * - `kr`(한국 단계가 켜졌을 때): `general`처럼 매 tick. 피크 밖 3건, 피크 2건. 한국 장중이 피크와 겹쳐 매시 방식이면 장중 기사가
 *   분류되지 않는다. 하루 최악은 96 × 3 = 288건이 더해지지만 하루 상한(800)이 먼저 걸리고, 주말은 새 기사가 없어 실제 보강은 적다.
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
    // 매시 tick: UTC 분이 슬롯 크기(15분)보다 작은 tick 하나(시간당 한 번).
    const peak = isDeepSeekPeak(now);
    if (category === 'kr') {
        return peak ? KR_PEAK_ANALYZE_LIMIT : KR_OFF_PEAK_ANALYZE_LIMIT;
    }
    if (category === 'general') {
        return peak
            ? GENERAL_PEAK_ANALYZE_LIMIT
            : GENERAL_OFF_PEAK_ANALYZE_LIMIT;
    }
    if (peak || now.getUTCMinutes() >= MACRO_SLOT_MINUTES) return 0;
    return HOURLY_OFF_PEAK_ANALYZE_LIMIT;
}

/**
 * 한국 뉴스 보강이 하루(UTC)에 쓸 수 있는 최대. 전체 상한(800)을 나눠 쓰지만 이 몫을 넘으면 미국이 비는 쪽으로 쓰이지 않게
 * 따로 묶는다.
 */
export const KR_DAILY_ANALYZE_CAP = 200;

/**
 * 한국이 건드리지 않고 미국에 남겨 두는 몫. 전체 사용량 + 이 몫이 하루 상한(800)에 닿으면 한국은 멈춘다 —
 * 한국이 더해져 미국 보강이 굶는 일이 없게 한다.
 */
export const US_RESERVE_ANALYZE = 400;

/**
 * 한국 tick 한도를 (1) 한국 자기 하루 몫(`KR_DAILY_ANALYZE_CAP`)과 (2) 미국 예약분을 뺀 전체 남은 몫으로 자른다.
 * `used`는 전체(미국+한국), `krUsed`는 그중 한국이 쓴 수다.
 */
export function capKrByBudget(
    limit: number,
    used: number,
    krUsed: number
): number {
    return Math.max(
        0,
        Math.min(
            limit,
            KR_DAILY_ANALYZE_CAP - krUsed,
            DAILY_ANALYZE_CAP - US_RESERVE_ANALYZE - used
        )
    );
}

/** tick 한도를 하루 상한의 남은 몫으로 자른다. 상한에 닿았으면 0이다. */
export function capByDailyBudget(limit: number, used: number): number {
    return Math.max(0, Math.min(limit, DAILY_ANALYZE_CAP - used));
}
