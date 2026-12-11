import {
    type AnalysisMarketContext,
    type AnalysisMarketContextEvent,
    type AnalysisMarketContextOutcome,
    type AssetClass,
} from '@y0ngha/siglens-core';
import { fedInputsFromLatest } from '@/entities/market-expectations/lib/buildExpectationsDisplay';
import type {
    LatestByFamily,
    ZqRawInput,
} from '@/entities/market-expectations/lib/displayModel';
import { readFedOutcomeStep } from '@/entities/market-expectations/lib/fedOutcomeStep';
import { computeFedPath } from '@/entities/market-expectations/lib/fedPath';
import type {
    ExpectationOutcome,
    MarketExpectation,
} from '@/entities/market-expectations/model';
import { fomcDecisionInstant } from '@/shared/config/fomcSchedule';
import {
    CRYPTO_DERIVS_ENABLED,
    EXPECTATIONS_DISPLAY_SOURCES,
} from '@/shared/config/marketExpectations';
import { MS_PER_DAY } from '@/shared/config/time';

const FOMC_LABEL = 'FOMC 금리 결정';
const BP_PER_STEP = 25;
/** 이 확률(0~1) 미만 결과는 프롬프트에 올리지 않는다. 모두 미만이면 가장 높은 하나만 둔다. */
const MIN_OUTCOME_PROB = 0.05;
/** 뉴스 분석이 같은 사건으로 볼 수 있는 일정의 앞쪽 거리. 이미 발표된 일정은 최신값에 남지 않는다. */
const NEWS_EVENT_HORIZON_MS = 3 * MS_PER_DAY;

/** 발표 지표의 접두사(`subject`)별 이름. 여기 없는 대상은 분석에 쓰지 않는다. */
const MACRO_LABELS: Readonly<Record<string, string>> = {
    cpi: 'CPI 발표(전월 대비)',
    'cpi-yoy': 'CPI 발표(전년 대비)',
    'core-cpi-yoy': '근원 CPI 발표(전년 대비)',
    payrolls: '비농업 고용 발표',
    gdp: 'GDP 발표(전분기 대비)',
};

const CRYPTO_ASSET = /^(BTC|ETH)(?:USDT?)?$/;

/** 코인 심볼(`BTCUSD`)에서 파생 지표가 있는 기초 자산(`BTC`)을 읽는다. 없으면 `null`. */
export function cryptoDerivsAssetOf(symbol: string): 'BTC' | 'ETH' | null {
    const base = CRYPTO_ASSET.exec(symbol.toUpperCase())?.[1];
    if (base === 'BTC' || base === 'ETH') return base;
    return null;
}

const subjectPrefix = (subject: string): string =>
    subject.split(':')[0] ?? subject;

/** 분석에 쓸 수 있는 항목: 표시 허용 출처이고 호가가 얇지 않다(얇은 항목은 프롬프트에 넣지 않는다). */
const isUsable = (item: MarketExpectation): boolean =>
    EXPECTATIONS_DISPLAY_SOURCES.includes(item.source) && item.quality === 'ok';

function keepLikely<T extends { readonly prob: number }>(
    outcomes: readonly T[]
): T[] {
    const kept = outcomes.filter(outcome => outcome.prob >= MIN_OUTCOME_PROB);
    if (kept.length > 0) return kept;
    const top = outcomes.toSorted((a, b) => b.prob - a.prob)[0];
    return top === undefined ? [] : [top];
}

function fedStepName(steps: number, over: boolean): string {
    if (steps === 0) return '동결';
    const bp = Math.abs(steps) * BP_PER_STEP;
    const direction = steps > 0 ? '인상' : '인하';
    return over ? `${bp}bp 이상 ${direction}` : `${bp}bp ${direction}`;
}

function boundsName(outcome: ExpectationOutcome): string {
    const { bounds } = outcome;
    if (bounds === undefined) return outcome.label ?? outcome.key;
    const unit = bounds.unit ?? '';
    if (bounds.lower === null && bounds.upper !== null)
        return `${bounds.upper}${unit} 이하`;
    if (bounds.upper === null && bounds.lower !== null)
        return `${bounds.lower}${unit} 초과`;
    return `${bounds.lower}~${bounds.upper}${unit}`;
}

