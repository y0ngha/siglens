import { compareToConsensus } from '@y0ngha/siglens-core';
import type { ConsensusComparison } from '@y0ngha/siglens-core';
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
        case 'raw':
            return describeRaw(spec.text, item);
    }
}

/** 코인 파생처럼 알려진 이름이 없는 대상: 접두사로 읽을 수 있는 것만 이름을 붙이고 나머지는 출처가 준 문장을 그대로 쓴다. */
function describeRaw(text: string, item: MarketExpectation | null): string {
    const subject = item?.subject ?? '';
    const asset = subject.split(':')[1] ?? '';
    if (subject.startsWith('dvol:'))
        return `${asset} implied volatility index (Deribit DVOL, percent)`;
    if (subject.startsWith('funding:'))
        return `${asset} perpetual futures funding rate (percent per 8 hours)`;
    return text;
}

function describeOutcome(label: OutcomeLabelSpec): string {
    switch (label.kind) {
        case 'fed': {
            if (label.steps === 0) return 'Hold';
            const bp = Math.abs(label.steps) * 25;
            const more = label.over ? ' or more' : '';
            return label.steps > 0
                ? `Hike ${bp}bp${more}`
                : `Cut ${bp}bp${more}`;
        }
        case 'target':
            return `${label.lower.toFixed(2)}-${label.upper.toFixed(2)}%`;
        case 'bounds': {
            const { lower, upper, unit } = label;
            if (lower === null && upper !== null)
                return `${upper}${unit} or below`;
            if (upper === null && lower !== null)
                return `above ${lower}${unit}`;
            return `${lower}-${upper}${unit}`;
        }
        case 'raw':
            return label.text;
    }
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

function itemOf(
    row: ExpectationRowModel,
    raw: MarketExpectation | undefined,
    calendar: readonly CalendarEstimateRow[]
): { item: ToolExpectationItem; asOf: string } | null {
    const meaning = describeMeaning(row.meaning, raw ?? null);
    const common = {
        label: meaning,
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
