import { bucket5pp, classifyReflection } from '@y0ngha/siglens-core';
import { alignBoundsDigits } from '@/entities/market-expectations/lib/alignBoundsDigits';
import {
    consensusFor,
    matchedEstimate,
    type CalendarEstimateRow,
} from '@/entities/market-expectations/lib/consensus';
import {
    type BondSeries,
    type CentralBank,
    type DisplaySection,
    type ExpectationRowModel,
    type ExpectationsDisplay,
    type ExpectationsDisplayInput,
    type HeadlineCardModel,
    type HeadlineCardValue,
    type LatestByFamily,
    type MeaningSpec,
    type OutcomeBarModel,
    type OutcomeLabelSpec,
    type PriceSeries,
    type ScalarKind,
    type ScalarPosition,
    type SectionId,
    type RowEstimate,
    type TipKind,
    type TitleDirection,
    type TitleFact,
    type WeekAgoInput,
    MIN_BAR_PCT,
} from '@/entities/market-expectations/lib/displayModel';
import {
    fedOutcomeOrder,
    readFedOutcomeStep,
} from '@/entities/market-expectations/lib/fedOutcomeStep';
import {
    computeFedPath,
    DISPLAYED_MEETINGS,
    type FedPathMeetingView,
    type FedPathView,
} from '@/entities/market-expectations/lib/fedPath';
import { parseRangeLabel } from '@/entities/market-expectations/lib/parseRangeLabel';
import { isSensitiveQuestion } from '@/entities/market-expectations/lib/sensitiveQuestion';
import { buildTrackRecord } from '@/entities/market-expectations/lib/trackRecord';
import { tradingAdjustedAgeMs } from '@/entities/market-expectations/lib/tradingAdjustedAge';
import type {
    ExpectationOutcome,
    MarketExpectation,
} from '@/entities/market-expectations/model';
import { fomcDecisionInstant } from '@/shared/config/fomcSchedule';
import {
    CRYPTO_DERIVS_DISPLAY_SOURCES,
    CRYPTO_DERIVS_PUBLIC_DISPLAY,
    EXPECTATIONS_DISPLAY_SOURCES,
} from '@/shared/config/marketExpectations';
import { ISO_DATE_LENGTH, MS_PER_HOUR } from '@/shared/config/time';

/**
 * 금리 구역의 `asOf`가 이보다 오래되면 한국어 화면도 색인하지 않는다(선물 값이 하루 넘게 멈춘 것). `asOf`는 시세 시각이 아니라
 * **수집 시각**이다(`loadZq`·소스별 로더가 `now`를 박는다). 나이는 미국 정규장이 쉬는 날(주말·NYSE 휴장일)의 시간을 뺀 값으로
 * 잰다(`tradingAdjustedAgeMs`) — 마지막 개장일 수집값이 주말 동안 낡았다고 noindex가 되지 않게 한다.
 */
export const INDEXABLE_MAX_AGE_HOURS = 26;
/** 색인하려면 있어야 하는 구역 수. 얇은 페이지를 색인에 올리지 않는다. */
export const INDEXABLE_MIN_SECTIONS = 3;
/** 구역별 행 수 상한. */
const SECTION_ROW_LIMIT = 8;
/** 금리 구역은 연준 회의 줄(선물·예측시장)에 연간 인하 횟수와 다른 중앙은행 줄이 더해져 더 길다. */
const RATES_ROW_LIMIT = 12;
/** 사건 구역: 이슈에 붙는 사건 확률이 여러 건일 수 있다. */
const EVENTS_ROW_LIMIT = 12;
const POSITION_HIGH_PCTILE = 80;
const POSITION_LOW_PCTILE = 20;

const MACRO_SERIES: Readonly<
    Record<string, Extract<MeaningSpec, { kind: 'macro' }>['series']>
> = {
    cpi: 'cpi',
    'cpi-yoy': 'cpiYoy',
    'core-cpi-yoy': 'coreCpiYoy',
    payrolls: 'payrolls',
    unemployment: 'unemployment',
};

const PRICE_SERIES: Readonly<Record<string, PriceSeries>> = {
    'spx-week': 'spxWeek',
    'spx-month': 'spxMonth',
    'ndx-month': 'ndxMonth',
    'us10y-week': 'us10yWeek',
    'us10y-month': 'us10yMonth',
    'gold-day': 'goldDay',
    'gold-year': 'goldYear',
    'btc-year': 'btcYear',
    'btc-month-max': 'btcMonthMax',
};

const CENTRAL_BANKS: Readonly<Record<string, CentralBank>> = {
    bok: 'bok',
    boj: 'boj',
    ecb: 'ecb',
};

const EVENT_TOPICS: Readonly<Record<string, 'shutdown' | 'tariffs'>> = {
    'event-shutdown': 'shutdown',
    'event-tariffs': 'tariffs',
};

const BOND_SERIES: Readonly<Record<string, BondSeries>> = {
    T10YIE: 'T10YIE',
    T5YIFR: 'T5YIFR',
    T10Y2Y: 'T10Y2Y',
    T10Y3M: 'T10Y3M',
};

const isDisplayed = (item: MarketExpectation): boolean =>
    EXPECTATIONS_DISPLAY_SOURCES.includes(item.source);