/** 발표 결과 구간을 낮은 값에서 높은 값 순으로 둔다(경계가 없으면 출처 순서). */
const byLowerBound = (a: ExpectationOutcome, b: ExpectationOutcome): number =>
    (a.bounds?.lower ?? Number.NEGATIVE_INFINITY) -
    (b.bounds?.lower ?? Number.NEGATIVE_INFINITY);

function fomcOnDate(date: string): string {
    return fomcDecisionInstant(date).toISOString();
}

function fomcFromFutures(
    latest: LatestByFamily,
    zqRaw: ZqRawInput | null,
    now: Date
): AnalysisMarketContextEvent | null {
    if (zqRaw === null) return null;
    const path = computeFedPath({
        contracts: zqRaw.contracts,
        ...fedInputsFromLatest(latest),
        now,
    });
    const meeting = path?.meetings[0];
    if (meeting === undefined) return null;
    const outcomes = keepLikely(
        meeting.outcomes.toSorted((a, b) => a.steps - b.steps)
    ).map((outcome): AnalysisMarketContextOutcome => ({
        name: fedStepName(outcome.steps, false),
        prob: outcome.prob,
    }));
    return {
        label: FOMC_LABEL,
        at: fomcOnDate(meeting.meeting),
        outcomes,
        sourceKind: 'futures',
    };
}

/** 선물 경로를 못 읽을 때의 보조: 가장 가까운 연준 결정 예측시장(대표 하나). */
function fomcFromPrediction(
    latest: LatestByFamily,
    now: Date
): AnalysisMarketContextEvent | null {
    const next = (latest.policy_rate?.items ?? [])
        .filter(
            item =>
                isUsable(item) &&
                item.sourceKind === 'prediction_market' &&
                item.primary &&
                item.outcomes !== null &&
                subjectPrefix(item.subject) === 'fomc' &&
                // Stryker disable next-line ConditionalExpression: 결과가 같음 — `Date.parse(null)`은 `NaN`이라 바로 아래 비교가 이미 거짓이다. 이 비교는 `resolvesAt`을 문자열로 좁히기 위한 것이다
                item.resolvesAt !== null &&
                Date.parse(item.resolvesAt) > now.getTime()
        )
        .toSorted((a, b) =>
            (a.resolvesAt ?? '').localeCompare(b.resolvesAt ?? '')
        )[0];
    if (next?.outcomes == null) return null;
    const decisionDate = next.subject.split(':')[1] ?? '';
    if (Number.isNaN(Date.parse(decisionDate))) return null;
    const named = next.outcomes.flatMap(outcome => {
        const step = readFedOutcomeStep(outcome);
        return step === null
            ? []
            : [
                  {
                      steps: step.steps,
                      name: fedStepName(step.steps, step.over),
                      prob: outcome.prob,
                  },
              ];
    });
    if (named.length === 0) return null;
    return {
        label: FOMC_LABEL,
        at: fomcOnDate(decisionDate),
        outcomes: keepLikely(named.toSorted((a, b) => a.steps - b.steps)).map(
            ({ name, prob }) => ({ name, prob })
        ),
        sourceKind: 'prediction_market',
    };
}

/** 접두사마다 가장 가까운 미발표 지표 하나. */
function macroEvents(
    latest: LatestByFamily,
    now: Date
): AnalysisMarketContextEvent[] {
    const upcoming = (latest.macro_print?.items ?? []).filter(
        item =>
            isUsable(item) &&
            item.sourceKind === 'prediction_market' &&
            item.primary &&
            item.outcomes !== null &&
            item.outcomes.length > 0 &&
            // Stryker disable next-line ConditionalExpression: 결과가 같음 — `Date.parse(null)`은 `NaN`이라 바로 아래 비교가 이미 거짓이다. 이 비교는 `resolvesAt`을 문자열로 좁히기 위한 것이다
            item.resolvesAt !== null &&
            Date.parse(item.resolvesAt) > now.getTime() &&
            subjectPrefix(item.subject) in MACRO_LABELS
    );
    return Object.keys(MACRO_LABELS).flatMap(
        (prefix): AnalysisMarketContextEvent[] => {
            const item = upcoming
                .filter(entry => subjectPrefix(entry.subject) === prefix)
                .toSorted((a, b) =>
                    (a.resolvesAt ?? '').localeCompare(b.resolvesAt ?? '')
                )[0];
            if (item?.outcomes == null || item.resolvesAt === null) return [];
            return [
                {
                    label: MACRO_LABELS[prefix] ?? prefix,
                    at: item.resolvesAt,
                    outcomes: keepLikely(
                        item.outcomes.toSorted(byLowerBound).map(outcome => ({
                            name: boundsName(outcome),
                            prob: outcome.prob,
                        }))
                    ),
                    sourceKind: 'prediction_market',
                },
            ];
        }
    );
}

