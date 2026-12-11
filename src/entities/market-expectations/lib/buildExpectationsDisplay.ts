import { bucket5pp, classifyReflection } from '@y0ngha/siglens-core';
import { alignBoundsDigits } from '@/entities/market-expectations/lib/alignBoundsDigits';
import {
    type BondSeries,
    type DisplaySection,
    type ExpectationRowModel,
    type ExpectationsDisplay,
    type ExpectationsDisplayInput,
    type HeadlineCardModel,
    type LatestByFamily,
    type MeaningSpec,
    type OutcomeBarModel,
    type OutcomeLabelSpec,
    type PriceSeries,
    type ScalarKind,
    type ScalarPosition,
    type SectionId,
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
import { buildTrackRecord } from '@/entities/market-expectations/lib/trackRecord';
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
import { MS_PER_HOUR } from '@/shared/config/time';

/** 금리 구역의 `asOf`가 이보다 오래되면 한국어 화면도 색인하지 않는다(선물 값이 하루 넘게 멈춘 것). */
export const INDEXABLE_MAX_AGE_HOURS = 26;
/** 색인하려면 있어야 하는 구역 수. 얇은 페이지를 색인에 올리지 않는다. */
export const INDEXABLE_MIN_SECTIONS = 3;
/** 구역별 행 수 상한. */
const SECTION_ROW_LIMIT = 8;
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

function labelOf(
    outcome: ExpectationOutcome,
    dollarLadder: boolean
): OutcomeLabelSpec {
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
    const specs = outcomes.map(outcome => ({
        outcome,
        label: labelOf(outcome, dollarLadder),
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
    currentTarget: DisplaySection['currentTarget'] = null
): DisplaySection[] {
    const limited = rows.slice(0, SECTION_ROW_LIMIT);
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
        events: predictions('event_odds'),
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

export function predictionRow(
    item: MarketExpectation,
    weekAgo: ExpectationsDisplayInput['weekAgo']
): ExpectationRowModel {
    return {
        id: `${item.source}:${item.subject}`,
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

/** 금리 구역: 회의별로 선물 행(정본)과 예측시장 행(보조)을 이어 붙인다. */
function rateRows(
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

function topBar(bars: readonly OutcomeBarModel[]): OutcomeBarModel | null {
    return bars.toSorted((a, b) => b.pct - a.pct)[0] ?? null;
}

function outcomeCard(
    id: 'rate' | 'macro',
    row: ExpectationRowModel
): HeadlineCardModel[] {
    if (row.value.kind !== 'outcomes' || row.thin) return [];
    const top = topBar(row.value.bars);
    return top === null
        ? []
        : [
              {
                  id,
                  meaning: row.meaning,
                  sourceKind: row.sourceKind,
                  value: { kind: 'outcome', label: top.label, pct: top.pct },
              },
          ];
}

function inflationCard(
    rows: readonly ExpectationRowModel[]
): HeadlineCardModel[] {
    const row =
        rows.find(
            entry =>
                entry.meaning.kind === 'bond' &&
                entry.meaning.series === 'T10YIE'
        ) ?? rows[0];
    if (row === undefined || row.value.kind !== 'scalar') return [];
    return [
        {
            id: 'inflation',
            meaning: row.meaning,
            sourceKind: row.sourceKind,
            value: {
                kind: 'scalar',
                scalarKind: row.value.scalarKind,
                value: row.value.value,
                position: row.value.position,
            },
        },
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
    const ageMs = now.getTime() - Date.parse(rates.asOf);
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
    const rateSectionRows = rateRows(input, fedPath, chosen.fomc);
    const macroRows = chosen.macro.map(item =>
        predictionRow(item, input.weekAgo)
    );
    const bondRows = chosen.bonds.flatMap(item =>
        scalarRow(item, input.weekAgo)
    );
    const sections = [
        ...sectionOf(
            'rates',
            rateSectionRows,
            fedPath === null ? null : fedPath.currentTarget
        ),
        ...sectionOf('macro', macroRows),
        ...sectionOf(
            'prices',
            chosen.prices.map(item => predictionRow(item, input.weekAgo))
        ),
        ...sectionOf(
            'events',
            chosen.events.map(item => predictionRow(item, input.weekAgo))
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
    const firstOutcomeRow = (rows: readonly ExpectationRowModel[]) =>
        rows.find(row => row.value.kind === 'outcomes' && !row.thin);
    const rateRow = firstOutcomeRow(rateSectionRows);
    const macroRow = firstOutcomeRow(macroRows);
    const headline = [
        ...(rateRow === undefined ? [] : outcomeCard('rate', rateRow)),
        ...(macroRow === undefined ? [] : outcomeCard('macro', macroRow)),
        ...inflationCard(bondRows),
    ];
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