const splitSubject = (subject: string): { prefix: string; rest: string } => {
    const at = subject.indexOf(':');
    return at === -1
        ? { prefix: subject, rest: '' }
        : { prefix: subject.slice(0, at), rest: subject.slice(at + 1) };
};

/** 대상 이름을 화면이 아는 종류로 바꾼다. 모르는 대상은 출처가 준 질문·이름을 그대로 쓴다. */
export function parseMeaning(item: MarketExpectation): MeaningSpec {
    const { prefix, rest } = splitSubject(item.subject);
    const fallback: MeaningSpec = {
        kind: 'raw',
        text: item.question ?? item.subject,
    };
    if (prefix === 'fomc') return { kind: 'fomc', date: rest };
    const macro = MACRO_SERIES[prefix];
    if (macro !== undefined)
        return { kind: 'macro', series: macro, period: rest };
    if (prefix === 'gdp') return { kind: 'gdp', date: rest };
    const bank = CENTRAL_BANKS[prefix];
    if (bank !== undefined) return { kind: 'centralBank', bank, date: rest };
    if (prefix === 'fed-cuts') return { kind: 'fedCutsYear', year: rest };
    const eventTopic = EVENT_TOPICS[prefix];
    if (eventTopic !== undefined)
        return { kind: 'event', topic: eventTopic, date: rest };
    const price = PRICE_SERIES[prefix];
    if (price !== undefined)
        return { kind: 'price', series: price, date: rest };
    if (prefix === 'fred') {
        const bond = BOND_SERIES[rest];
        return bond === undefined ? fallback : { kind: 'bond', series: bond };
    }
    if (prefix === 'cftc') return { kind: 'cftc', code: rest };
    if ((prefix === 'dvol' || prefix === 'funding') && rest !== '') {
        return { kind: 'crypto', metric: prefix, asset: rest };
    }
    return fallback;
}

function positionOf(pctile: number | undefined): ScalarPosition | null {
    if (pctile === undefined) return null;
    if (pctile >= POSITION_HIGH_PCTILE) return 'high';
    if (pctile <= POSITION_LOW_PCTILE) return 'low';
    return 'mid';
}

function scalarKindOf(item: MarketExpectation): ScalarKind {
    if (item.source === 'cftc') return 'netContracts';
    if (splitSubject(item.subject).prefix === 'funding') return 'fundingRate';
    const { rest } = splitSubject(item.subject);
    return rest === 'T10Y2Y' || rest === 'T10Y3M' ? 'percentPoint' : 'percent';
}

function tipOf(item: MarketExpectation): TipKind {
    if (item.sourceKind === 'prediction_market') return 'prediction';
    if (item.source === 'cftc') return 'cftc';
    const { prefix, rest } = splitSubject(item.subject);
    if (prefix === 'dvol') return 'dvol';
    if (prefix === 'funding') return 'funding';
    return rest === 'T10Y2Y' || rest === 'T10Y3M' ? 'curveSpread' : 'breakeven';
}

const toPct = (prob: number): number => bucket5pp(prob);

/** 확률을 5%p로 묶기 전 값(0~1)과 함께 다니는 막대. 한 줄로 묶을 때 합을 반올림 전 값으로 구한다. */
interface Candidate {
    readonly bar: OutcomeBarModel;
    readonly prob: number;
    readonly weekAgoProb: number | null;
}

type BoundsCandidate = Candidate & {
    readonly bar: OutcomeBarModel & {
        readonly label: Extract<OutcomeLabelSpec, { kind: 'bounds' }>;
    };
};

const isBoundsCandidate = (
    candidate: Candidate
): candidate is BoundsCandidate => candidate.bar.label.kind === 'bounds';

const isHidden = (candidate: Candidate): boolean =>
    candidate.bar.pct < MIN_BAR_PCT;

const PCT_PER_PROB = 100;

const sumProb = (values: readonly number[]): number =>
    values.reduce((total, value) => total + value, 0);

/**
 * 이웃한 작은 구간들을 한 줄로 합친다: 경계는 바깥 두 끝, 1주 전 값은 합이다. 합이 5% 미만일 때만 부른다 — 이때 합을
 * 5%p로 묶으면 0%라 "구간이 없다"로 읽히므로 `belowMin`으로 표시해 화면이 "5% 미만"으로 적게 한다.
 */
function mergeBoundsRun(run: readonly BoundsCandidate[]): BoundsCandidate {
    const first = run[0] as BoundsCandidate;
    const last = run.at(-1) as BoundsCandidate;
    const weekAgoProbs = run.map(item => item.weekAgoProb);
    const weekAgoProb = weekAgoProbs.every(value => value !== null)
        ? sumProb(weekAgoProbs)
        : null;
    const weekAgoPct = weekAgoProb === null ? null : toPct(weekAgoProb);
    return {
        prob: sumProb(run.map(item => item.prob)),
        weekAgoProb,
        bar: {
            id: run.map(item => item.bar.id).join('+'),
            label: {
                kind: 'bounds',
                lower: first.bar.label.lower,
                upper: last.bar.label.upper,
                unit: first.bar.label.unit,
            },
            pct: 0,
            belowMin: true,
            weekAgoPct,
            ...(weekAgoProb !== null && weekAgoProb * PCT_PER_PROB < MIN_BAR_PCT
                ? { weekAgoBelowMin: true }
                : {}),
        },
    };
}

