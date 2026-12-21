/**
 * "한눈에 보기" 카드의 표시 모델 — 분석 결과가 이미 담고 있는 값에서 추세와 세 가격대만 뽑는다.
 *
 * 이 파일에는 판정·임계값·재계산이 없다(분석 도메인은 `@y0ngha/siglens-core` 몫이다).
 * - 저항·지지: core `clusterKeyLevels`가 이미 정렬해 둔 배열의 첫 값. 저항은 오름차순, 지지는
 *   내림차순이다(`KeyLevelsSection`이 같은 배열을 그린다). 다만 core는 레벨이 현재가의 어느 쪽에
 *   있는지까지 보장하지 않으므로(가격이 레벨을 넘은 뒤에는 인덱스 0이 "가장 가까운" 레벨이 아닐 수
 *   있다) 화면 라벨은 "가까운"을 붙이지 않는다. 쪽을 고르는 일은 분석 정규화라 core 몫이다 —
 *   여기서 걸러 내거나 다시 정렬하지 않는다.
 * - 무효화 기준: 보정값 우선인 `resolveEffectiveActionLevels`의 손절. `actionRecommendation.stopLoss`를
 *   직접 읽으면 core가 거부한 손절을 집어 오므로 이 함수만 거친다. 이 값은 분석의 방향과 무관한
 *   **매수 계획의 손절**이다(core 프롬프트는 매수 계획만 세우고, 관망·회피 판정에도 진입 구간 아래 손절을 둔다).
 *   그래서 추세가 약세면 행을 싣지 않는다(`null`) — 약세 판단 아래 멀리 있는 매수 손절을 "이 분석이 깨지는 가격"으로
 *   읽히게 두면 헤드라인과 모순된다(`showsLongPlanLevels`, 차트 가격선도 같은 판정). 방향을 가진 분석 무효화 값은 core에 없다.
 * - 진입가·목표가·계획 상태·변동성 등급은 카드에 싣지 않는다.
 */
import type {
    AnalysisResponse,
    ClusteredKeyLevels,
    Trend,
} from '@y0ngha/siglens-core';
import { resolveEffectiveActionLevels } from '@/entities/analysis/lib/effectiveActionLevels';
import type { LockedSections } from './lockedSections';
import { showsLongPlanLevels } from './longPlanVisibility';
import { TREND_LABEL_KEY } from './trendUtils';

export type ConclusionValue =
    | { kind: 'price'; price: number }
    | { kind: 'locked' }
    | { kind: 'none' };

export interface ConclusionModel {
    /** 알 수 없는 값이면 `null` — 화면은 "추세 정보 없음"을 그린다. */
    trend: Trend | null;
    resistance: ConclusionValue;
    support: ConclusionValue;
    /** 추세가 약세면 `null` — 카드는 이 행을 그리지 않는다(위 머리 주석). */
    invalidation: ConclusionValue | null;
    /** `planCheck.belowStopLoss === true`이고 무효화 기준 가격이 보일 때만 참. */
    isPlanVoid: boolean;
}

interface BuildConclusionModelInput {
    analysis: AnalysisResponse;
    keyLevels: ClusteredKeyLevels;
    locked: LockedSections;
}

const LOCKED: ConclusionValue = { kind: 'locked' };
const NONE: ConclusionValue = { kind: 'none' };

function isTrend(value: unknown): value is Trend {
    return typeof value === 'string' && Object.hasOwn(TREND_LABEL_KEY, value);
}

function priceOrNone(price: number | undefined): ConclusionValue {
    return price === undefined ? NONE : { kind: 'price', price };
}

/** 매수 계획의 손절(보정값 우선). 잠긴 등급이면 잠금 표시. */
function stopLossValue(
    analysis: AnalysisResponse,
    locked: LockedSections
): ConclusionValue {
    if (locked.hasLockedActionDetail) return LOCKED;
    return priceOrNone(
        resolveEffectiveActionLevels(analysis.actionRecommendation).stopLoss
    );
}

export function buildConclusionModel({
    analysis,
    keyLevels,
    locked,
}: BuildConclusionModelInput): ConclusionModel {
    const resistance = locked.hasLockedPartialDetail
        ? LOCKED
        : priceOrNone(keyLevels.resistance?.[0]?.price);
    const support = locked.hasLockedPartialDetail
        ? LOCKED
        : priceOrNone(keyLevels.support?.[0]?.price);
    const trend = isTrend(analysis.trend) ? analysis.trend : null;
    const invalidation = showsLongPlanLevels(trend)
        ? stopLossValue(analysis, locked)
        : null;

    return {
        trend,
        resistance,
        support,
        invalidation,
        isPlanVoid:
            invalidation?.kind === 'price' &&
            analysis.actionRecommendation?.planCheck?.belowStopLoss === true,
    };
}

/**
 * 저항·지지·무효화 행 중 하나라도 가격 값인가 — 카드가 "분석 결과를 봤다"(`analysis_seen`)로 셀 수 있는 조건.
 * 약세라 그리지 않는 무효화 행(`null`)은 가격이 아니다.
 */
export function hasPriceRow(model: ConclusionModel): boolean {
    return [model.resistance, model.support, model.invalidation].some(
        value => value?.kind === 'price'
    );
}

/** 저항·지지·무효화 행 중 하나라도 "회원 전용"으로 잠겼는가 — 카드가 잠금 안내와 가입 버튼을 붙이는 조건. */
export function hasLockedRow(model: ConclusionModel): boolean {
    return [model.resistance, model.support, model.invalidation].some(
        value => value?.kind === 'locked'
    );
}
