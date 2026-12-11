import { compareToConsensus } from '@y0ngha/siglens-core';
import type { ConsensusComparison } from '@y0ngha/siglens-core';
import { plainBound } from '@/entities/market-expectations/lib/alignBoundsDigits';
import {
    buildExpectationsDisplay,
    predictionRow,
    scalarRow,
} from '@/entities/market-expectations/lib/buildExpectationsDisplay';
import {
    matchCalendarEvent,
    type CalendarRowKey,
} from '@/entities/market-expectations/lib/calendarEventMatch';
import type {
    ExpectationRowModel,
    ExpectationsDisplayInput,
    MeaningSpec,
    OutcomeBarModel,
    OutcomeLabelSpec,
    SectionId,
} from '@/entities/market-expectations/lib/displayModel';
import type {
    ExpectationSourceKind,
    MarketExpectation,
} from '@/entities/market-expectations/model';
import { fomcDecisionInstant } from '@/shared/config/fomcSchedule';

/**
 * 시그렌즈 AI 도구(`get_market_expectations`)와 시장 요약·경제 도구의 `outlook`이 읽는 값의 모양과 만드는 함수.
 * 화면(`buildExpectationsDisplay`)과 같은 행·막대·판정을 재사용하고, 도구가 더 필요로 하는 출처·질문·결정 시각·
 * 컨센서스 비교만 원본 항목에서 덧붙인다. 문장은 모델이 읽는 영어 이름이다(사용자 언어 답변은 모델이 만든다).
 */

export const EXPECTATION_TOPICS = [
    'rates',
    'macro',
    'prices',
    'events',
    'bonds',
    'positioning',
    'crypto',
] as const;
export type ExpectationTopic = (typeof EXPECTATION_TOPICS)[number];

export function isExpectationTopic(value: unknown): value is ExpectationTopic {
    return (
        typeof value === 'string' &&
        (EXPECTATION_TOPICS as readonly string[]).includes(value)
    );
}

export interface ToolOutcome {
    readonly label: string;
    /** 5%p 단위 퍼센트(0~100). */
    readonly prob: number;
}

export interface ToolConsensus {
    readonly estimate: number;
    readonly unit: string;
    readonly marketVsConsensus: ConsensusComparison;
}

export interface ToolExpectationItem {
    readonly subject: string;
    readonly label: string;
    /**
     * 이 숫자가 무엇을 잰 값인지 한 문장(한국어). 이름이 비슷한 값을 모델이 섞어 말하지 않게 한다(10년 기대 인플레이션을
     * CPI라고 부르는 식). 출처 종류에 따라 "가격에 반영"과 "참가자 전망"을 갈라 적는다.
     */
    readonly meaning: string;
    readonly resolvesAt: string | null;
    readonly sourceKind: ExpectationSourceKind;
    readonly source: string;
    /** 분포형일 때만. */
    readonly outcomes?: readonly ToolOutcome[];
    /** 값형일 때만. */
    readonly value?: {
        readonly value: number;
        readonly unit: string;
        readonly pctile1y: number | null;
    };
    /** 1주 전: 분포형은 결과별 확률, 값형은 값. 기록이 없으면 `null`. */
    readonly weekAgo: readonly ToolOutcome[] | number | null;
    readonly reflection: 'mostly' | 'largely' | 'mixed' | null;
    readonly consensus: ToolConsensus | null;
    readonly quality: 'ok' | 'thin';
    readonly question: string | null;
}

export interface ToolExpectationsView {
    /** 돌려준 항목들의 `asOf` 중 가장 늦은 것. 항목이 없으면 `null`. */
    readonly asOf: string | null;
    readonly items: readonly ToolExpectationItem[];
    /**
     * 코드가 계산한 한 줄 요약. 금리 주제에서만 있고(다음 FOMC에서 출처마다 가장 높은 결과), 모델이 결과 목록을
     * 직접 훑다 틀리게 읽지 않도록 한다. 읽을 값이 없으면 `null`.
     */
    readonly summary: string | null;
    /** 읽지 못했거나 비어 있는 것의 이름. */
    readonly missing: readonly string[];
}