/** 합이 5% 미만이면 한 줄로, 5% 이상이면 한 줄로 묶으면 큰 덩어리가 0%로 보이므로 칸마다 따로 둔다. */
function collapseRun(run: readonly BoundsCandidate[]): Candidate[] {
    if (run.length < 2) return [...run];
    const total = sumProb(run.map(item => item.prob)) * PCT_PER_PROB;
    return total < MIN_BAR_PCT ? [mergeBoundsRun(run)] : [...run];
}

/**
 * 구간 사다리에서 보이는 첫 구간과 마지막 구간 사이를 빈틈없이 잇는다. 5% 미만이라 가려진 구간이 한가운데 있으면 그
 * 줄만 사라져 "4.82~4.86% 다음이 4.92~4.98%"처럼 범위가 건너뛰어 보이므로, 이어진 작은 구간은 남긴다. 이어진 작은 구간의
 * 합(반올림 전)이 5% 미만이면 한 줄로 묶어 "5% 미만"으로 적고, 5% 이상이면 묶지 않고 칸마다 둔다. 양 끝의 작은 구간은
 * 꼬리라 뺀다.
 */
function fillBoundsGaps(candidates: readonly BoundsCandidate[]): Candidate[] {
    const first = candidates.findIndex(item => !isHidden(item));
    const last = candidates.findLastIndex(item => !isHidden(item));
    const inner = candidates.slice(first, last + 1);
    // 숨길 구간이 이어진 묶음(run)과 보이는 구간을 차례대로 쌓는다. 묶음은 다음 보이는 구간이나 끝에서 접는다.
    const groups = inner.reduce<readonly (readonly BoundsCandidate[])[]>(
        (acc, item) => {
            const tail = acc.at(-1);
            if (isHidden(item) && tail !== undefined && tail.every(isHidden)) {
                return [...acc.slice(0, -1), [...tail, item]];
            }
            return [...acc, [item]];
        },
        []
    );
    return groups.flatMap((group): Candidate[] =>
        group.every(isHidden) ? collapseRun(group) : [...group]
    );
}

/**
 * 막대로 그릴 결과만 남긴다: 5% 이상이고, 모두 5% 미만이면 가장 높은 하나. 구간 사다리는 보이는 구간 사이의 빈틈을
 * 메운다(`fillBoundsGaps`).
 */
function keepVisible(candidates: readonly Candidate[]): OutcomeBarModel[] {
    const visible = candidates.filter(item => !isHidden(item));
    if (visible.length === 0) {
        const top = candidates.toSorted((a, b) => b.bar.pct - a.bar.pct)[0];
        return top === undefined ? [] : [top.bar];
    }
    const kept = candidates.every(isBoundsCandidate)
        ? fillBoundsGaps(candidates)
        : visible;
    return alignBoundsDigits(kept.map(item => item.bar));
}

const PRICE_DOLLAR_SERIES: ReadonlySet<PriceSeries> = new Set([
    'btcYear',
    'btcMonthMax',
    'goldDay',
    'goldYear',
]);

/** 영어 구간 이름(`30,000 to 34,999.99`)에 달러를 붙여도 되는 대상인가. 금리(%)·지수 점수에는 붙이지 않는다. */
function isDollarLadder(item: MarketExpectation): boolean {
    const meaning = parseMeaning(item);
    return meaning.kind === 'price' && PRICE_DOLLAR_SERIES.has(meaning.series);
}