function cryptoReadings(
    latest: LatestByFamily,
    asset: 'BTC' | 'ETH'
): AnalysisMarketContext['crypto'] {
    if (!CRYPTO_DERIVS_ENABLED) return undefined;
    const scalar = (prefix: string): number | null =>
        (latest.crypto_derivs?.items ?? []).find(
            item => item.subject === `${prefix}:${asset}`
        )?.scalar?.value ?? null;
    const dvol = scalar('dvol');
    const fundingRatePct = scalar('funding');
    return dvol === null && fundingRatePct === null
        ? undefined
        : { dvol, fundingRatePct };
}

export interface DeriveAnalysisMarketContextInput {
    readonly now: Date;
    readonly assetClass: AssetClass;
    /** 코인 심볼. 파생 지표(DVOL·펀딩비)를 읽을 기초 자산을 정한다. */
    readonly symbol?: string;
    readonly latest: LatestByFamily;
    readonly zqRaw: ZqRawInput | null;
}

/**
 * 저장된 시장 기대 최신값에서 분석 프롬프트용 맥락을 만든다. 순수 함수다 — 값을 5%p·거친 단위로 묶는 일은 core가
 * 블록을 찍을 때 하므로 여기서는 원래 확률을 그대로 넘긴다. 다음 FOMC는 금리 선물 경로(`futures`)를 정본으로 하고,
 * 못 읽을 때만 예측시장을 쓴다. 지표 발표는 예측시장(`prediction_market`)이다. 활성 이슈는 넣지 않는다(검수 표시가 있는
 * 이슈 목록이 아직 없다).
 *
 * @returns 말할 것이 하나도 없으면 `undefined` — 호출부는 옵션을 생략해 프롬프트·캐시 키를 그대로 둔다.
 */
export function deriveAnalysisMarketContext(
    input: DeriveAnalysisMarketContextInput
): AnalysisMarketContext | undefined {
    const { now, assetClass, latest } = input;
    const fomc =
        fomcFromFutures(latest, input.zqRaw, now) ??
        fomcFromPrediction(latest, now);
    const events = [
        ...(fomc === null ? [] : [fomc]),
        ...macroEvents(latest, now),
    ];
    const asset =
        assetClass === 'crypto' && input.symbol !== undefined
            ? cryptoDerivsAssetOf(input.symbol)
            : null;
    const crypto = asset === null ? undefined : cryptoReadings(latest, asset);
    if (events.length === 0 && crypto === undefined) {
        return undefined;
    }
    return {
        ...(events.length > 0 ? { events } : {}),
        ...(crypto !== undefined ? { crypto } : {}),
    };
}

/**
 * 뉴스 분석에 넘길 맥락. 뉴스 분석은 자기 창이 없어 "기사가 다루는 사건"을 호출부가 정해야 한다. 기사가 막 나온 일정을 다루므로
 * 앞으로 {@link NEWS_EVENT_HORIZON_MS} 안에 있는 일정만 남긴다 — 프롬프트가 "같은 사건을 다룬 기사에만 쓰라"고 하므로 안 맞는
 * 일정은 쓰이지 않는다. 확률이 있는 일정이 없으면 `undefined`.
 */
export function narrowToNewsContext(
    context: AnalysisMarketContext | undefined,
    now: Date
): AnalysisMarketContext | undefined {
    const events = (context?.events ?? []).filter(event => {
        const at = Date.parse(event.at);
        return (
            (event.outcomes?.length ?? 0) > 0 &&
            at >= now.getTime() &&
            at - now.getTime() <= NEWS_EVENT_HORIZON_MS
        );
    });
    return events.length === 0 ? undefined : { events };
}