/** 예정된 발표의 예상치(경제 캘린더). 도구가 읽어 넘기고, 못 읽었으면 빈 배열이다. */
export interface CalendarEstimateRow extends CalendarRowKey {
    readonly estimate: number | null;
    readonly unit: string;
}

const SECTION_OF_TOPIC: Readonly<
    Record<Exclude<ExpectationTopic, 'crypto'>, SectionId>
> = {
    rates: 'rates',
    macro: 'macro',
    prices: 'prices',
    events: 'events',
    bonds: 'bonds',
    positioning: 'positioning',
};

/** 연준이 움직이는 한 칸(bp). */
const BP_PER_STEP = 25;

const MACRO_NAME = {
    cpi: 'US CPI month-over-month',
    cpiYoy: 'US CPI year-over-year',
    coreCpiYoy: 'US core CPI year-over-year',
    payrolls: 'US nonfarm payrolls',
    unemployment: 'US unemployment rate',
} as const;

const PRICE_NAME = {
    spxWeek: 'S&P 500 weekly range',
    spxMonth: 'S&P 500 monthly range',
    ndxMonth: 'Nasdaq-100 monthly range',
    us10yWeek: 'US 10-year yield weekly range',
    us10yMonth: 'US 10-year yield monthly range',
    goldDay: 'Gold daily range',
    goldYear: 'Gold year-end level',
    btcYear: 'Bitcoin year-end level',
    btcMonthMax: 'Bitcoin monthly high',
} as const;

const BOND_NAME = {
    T10YIE: '10-year breakeven inflation',
    T5YIFR: '5-year, 5-year forward inflation expectation',
    T10Y2Y: '10-year minus 2-year Treasury yield spread',
    T10Y3M: '10-year minus 3-month Treasury yield spread',
} as const;

function describeMeaning(spec: MeaningSpec, item: MarketExpectation | null) {
    switch (spec.kind) {
        case 'fomc':
            return `FOMC rate decision on ${spec.date}`;
        case 'fomcAfter':
            return `Fed target range after the FOMC meeting on ${spec.date}`;
        case 'macro':
            return `${MACRO_NAME[spec.series]} for ${spec.period}`;
        case 'gdp':
            return `US GDP growth (QoQ) released ${spec.date}`;
        case 'price':
            return `${PRICE_NAME[spec.series]} resolving ${spec.date}`;
        case 'bond':
            return BOND_NAME[spec.series];
        case 'cftc':
            return `CFTC speculative net positioning: ${item?.label ?? spec.code}`;
        case 'crypto':
            return spec.metric === 'dvol'
                ? `${spec.asset} implied volatility index (Deribit DVOL, percent)`
                : `${spec.asset} perpetual futures funding rate (percent per 8 hours)`;
        case 'raw':
            return spec.text;
    }
}

const MACRO_MEANING = {
    cpi: 'CPI(소비자물가) 전월 대비 변화율',
    cpiYoy: 'CPI(소비자물가) 전년 대비 상승률',
    coreCpiYoy: '근원 CPI(식품과 에너지 제외) 전년 대비 상승률',
    payrolls: '비농업 고용 증가(명)',
    unemployment: '실업률',
} as const;

const PRICE_MEANING = {
    spxWeek: '주간 마감 S&P 500',
    spxMonth: '월말 S&P 500',
    ndxMonth: '월말 나스닥 100',
    us10yWeek: '주간 마감 미국 10년 국채 금리',
    us10yMonth: '월말 미국 10년 국채 금리',
    goldDay: '그날 금 가격',
    goldYear: '연말 금 가격',
    btcYear: '연말 비트코인 가격',
    btcMonthMax: '월간 비트코인 최고가',
} as const;

const BOND_MEANING = {
    T10YIE: '10년 기대 인플레이션(BEI), CPI 아님. 채권 가격에서 읽은 앞으로 10년 평균 물가 상승률 기대(%)',
    T5YIFR: '5년 후부터 5년간의 기대 인플레이션(5y5y), CPI 아님. 채권 가격에서 읽은 값(%)',
    T10Y2Y: '10년물과 2년물 국채 금리 차이(%p). 마이너스면 장단기 역전이고, 물가나 금리 전망이 아님',
    T10Y3M: '10년물과 3개월물 국채 금리 차이(%p). 마이너스면 장단기 역전이고, 물가나 금리 전망이 아님',
} as const;