/** Polymarket 연간 인하 횟수의 결과 이름: `0 (0 bps)`, `12+ (300+ bps)`. */
const CUT_COUNT_LABEL = /^(\d+)(\+?)\s*\(/;

function labelOf(
    outcome: ExpectationOutcome,
    dollarLadder: boolean,
    prefix: string
): OutcomeLabelSpec {
    if (prefix === 'fed-cuts') {
        const count = CUT_COUNT_LABEL.exec(outcome.label ?? '');
        if (count?.[1] !== undefined) {
            return {
                kind: 'count',
                count: Number(count[1]),
                orMore: count[2] === '+',
            };
        }
    }
    if (outcome.key === 'yes' || outcome.key === 'no') {
        return { kind: 'yesNo', yes: outcome.key === 'yes' };
    }
    // 출처가 구간을 영어 문장으로 준 경우(비트코인 `30,000 to 34,999.99`)도 경계로 읽어 다른 구간과 같은 모양으로 그린다.
    const parsed =
        outcome.bounds === undefined && outcome.label !== null
            ? parseRangeLabel(outcome.label)
            : null;
    const bounds =
        outcome.bounds ??
        (parsed === null ? null : { ...parsed, unit: dollarLadder ? '$' : '' });
    if (bounds !== null) {
        return {
            kind: 'bounds',
            lower: bounds.lower,
            upper: bounds.upper,
            unit: bounds.unit ?? '',
        };
    }
    const step = readFedOutcomeStep(outcome);
    if (step !== null) return { kind: 'fed', ...step };
    return { kind: 'raw', text: outcome.label ?? outcome.key };
}

function predictionBars(
    item: MarketExpectation,
    weekAgo: readonly WeekAgoInput[]
): OutcomeBarModel[] {
    const outcomes = item.outcomes ?? [];
    const previous = (weekAgo.find(row => row.source === item.source) ?? null)
        ?.outcomes;
    const dollarLadder = isDollarLadder(item);
    const { prefix } = splitSubject(item.subject);
    const specs = outcomes.map(outcome => ({
        outcome,
        label: labelOf(outcome, dollarLadder, prefix),
    }));
    // 연준 결과는 인하에서 인상 순으로 늘어놓는다. 하나라도 못 읽으면 출처 순서를 둔다.
    const allFed = specs.every(spec => spec.label.kind === 'fed');
    const ordered = allFed
        ? specs.toSorted(
              (a, b) =>
                  fedOutcomeOrder(
                      a.label as Extract<OutcomeLabelSpec, { kind: 'fed' }>
                  ) -
                  fedOutcomeOrder(
                      b.label as Extract<OutcomeLabelSpec, { kind: 'fed' }>
                  )
          )
        : specs;
    return keepVisible(
        ordered.map(({ outcome, label }) => {
            const weekAgoProb =
                previous === null || previous === undefined
                    ? null
                    : (previous.find(prior => prior.key === outcome.key)
                          ?.prob ?? 0);
            return {
                prob: outcome.prob,
                weekAgoProb,
                bar: {
                    id: outcome.key,
                    label,
                    pct: toPct(outcome.prob),
                    weekAgoPct:
                        weekAgoProb === null ? null : toPct(weekAgoProb),
                },
            };
        })
    );
}

function futuresBars(
    meeting: FedPathMeetingView,
    weekAgo: FedPathMeetingView | undefined,
    cumulative: boolean
): OutcomeBarModel[] {
    return keepVisible(
        meeting.outcomes
            .toSorted((a, b) => a.steps - b.steps)
            .map(outcome => {
                // 1주 전 경로와는 목표 상단으로 맞춘다: 그 사이 결정이 있었으면 칸 수는 기준이 달라진다.
                const weekAgoProb =
                    weekAgo === undefined
                        ? null
                        : (weekAgo.outcomes.find(
                              prior => prior.upper === outcome.upper
                          )?.prob ?? 0);
                return {
                    prob: outcome.prob,
                    weekAgoProb,
                    bar: {
                        id: `upper:${outcome.upper}`,
                        label: cumulative
                            ? {
                                  kind: 'target' as const,
                                  lower: outcome.lower,
                                  upper: outcome.upper,
                              }
                            : {
                                  kind: 'fed' as const,
                                  steps: outcome.steps,
                                  over: false,
                              },
                        pct: toPct(outcome.prob),
                        weekAgoPct:
                            weekAgoProb === null ? null : toPct(weekAgoProb),
                    },
                };
            })
    );
}

const latestIso = (values: readonly string[]): string =>
    values.toSorted().at(-1) ?? '';

function sectionOf(
    id: SectionId,
    rows: readonly ExpectationRowModel[],
    currentTarget: DisplaySection['currentTarget'] = null,
    limit: number = SECTION_ROW_LIMIT
): DisplaySection[] {
    const limited = rows.slice(0, limit);
    return limited.length === 0
        ? []
        : [
              {
                  id,
                  rows: limited,
                  asOf: latestIso(limited.map(row => row.asOf)),
                  currentTarget,
              },
          ];
}

/** 대상 날짜가 오늘(ET) 이후이거나 결과 시각이 아직 오지 않은 항목만 남긴다. */
function notResolved(item: MarketExpectation, now: Date): boolean {
    return (
        item.resolvesAt === null || Date.parse(item.resolvesAt) > now.getTime()
    );
}

const byResolution = (a: MarketExpectation, b: MarketExpectation): number =>
    (a.resolvesAt ?? '').localeCompare(b.resolvesAt ?? '') ||
    a.subject.localeCompare(b.subject);

function itemsOf(
    latest: LatestByFamily,
    family: keyof LatestByFamily
): readonly MarketExpectation[] {
    return (latest[family]?.items ?? []).filter(isDisplayed);
}

/** 한 값을 읽어 오는 도우미: FRED 스칼라. */
function fredValue(latest: LatestByFamily, id: string): number | null {
    return (
        itemsOf(latest, 'policy_rate').find(
            item => item.source === 'fred' && item.subject === `fred:${id}`
        )?.scalar?.value ?? null
    );
}

/** 금리 경로 계산에 필요한 FRED 값. */
export function fedInputsFromLatest(latest: LatestByFamily): {
    targetLower: number | null;
    targetUpper: number | null;
    effr: number | null;
    /** 목표 상단의 관측 시각. `computeFedPath`가 낡은 범위를 가려낸다. 항목이 없으면 `null`. */
    targetAsOf: string | null;
} {
    return {
        targetLower: fredValue(latest, 'DFEDTARL'),
        targetUpper: fredValue(latest, 'DFEDTARU'),
        effr: fredValue(latest, 'EFFR'),
        targetAsOf:
            itemsOf(latest, 'policy_rate').find(
                item =>
                    item.source === 'fred' && item.subject === 'fred:DFEDTARU'
            )?.asOf ?? null,
    };
}

function isUpcomingFomcDate(date: string, now: Date): boolean {
    return (
        /^\d{4}-\d{2}-\d{2}$/.test(date) &&
        fomcDecisionInstant(date).getTime() > now.getTime()
    );
}

/** 화면에 오를 연준 결정 예측시장 항목(대표 하나, 아직 오지 않은 회의). */
function fomcPredictions(
    latest: LatestByFamily,
    now: Date
): MarketExpectation[] {
    return itemsOf(latest, 'policy_rate').filter(
        item =>
            item.sourceKind === 'prediction_market' &&
            item.primary &&
            item.outcomes !== null &&
            splitSubject(item.subject).prefix === 'fomc' &&
            isUpcomingFomcDate(splitSubject(item.subject).rest, now)
    );
}

/** 금리 가족의 대표 예측시장 항목 중 이름이 맞고 아직 결과가 정해지지 않은 것(가까운 순). */
function ratePredictions(
    latest: LatestByFamily,
    now: Date,
    matches: (prefix: string) => boolean
): MarketExpectation[] {
    return itemsOf(latest, 'policy_rate')
        .filter(
            item =>
                item.sourceKind === 'prediction_market' &&
                item.primary &&
                item.outcomes !== null &&
                notResolved(item, now) &&
                matches(splitSubject(item.subject).prefix)
        )
        .toSorted(byResolution);
}

/** 은행마다 가장 가까운 회의 하나만 남긴다(입력은 가까운 순). 열린 회의가 여럿이어도 줄이 쌓이지 않게 한다. */
function nextPerBank(items: readonly MarketExpectation[]): MarketExpectation[] {
    const seen = new Set<string>();
    return items.filter(item => {
        const { prefix } = splitSubject(item.subject);
        if (seen.has(prefix)) return false;
        seen.add(prefix);
        return true;
    });
}

/** 구역마다 화면에 오를 예측시장·FRED·CFTC 항목. */
function sectionItems(latest: LatestByFamily, now: Date, showCrypto: boolean) {
    const predictions = (family: keyof LatestByFamily) =>
        itemsOf(latest, family)
            .filter(
                item =>
                    item.sourceKind === 'prediction_market' &&
                    item.primary &&
                    item.outcomes !== null &&
                    notResolved(item, now)
            )
            .toSorted(byResolution);
    return {
        macro: predictions('macro_print'),
        prices: predictions('price_range'),
        // 폭력·인명 질문은 2차 안전망으로 여기서도 거른다(`sensitiveQuestion`).
        events: predictions('event_odds').filter(
            item => !isSensitiveQuestion(item.question)
        ),
        bonds: itemsOf(latest, 'bond_implied').filter(
            item => item.source === 'fred' && item.scalar !== null
        ),
        positioning: itemsOf(latest, 'positioning').filter(
            item => item.source === 'cftc' && item.scalar !== null
        ),
        crypto: showCrypto
            ? (latest.crypto_derivs?.items ?? []).filter(
                  item =>
                      CRYPTO_DERIVS_DISPLAY_SOURCES.includes(item.source) &&
                      item.scalar !== null
              )
            : [],
        fomc: fomcPredictions(latest, now),
        fedCuts: ratePredictions(latest, now, prefix => prefix === 'fed-cuts'),
        centralBanks: nextPerBank(
            ratePredictions(latest, now, prefix => prefix in CENTRAL_BANKS)
        ),
    };
}

/**
 * 1주 전 값을 찾아야 할 대상(`subject`) 목록. 로더가 저장소에 묻기 전에 부른다 — 화면에 오르지 않을 항목의 1주 전 값을
 * 읽지 않으려는 것이다. 금리 경로의 1주 전은 월물·FRED 값에서 다시 계산하므로 그 대상도 함께 돌려준다.
 */
export function weekAgoSubjects(
    input: Pick<
        ExpectationsDisplayInput,
        'now' | 'latest' | 'zqRaw' | 'showCryptoDerivs'
    >
): string[] {
    const chosen = sectionItems(
        input.latest,
        input.now,
        input.showCryptoDerivs ?? CRYPTO_DERIVS_PUBLIC_DISPLAY
    );
    const subjects = [
        ...chosen.fomc,
        ...chosen.fedCuts,
        ...chosen.centralBanks,
        ...chosen.macro,
        ...chosen.prices,
        ...chosen.events,
        ...chosen.bonds,
        ...chosen.positioning,
        ...chosen.crypto,
    ].map(item => item.subject);
    const fedSubjects = [
        'fred:DFEDTARL',
        'fred:DFEDTARU',
        'fred:EFFR',
        ...(input.zqRaw?.contracts ?? []).map(
            contract => `zq:${contract.month}`
        ),
    ];
    return [...new Set([...subjects, ...fedSubjects])];
}

/** 캘린더 예상치 한 줄. 맞는 발표가 없으면 `undefined`라 필드 자체를 생략한다. */
function estimateOf(
    item: MarketExpectation,
    calendar: readonly CalendarEstimateRow[]
): RowEstimate | undefined {
    const matched = matchedEstimate(item, calendar);
    if (matched === null) return undefined;
    return {
        value: matched.estimate,
        unit: matched.unit,
        comparison: consensusFor(item, calendar)?.marketVsConsensus ?? null,
    };
}

export function predictionRow(
    item: MarketExpectation,
    weekAgo: ExpectationsDisplayInput['weekAgo'],
    calendar: readonly CalendarEstimateRow[] = []
): ExpectationRowModel {
    const estimate = estimateOf(item, calendar);
    return {
        id: `${item.source}:${item.subject}`,
        subject: item.subject,
        resolvesAt: item.resolvesAt,
        question: item.question,
        ...(estimate === undefined ? {} : { estimate }),
        meaning: parseMeaning(item),
        tip: 'prediction',
        sourceKind: item.sourceKind,
        thin: item.quality === 'thin',
        reflection: null,
        value: {
            kind: 'outcomes',
            bars: predictionBars(item, weekAgo[item.subject] ?? []),
        },
        asOf: item.asOf,
    };
}

export function scalarRow(
    item: MarketExpectation,
    weekAgo: ExpectationsDisplayInput['weekAgo']
): ExpectationRowModel[] {
    const scalar = item.scalar;
    if (scalar === null) return [];
    const previous = (weekAgo[item.subject] ?? []).find(
        row => row.source === item.source
    )?.scalar;
    return [
        {
            id: `${item.source}:${item.subject}`,
            meaning: parseMeaning(item),
            tip: tipOf(item),
            sourceKind: item.sourceKind,
            thin: item.quality === 'thin',
            reflection: null,
            value: {
                kind: 'scalar',
                scalarKind: scalarKindOf(item),
                value: scalar.value,
                weekAgo: previous?.value ?? null,
                position: positionOf(scalar.pctile1y),
            },
            asOf: item.asOf,
        },
    ];
}

function futuresRow(
    meeting: FedPathMeetingView,
    asOf: string,
    weekAgoPath: FedPathView | null,
    cumulative: boolean
): ExpectationRowModel {
    return {
        id: `zq:${meeting.meeting}`,
        subject: `fomc:${meeting.meeting}`,
        resolvesAt: fomcDecisionInstant(meeting.meeting).toISOString(),
        question: null,
        meaning: {
            kind: cumulative ? 'fomcAfter' : 'fomc',
            date: meeting.meeting,
        },
        tip: 'fedFutures',
        sourceKind: 'futures',
        thin: false,
        reflection: classifyReflection(
            meeting.outcomes.map(outcome => outcome.prob)
        ),
        value: {
            kind: 'outcomes',
            bars: futuresBars(
                meeting,
                weekAgoPath?.meetings.find(
                    prior => prior.meeting === meeting.meeting
                ),
                cumulative
            ),
        },
        asOf,
    };
}

/**
 * 금리 구역: 회의별로 선물 행(정본)과 예측시장 행(보조)을 이어 붙이고, 그 뒤에 연간 인하 횟수와 한국은행·일본은행·ECB의
 * 다음 회의를 예측시장 행으로 붙인다(선물 기준 확률은 연준만 있다).
 */
function rateRows(
    input: ExpectationsDisplayInput,
    fedPath: FedPathView | null,
    chosen: Pick<
        ReturnType<typeof sectionItems>,
        'fomc' | 'fedCuts' | 'centralBanks'
    >
): ExpectationRowModel[] {
    const fedRows = fomcRateRows(input, fedPath, chosen.fomc);
    return [
        ...fedRows,
        ...chosen.fedCuts.map(item => predictionRow(item, input.weekAgo)),
        ...chosen.centralBanks.map(item => predictionRow(item, input.weekAgo)),
    ];
}

function fomcRateRows(
    input: ExpectationsDisplayInput,
    fedPath: FedPathView | null,
    predictions: readonly MarketExpectation[]
): ExpectationRowModel[] {
    const futures = (fedPath?.meetings ?? []).slice(0, DISPLAYED_MEETINGS);
    const dates = [
        ...new Set([
            ...futures.map(meeting => meeting.meeting),
            ...predictions.map(item => splitSubject(item.subject).rest),
        ]),
    ]
        .toSorted()
        .slice(0, DISPLAYED_MEETINGS);
    return dates.flatMap(date => {
        const meeting = futures.find(entry => entry.meeting === date);
        const forDate = predictions.filter(
            item => splitSubject(item.subject).rest === date
        );
        return [
            ...(meeting === undefined || input.zqRaw === null
                ? []
                : [
                      futuresRow(
                          meeting,
                          input.zqRaw.asOf,
                          input.weekAgoFedPath,
                          meeting.meeting !== futures[0]?.meeting
                      ),
                  ]),
            ...forDate.map(item => predictionRow(item, input.weekAgo)),
        ];
    });
}

/** 확률이 가장 큰 구간. 비어 있으면 `null`. */
export function topBar(
    bars: readonly OutcomeBarModel[]
): OutcomeBarModel | null {
    return bars.toSorted((a, b) => b.pct - a.pct)[0] ?? null;
}

/**
 * 첫 화면 카드가 읽는 구역. 사건(예/아니오) 줄은 "아니오 98%" 같은 값이 가장 강한 기대로 뽑혀 첫 화면을 차지하므로 빼고,
 * 금리·물가·고용 지표·채권처럼 시장 전체의 방향을 가르는 구역만 본다. 가격 구간 줄(비트코인 월간 최고가 "65,000 이하 95%"
 * 같은 줄)은 확률이 쉽게 높게 나오지만 투자자가 가장 강하게 믿는 것으로 읽기엔 약해서 뺀다(2026-12 QA). 표에는 그대로 남는다.
 */
const HEADLINE_SECTIONS: ReadonlySet<SectionId> = new Set([
    'rates',
    'macro',
    'bonds',
]);

/**
 * 최상위 결과가 이 확률 이상이면 사실상 결론 난 시장이다("연준 인하 0번 100%"). 머리 카드가 그런 줄을 가장 강한
 * 기대로 뽑으면 아직 열린 시장(다음 FOMC 확률)이 밀려나므로 카드 후보에서 뺀다. 표에는 그대로 남는다.
 */
export const HEADLINE_SETTLED_PCT = 99;

/** 결과가 하나 이상 있고 최상위 결과가 아직 결론 나지 않았다(`HEADLINE_SETTLED_PCT` 미만). */
function isOpenBars(bars: readonly OutcomeBarModel[]): boolean {
    // Stryker disable next-line EqualityOperator: 결과가 같음 — 막대 확률은 5%p 단위(`bucket5pp`)라 정확히 99가 나오지 않는다
    return (topBar(bars)?.pct ?? HEADLINE_SETTLED_PCT) < HEADLINE_SETTLED_PCT;
}

/** 첫 화면 카드가 읽을 수 있는 줄: 분포형이고 얇지 않으며 결과가 하나 이상 있고 아직 결론 나지 않았다. 얇은 시장은 결론처럼 읽히면 안 된다. */
function headlineRows(
    sections: readonly DisplaySection[]
): ExpectationRowModel[] {
    return sections
        .filter(section => HEADLINE_SECTIONS.has(section.id))
        .flatMap(section => section.rows)
        .filter(
            row =>
                row.value.kind === 'outcomes' &&
                !row.thin &&
                isOpenBars(row.value.bars)
        );
}

const resolvesKey = (row: ExpectationRowModel): string =>
    row.resolvesAt ?? '\uffff';

const dateOf = (row: ExpectationRowModel): string | null =>
    row.resolvesAt?.slice(0, ISO_DATE_LENGTH) ?? null;

function outcomeValue(
    row: ExpectationRowModel,
    bar: OutcomeBarModel
): HeadlineCardValue {
    return {
        kind: 'outcome',
        meaning: row.meaning,
        sourceKind: row.sourceKind,
        label: bar.label,
        pct: bar.pct,
        weekAgoPct: bar.weekAgoPct,
        reflection: row.sourceKind === 'futures' ? row.reflection : null,
        date: dateOf(row),
    };
}

/** 가장 높은 결과의 확률이 큰 줄. 같으면 결과가 먼저 정해지는 줄이 앞선다. */
function strongestCard(
    rows: readonly ExpectationRowModel[]
): HeadlineCardModel[] {
    const best = rows
        .flatMap(row => {
            const bar =
                row.value.kind === 'outcomes' ? topBar(row.value.bars) : null;
            return bar === null ? [] : [{ row, bar }];
        })
        .toSorted(
            (a, b) =>
                b.bar.pct - a.bar.pct ||
                resolvesKey(a.row).localeCompare(resolvesKey(b.row))
        )[0];
    return best === undefined
        ? []
        : [{ id: 'strongest', value: outcomeValue(best.row, best.bar) }];
}

/**
 * 1주 전보다 한 결과의 확률이 가장 크게 바뀐 줄. 1주 전 기록이 어느 결과에도 없으면 `noWeekAgo`, 있는데 모두 같으면
 * `noChange`다 — 카드 자리는 두고 이유만 보인다. 이어진 작은 구간을 묶은 줄(`belowMin`)은 값이 5% 미만이라 세지 않는다.
 */
function biggestMoveCard(
    rows: readonly ExpectationRowModel[]
): HeadlineCardModel {
    const moves = rows.flatMap(row =>
        row.value.kind === 'outcomes'
            ? row.value.bars.flatMap(bar =>
                  bar.weekAgoPct === null || bar.belowMin === true
                      ? []
                      : [
                            {
                                row,
                                bar,
                                change: Math.abs(bar.pct - bar.weekAgoPct),
                            },
                        ]
              )
            : []
    );
    if (moves.length === 0) {
        return {
            id: 'biggestMove',
            value: { kind: 'none', reason: 'noWeekAgo' },
        };
    }
    const best = moves.toSorted(
        (a, b) =>
            b.change - a.change ||
            resolvesKey(a.row).localeCompare(resolvesKey(b.row))
    )[0];
    if (best === undefined || best.change === 0) {
        return {
            id: 'biggestMove',
            value: { kind: 'none', reason: 'noChange' },
        };
    }
    return { id: 'biggestMove', value: outcomeValue(best.row, best.bar) };
}

const BIG_EVENT_MEANINGS: ReadonlySet<MeaningSpec['kind']> = new Set([
    'fomc',
    'macro',
    'gdp',
]);

/**
 * 결과가 가장 먼저 정해지는 큰 일정(금리 결정, 물가·고용·GDP 발표). 같은 시각이면 금리 선물 줄이 앞선다. 아직 오지 않은
 * 일정이 없으면 카드를 내지 않는다.
 */
function nearestEventCard(
    rows: readonly ExpectationRowModel[],
    now: Date
): HeadlineCardModel[] {
    const best = rows
        .filter(
            row =>
                BIG_EVENT_MEANINGS.has(row.meaning.kind) &&
                row.resolvesAt !== null &&
                row.resolvesAt !== undefined &&
                Date.parse(row.resolvesAt) > now.getTime()
        )
        .toSorted(
            (a, b) =>
                resolvesKey(a).localeCompare(resolvesKey(b)) ||
                Number(b.sourceKind === 'futures') -
                    Number(a.sourceKind === 'futures')
        )[0];
    const bar =
        best === undefined || best.value.kind !== 'outcomes'
            ? null
            : topBar(best.value.bars);
    return best === undefined || bar === null
        ? []
        : [{ id: 'nearestEvent', value: outcomeValue(best, bar) }];
}

/** 첫 화면 세 장. 줄이 하나도 없으면 비어 있다. */
function buildHeadline(
    sections: readonly DisplaySection[],
    now: Date
): HeadlineCardModel[] {
    const rows = headlineRows(sections);
    if (rows.length === 0) return [];
    return [
        ...strongestCard(rows),
        biggestMoveCard(rows),
        ...nearestEventCard(rows, now),
    ];
}

function directionOf(steps: number): TitleDirection {
    if (steps > 0) return 'hike';
    if (steps < 0) return 'cut';
    return 'hold';
}

function titleFactOf(rows: readonly ExpectationRowModel[]): TitleFact | null {
    const row = rows.find(
        entry =>
            entry.meaning.kind === 'fomc' &&
            entry.value.kind === 'outcomes' &&
            !entry.thin
    );
    if (row === undefined || row.meaning.kind !== 'fomc') return null;
    if (row.value.kind !== 'outcomes') return null;
    const top = topBar(row.value.bars);
    if (top === null || top.label.kind !== 'fed') return null;
    return {
        meeting: row.meaning.date,
        direction: directionOf(top.label.steps),
        pct: top.pct,
        sourceKind: row.sourceKind,
    };
}

function isIndexable(sections: readonly DisplaySection[], now: Date): boolean {
    const rates = sections.find(section => section.id === 'rates');
    if (rates === undefined) return false;
    const ageMs = tradingAdjustedAgeMs(Date.parse(rates.asOf), now.getTime());
    return (
        Number.isFinite(ageMs) &&
        ageMs < INDEXABLE_MAX_AGE_HOURS * MS_PER_HOUR &&
        sections.length >= INDEXABLE_MIN_SECTIONS
    );
}

/**
 * 저장소에서 읽은 값을 화면 모양으로 만든다. 순수 함수다 — 시계는 `now`로 받고 저장소는 부르지 않는다.
 *
 * 정직함의 선: 표시 출처(`EXPECTATIONS_DISPLAY_SOURCES`)만 쓰고, 선물(`futures`)만 "반영" 판정(`reflection`)을 갖는다.
 * 예측시장 행은 판정 없이 확률만 보인다. 거래가 적은 행은 `thin`으로 남겨 흐리게 그리되 제목·머리 카드에는 쓰지 않는다.
 */
export function buildExpectationsDisplay(
    input: ExpectationsDisplayInput
): ExpectationsDisplay {
    const chosen = sectionItems(
        input.latest,
        input.now,
        input.showCryptoDerivs ?? CRYPTO_DERIVS_PUBLIC_DISPLAY
    );
    const fedInputs = fedInputsFromLatest(input.latest);
    const fedPath =
        input.zqRaw === null
            ? null
            : computeFedPath({
                  contracts: input.zqRaw.contracts,
                  ...fedInputs,
                  now: input.now,
              });
    const rateSectionRows = rateRows(input, fedPath, chosen);
    const macroRows = chosen.macro.map(item =>
        predictionRow(item, input.weekAgo, input.calendar)
    );
    const bondRows = chosen.bonds.flatMap(item =>
        scalarRow(item, input.weekAgo)
    );
    const sections = [
        ...sectionOf(
            'rates',
            rateSectionRows,
            fedPath === null ? null : fedPath.currentTarget,
            RATES_ROW_LIMIT
        ),
        ...sectionOf('macro', macroRows),
        ...sectionOf(
            'prices',
            chosen.prices.map(item => predictionRow(item, input.weekAgo))
        ),
        ...sectionOf(
            'events',
            chosen.events.map(item => predictionRow(item, input.weekAgo)),
            null,
            EVENTS_ROW_LIMIT
        ),
        ...sectionOf('bonds', bondRows),
        ...sectionOf(
            'positioning',
            chosen.positioning.flatMap(item => scalarRow(item, input.weekAgo))
        ),
        ...sectionOf(
            'crypto',
            chosen.crypto.flatMap(item => scalarRow(item, input.weekAgo))
        ),
    ];
    const headline = buildHeadline(sections, input.now);
    return {
        asOf:
            sections.length === 0
                ? null
                : latestIso(sections.map(section => section.asOf)),
        headline,
        sections,
        trackRecord: buildTrackRecord(input.outcomes),
        titleFact: titleFactOf(rateSectionRows),
        indexable: isIndexable(sections, input.now),
    };
}