const PREDICTION_NOTE = '예측시장 참가자 전망(가격에 반영된 값이 아님)';
const FUTURES_NOTE = '연방기금 선물 가격에서 계산한 값';

/** `YYYY-MM`을 "2026년 11월"로. 형식이 다르면 받은 그대로. */
function koreanYearMonth(period: string): string {
    const match = /^(\d{4})-(\d{2})/.exec(period);
    return match?.[1] === undefined || match[2] === undefined
        ? period
        : `${match[1]}년 ${Number(match[2])}월`;
}

/** `YYYY-MM-DD`나 `YYYY-MM-DDT...`를 "1월 27일"로. 형식이 다르면 받은 그대로. */
function koreanMonthDay(date: string): string {
    const match = /^\d{4}-(\d{2})-(\d{2})/.exec(date);
    return match?.[1] === undefined || match[2] === undefined
        ? date
        : `${Number(match[1])}월 ${Number(match[2])}일`;
}

/** 이 행의 숫자가 무엇인지(`ToolExpectationItem.meaning`). 모든 `MeaningSpec` 종류를 나열해 새 종류가 생기면 여기서 컴파일이 깨진다. */
function describeWhat(
    spec: MeaningSpec,
    sourceKind: ExpectationSourceKind
): string {
    const note = sourceKind === 'futures' ? FUTURES_NOTE : PREDICTION_NOTE;
    switch (spec.kind) {
        case 'fomc':
            return `${koreanMonthDay(spec.date)} FOMC에서 나올 금리 결정의 확률. ${note}`;
        case 'fomcAfter':
            return `${koreanMonthDay(spec.date)} FOMC 뒤 기준금리 목표 범위의 확률. 앞선 회의 결정이 쌓인 값이고 그 회의 하나의 결정이 아님. ${FUTURES_NOTE}`;
        case 'macro':
            return `${koreanYearMonth(spec.period)} ${MACRO_MEANING[spec.series]} 발표값의 구간별 확률. ${PREDICTION_NOTE}, 전문가 예상치가 아님`;
        case 'gdp':
            return `${koreanMonthDay(spec.date)} 발표 GDP 성장률(전기 대비)의 구간별 확률. ${PREDICTION_NOTE}`;
        case 'price':
            return `${PRICE_MEANING[spec.series]}의 구간별 확률(결과가 정해지는 날 ${spec.date}). ${PREDICTION_NOTE}`;
        case 'bond':
            return BOND_MEANING[spec.series];
        case 'cftc':
            return 'CFTC가 매주 공개하는 큰손(투기 세력)의 선물 순포지션 계약 수(양수는 순매수). 가격 전망이 아님';
        case 'crypto':
            return spec.metric === 'dvol'
                ? `${spec.asset} 내재 변동성 지수(Deribit DVOL, 연율 %). 옵션 가격에서 읽은 앞으로 30일 기대 변동성이고 가격 방향 전망이 아님`
                : `${spec.asset} 무기한 선물 펀딩비(8시간당 %). 양수면 롱이 숏에게 지급하며 가격 전망이 아님`;
        case 'raw':
            return sourceKind === 'prediction_market'
                ? `${spec.text}. ${PREDICTION_NOTE}`
                : spec.text;
    }
}

interface OutcomeName {
    readonly ko: string;
    readonly en: string;
}

/** 결과 이름을 한국어와 영어로. 방향 말(인상, 인하, 동결)이 한쪽 언어로만 있으면 모델이 확률의 방향을 거꾸로 읽는다. */
function outcomeName(label: OutcomeLabelSpec): OutcomeName {
    switch (label.kind) {
        case 'fed': {
            if (label.steps === 0) return { ko: '동결', en: 'hold' };
            const bp = Math.abs(label.steps) * BP_PER_STEP;
            const ko = label.over ? `${bp}bp 이상` : `${bp}bp`;
            const en = label.over ? `${bp}bp or more` : `${bp}bp`;
            return label.steps > 0
                ? { ko: `${ko} 인상`, en: `hike ${en}` }
                : { ko: `${ko} 인하`, en: `cut ${en}` };
        }
        case 'target': {
            const range = `${label.lower.toFixed(2)}-${label.upper.toFixed(2)}%`;
            return { ko: range, en: range };
        }
        case 'bounds': {
            const { lower, upper, unit, digits } = label;
            const suffix = unit === '$' ? '' : unit;
            const prefix = unit === '$' ? '$' : '';
            if (lower === null && upper !== null) {
                const text = `${prefix}${plainBound(upper, digits)}${suffix}`;
                return { ko: `${text} 이하`, en: `${text} or below` };
            }
            if (upper === null && lower !== null) {
                const text = `${prefix}${plainBound(lower, digits)}${suffix}`;
                return { ko: `${text} 초과`, en: `above ${text}` };
            }
            const range = `${prefix}${plainBound(lower ?? 0, digits)}-${prefix}${plainBound(upper ?? 0, digits)}${suffix}`;
            return { ko: range, en: range };
        }
        case 'raw':
            return { ko: label.text, en: label.text };
    }
}

/** 모델이 읽는 결과 이름: `동결 (hold)`, `25bp 인상 (hike 25bp)`. 한국어와 영어가 같으면 한 번만 쓴다. */
function describeOutcome(label: OutcomeLabelSpec): string {
    const { ko, en } = outcomeName(label);
    return ko === en ? ko : `${ko} (${en})`;
}

const toOutcomes = (bars: readonly OutcomeBarModel[]): readonly ToolOutcome[] =>
    bars.map(bar => ({ label: describeOutcome(bar.label), prob: bar.pct }));

/** 1주 전 값이 하나도 없으면 `null`(빈 배열이 "1주 전 모두 0%"로 읽히지 않게). */
function weekAgoOutcomes(
    bars: readonly OutcomeBarModel[]
): readonly ToolOutcome[] | null {
    if (bars.every(bar => bar.weekAgoPct === null)) return null;
    return bars.map(bar => ({
        label: describeOutcome(bar.label),
        prob: bar.weekAgoPct ?? 0,
    }));
}

const MAX_OPEN_ENDED_PROB_SHARE = 0.1;
const MAX_BUCKET_WIDTH_RATIO = 1.5;

interface MarketCenter {
    readonly center: number;
    readonly tolerance: number;
    readonly unit: string;
}

/** 결과 구간들의 확률 가중 중심. 경계를 모르는 결과가 있으면 `null`. */
function marketCenter(item: MarketExpectation): MarketCenter | null {
    const outcomes = item.outcomes ?? [];
    const parts = outcomes.map(outcome => {
        const bounds = outcome.bounds;
        if (bounds === undefined) return null;
        const { lower, upper } = bounds;
        if (lower === null && upper === null) return null;
        const mid =
            lower !== null && upper !== null
                ? (lower + upper) / 2
                : (lower ?? upper ?? 0);
        const width = lower !== null && upper !== null ? upper - lower : null;
        return { mid, width, prob: outcome.prob, unit: bounds.unit ?? '' };
    });
    if (parts.length === 0 || parts.some(part => part === null)) return null;
    const known = parts.flatMap(part => (part === null ? [] : [part]));
    const total = known.reduce((sum, part) => sum + part.prob, 0);
    const widths = known.flatMap(part =>
        part.width === null || part.width <= 0 ? [] : [part.width]
    );
    if (total <= 0 || widths.length === 0) return null;
    // 열린 끝 구간이 크면 확률 가중 중심이 한쪽 끝 값에 끌려가고, 폭이 들쭉날쭉하면 허용 오차가 의미를 잃는다.
    // 경계가 닫혀 있고 폭이 고른 분포만 예상치와 비교한다.
    const openProb = known
        .filter(part => part.width === null)
        .reduce((sum, part) => sum + part.prob, 0);
    if (openProb / total > MAX_OPEN_ENDED_PROB_SHARE) return null;
    if (Math.max(...widths) / Math.min(...widths) > MAX_BUCKET_WIDTH_RATIO)
        return null;
    return {
        center:
            known.reduce((sum, part) => sum + part.mid * part.prob, 0) / total,
        // 가장 좁은 구간의 절반 안이면 "예상치와 같은 쪽"이다.
        tolerance: Math.min(...widths) / 2,
        unit: known[0]?.unit ?? '',
    };
}

/**
 * 지표 행의 예상치 비교. 예상치와 구간 값의 단위가 같을 때만 비교한다(단위가 다르면 숫자를 억지로 맞추지 않고 `null`).
 */
export function consensusFor(
    item: MarketExpectation,
    calendar: readonly CalendarEstimateRow[]
): ToolConsensus | null {
    if (item.resolvesAt === null) return null;
    const resolves = new Date(item.resolvesAt);
    if (!Number.isFinite(resolves.getTime())) return null;
    const match = matchCalendarEvent(item.subject, resolves, calendar);
    const estimate = match?.event.estimate ?? null;
    if (match === null || estimate === null) return null;
    const market = marketCenter(item);
    if (market === null || market.unit.trim() !== match.event.unit.trim())
        return null;
    return {
        estimate,
        unit: match.event.unit,
        marketVsConsensus: compareToConsensus({
            center: market.center,
            estimate,
            tolerance: market.tolerance,
        }),
    };
}

function allItems(
    latest: ExpectationsDisplayInput['latest']
): Map<string, MarketExpectation> {
    return new Map(
        Object.values(latest).flatMap(entry =>
            (entry?.items ?? []).map(
                item => [`${item.source}:${item.subject}`, item] as const
            )
        )
    );
}

/**
 * 행 의미에서 결과가 정해지는 날(`YYYY-MM-DD`). 날짜를 갖는 종류만 값을 주고 나머지는 `undefined`다. `switch`가 모든
 * 종류를 나열하므로 `MeaningSpec`에 새 종류가 생기면 여기서 컴파일이 깨진다(날짜가 있는지 정하도록).
 */
function meaningDate(spec: MeaningSpec): string | undefined {
    switch (spec.kind) {
        case 'fomc':
        case 'fomcAfter':
        case 'gdp':
        case 'price':
            return spec.date;
        case 'macro':
        case 'bond':
        case 'cftc':
        case 'crypto':
        case 'raw':
            return undefined;
    }
}

const FOMC_SUBJECT_PREFIX = 'fomc:';

/** 금리 선물 행은 원본 항목이 없어 대상 이름을 회의 날짜로 만든다. `isFomcDecided`가 같은 형식을 읽는다. */
const fomcSubject = (date: string): string => `${FOMC_SUBJECT_PREFIX}${date}`;

function matchesSubject(rowSubject: string, query: string): boolean {
    const subject = rowSubject.toLowerCase();
    const rest = subject.split(':')[1];
    return (
        subject === query ||
        subject.startsWith(`${query}:`) ||
        subject.startsWith(`${query}-`) ||
        rest === query
    );
}

interface ToolEntry {
    readonly item: ToolExpectationItem;
    readonly asOf: string;
    /** 이 항목을 만든 화면 행. 요약이 막대의 한국어 이름을 읽는다. */
    readonly row: ExpectationRowModel;
}

function itemOf(
    row: ExpectationRowModel,
    raw: MarketExpectation | undefined,
    calendar: readonly CalendarEstimateRow[]
): ToolEntry | null {
    const meaning = describeMeaning(row.meaning, raw ?? null);
    const common = {
        label: meaning,
        meaning: describeWhat(row.meaning, row.sourceKind),
        sourceKind: row.sourceKind,
        reflection: row.reflection,
        quality: row.thin ? ('thin' as const) : ('ok' as const),
        question: raw?.question ?? null,
    };
    if (row.value.kind === 'outcomes') {
        const futuresDate =
            raw === undefined ? meaningDate(row.meaning) : undefined;
        // 원본이 없는 행은 금리 선물 행뿐이고 회의 날짜가 대상 이름이다. 날짜가 없으면 빈 이름을 만들지 않고 건너뛴다.
        if (raw === undefined && futuresDate === undefined) return null;
        return {
            row,
            asOf: row.asOf,
            item: {
                subject: raw?.subject ?? fomcSubject(futuresDate ?? ''),
                resolvesAt: raw?.resolvesAt ?? futuresDate ?? null,
                source: raw?.source ?? 'zq',
                ...common,
                outcomes: toOutcomes(row.value.bars),
                weekAgo: weekAgoOutcomes(row.value.bars),
                consensus:
                    raw === undefined ? null : consensusFor(raw, calendar),
            },
        };
    }
    if (raw === undefined || raw.scalar === null) return null;
    return {
        row,
        asOf: row.asOf,
        item: {
            subject: raw.subject,
            resolvesAt: raw.resolvesAt,
            source: raw.source,
            ...common,
            value: {
                value: row.value.value,
                unit: raw.scalar.unit,
                pctile1y: raw.scalar.pctile1y ?? null,
            },
            weekAgo: row.value.weekAgo,
            consensus: null,
        },
    };
}

function rowsOfTopic(
    input: ExpectationsDisplayInput,
    topic: ExpectationTopic
): readonly ExpectationRowModel[] {
    if (topic !== 'crypto') {
        const section = buildExpectationsDisplay(input).sections.find(
            entry => entry.id === SECTION_OF_TOPIC[topic]
        );
        return section?.rows ?? [];
    }
    return (input.latest.crypto_derivs?.items ?? []).flatMap(item =>
        item.outcomes === null
            ? scalarRow(item, input.weekAgo)
            : [predictionRow(item, input.weekAgo)]
    );
}

/** 코인 파생 항목의 1주 전 값을 함께 읽을 대상 목록. */
export function cryptoWeekAgoSubjects(
    latest: ExpectationsDisplayInput['latest']
): string[] {
    return (latest.crypto_derivs?.items ?? []).map(item => item.subject);
}

const latestIso = (values: readonly string[]): string | null =>
    values.toSorted().at(-1) ?? null;

const SUMMARY_SOURCE_ORDER: readonly ExpectationSourceKind[] = [
    'futures',
    'prediction_market',
];
const SUMMARY_SOURCE_NAME: Partial<Record<ExpectationSourceKind, string>> = {
    futures: '금리 선물 기준',
    prediction_market: '예측시장 참가자 전망',
};

/**
 * 다음 FOMC의 출처별 가장 높은 결과를 한 줄로(`다음 FOMC(1월 27일): 금리 선물 기준 25bp 인상 75%가 가장 높음, …`).
 * 모델이 막대 목록에서 "인상 확률이 낮다"처럼 방향을 거꾸로 읽는 일을 막으려고 코드가 만든다. 이미 결정이 난 회의,
 * 거래가 적은 행, 회의 뒤 목표 범위 행(`fomcAfter`)은 쓰지 않는다. 가장 높은 결과가 같으면 먼저 나온 것을 쓴다.
 */
function summarizeNextFomc(
    entries: readonly ToolEntry[],
    now: Date
): string | null {
    const upcoming = entries.filter(
        entry =>
            entry.row.meaning.kind === 'fomc' &&
            entry.row.value.kind === 'outcomes' &&
            entry.item.quality === 'ok' &&
            !isFomcDecided(entry.item, now)
    );
    const dates = upcoming.flatMap(entry =>
        entry.row.meaning.kind === 'fomc' ? [entry.row.meaning.date] : []
    );
    const next = dates.toSorted()[0];
    if (next === undefined) return null;
    const parts = SUMMARY_SOURCE_ORDER.flatMap(kind => {
        const entry = upcoming.find(
            candidate =>
                candidate.item.sourceKind === kind &&
                candidate.row.meaning.kind === 'fomc' &&
                candidate.row.meaning.date === next
        );
        if (entry === undefined || entry.row.value.kind !== 'outcomes')
            return [];
        const top = entry.row.value.bars.reduce<OutcomeBarModel | null>(
            (best, bar) => (best === null || bar.pct > best.pct ? bar : best),
            null
        );
        return top === null
            ? []
            : [
                  `${SUMMARY_SOURCE_NAME[kind] ?? kind} ${outcomeName(top.label).ko} ${top.pct}%가 가장 높음`,
              ];
    });
    return parts.length === 0
        ? null
        : `다음 FOMC(${koreanMonthDay(next)}): ${parts.join(', ')}`;
}

export interface ToolViewQuery {
    readonly topic: ExpectationTopic;
    readonly subject?: string;
}

/**
 * 주제(와 대상)에 맞는 시장 기대를 도구 모양으로 만든다. 순수 함수다. 거래가 적은 행(`thin`)은 대상을 이름으로 물었을 때만
 * 남기고, 금리 선물 행은 그대로 첫 줄에 온다(`futures`만 반영 판정을 갖는다).
 */
export function buildToolExpectationsView(
    input: ExpectationsDisplayInput,
    query: ToolViewQuery,
    calendar: readonly CalendarEstimateRow[] = []
): ToolExpectationsView {
    const raw = allItems(input.latest);
    const wanted = query.subject?.trim().toLowerCase() ?? '';
    const entries = rowsOfTopic(input, query.topic).flatMap(row => {
        const entry = itemOf(row, raw.get(row.id), calendar);
        if (entry === null) return [];
        if (wanted === '') return entry.item.quality === 'thin' ? [] : [entry];
        return matchesSubject(entry.item.subject, wanted) ? [entry] : [];
    });
    const items = entries.map(entry => entry.item);
    const missing: string[] = [];
    if (query.topic === 'rates' && input.zqRaw === null)
        missing.push('fed_funds_futures');
    if (items.length === 0)
        missing.push(wanted === '' ? query.topic : `${query.topic}:${wanted}`);
    return {
        asOf: latestIso(entries.map(entry => entry.asOf)),
        items,
        summary:
            query.topic === 'rates'
                ? summarizeNextFomc(entries, input.now)
                : null,
        missing,
    };
}

export interface ExpectationsOutlook {
    readonly event: string;
    readonly resolvesAt: string | null;
    readonly topOutcome: string;
    /** 5%p 단위 퍼센트. */
    readonly prob: number;
    readonly sourceKind: ExpectationSourceKind;
    readonly asOf: string;
}

/** FOMC 결정 순간(회의 마지막 날 14:00 ET, `fomcDecisionInstant`)이 지났는지. */
function isFomcDecided(item: ToolExpectationItem, now: Date): boolean {
    if (!item.subject.startsWith(FOMC_SUBJECT_PREFIX)) return false;
    const date = item.subject.slice(
        FOMC_SUBJECT_PREFIX.length,
        FOMC_SUBJECT_PREFIX.length + 10
    );
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
    return fomcDecisionInstant(date).getTime() <= now.getTime();
}

/**
 * 가장 가까운 큰 일정(금리 결정·주요 지표)의 가장 높은 결과. 거래가 적은 행은 쓰지 않는다. 시장 요약·경제 도구가 모델이
 * 시장 질문에 답할 때 자연히 보게 하려고 결과에 싣는다.
 */
export function buildOutlook(
    input: ExpectationsDisplayInput
): ExpectationsOutlook | null {
    const candidates = (['rates', 'macro'] as const).flatMap(topic => {
        const view = buildToolExpectationsView(input, { topic });
        return view.items.map(item => ({ item, asOf: view.asOf }));
    });
    const next = candidates
        .filter(entry => entry.item.outcomes !== undefined)
        .filter(entry => !isFomcDecided(entry.item, input.now))
        .toSorted((a, b) =>
            (a.item.resolvesAt ?? '9999').localeCompare(
                b.item.resolvesAt ?? '9999'
            )
        )[0];
    const top = next?.item.outcomes?.toSorted((a, b) => b.prob - a.prob).at(0);
    if (next === undefined || top === undefined || next.asOf === null)
        return null;
    return {
        event: next.item.label,
        resolvesAt: next.item.resolvesAt,
        topOutcome: top.label,
        prob: top.prob,
        sourceKind: next.item.sourceKind,
        asOf: next.asOf,
    };
}
