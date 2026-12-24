import { KR_EARNING_TURNS } from '@/entities/kr-earnings/model';
import { MARKET_ISSUE_ACTIVE_LIMIT } from '@/entities/market-issue/model';
import { MARKET_ISSUE_TOPIC_VALUES } from '@/shared/db/constants';
import { isPlainRecord } from '@/shared/lib/isPlainRecord';
import {
    MARKET_ARTICLE_TOPICS,
    type MarketArticleNarrative,
    type MarketArticleParagraph,
    type MarketArticleSeoRecord,
    type MarketArticleSource,
    type MarketArticleTopic,
    type MarketArticleVerification,
    type KrCloseSnapshot,
    type KrPreopenSnapshot,
    type UsCloseSnapshot,
    type UsPreopenSnapshot,
} from '../model';
import { isOptionExpiryKind } from './optionExpiry';

/**
 * jsonb 열은 DB가 모양을 보장하지 않는다. 읽을 때 화면이 기대하는 모양인지 좁히고, 아니면 던진다 —
 * 깨진 행을 빈 글로 읽으면 "글이 없다"와 구분되지 않는다. 호출부(정적 캐시)가 던짐을 "읽기 실패"로 처리한다.
 *
 * 스냅샷은 최상위 판별자와 배열만 검사한다(안쪽 필드는 이 저장소의 쓰기 경로 하나가 같은 타입으로 만든다).
 * 서술·출처는 화면이 그대로 그리므로 항목까지 검사한다.
 */

export class MarketArticleRowError extends Error {
    constructor(slug: string, column: string) {
        super(
            `[market-article] market_articles row is corrupt: slug=${slug}, column=${column}`
        );
        this.name = 'MarketArticleRowError';
    }
}

function isStringArray(value: unknown): value is string[] {
    return (
        Array.isArray(value) && value.every(item => typeof item === 'string')
    );
}

function isTopic(value: unknown): value is MarketArticleTopic {
    return MARKET_ARTICLE_TOPICS.some(topic => topic === value);
}

function isParagraph(value: unknown): value is MarketArticleParagraph {
    return (
        isPlainRecord(value) &&
        isTopic(value.topic) &&
        typeof value.body === 'string' &&
        isStringArray(value.sourceIds)
    );
}

function isSource(value: unknown): value is MarketArticleSource {
    return (
        isPlainRecord(value) &&
        typeof value.id === 'string' &&
        typeof value.publisher === 'string' &&
        typeof value.url === 'string' &&
        typeof value.publishedAt === 'string' &&
        typeof value.titleKo === 'string' &&
        typeof value.summaryKo === 'string'
    );
}

/**
 * 시세 행의 같은 시각 비교 값(v2)은 있으면 유한한 숫자여야 한다. 문자열이나 NaN이 들어오면 화면이 `NaN%`를
 * 그리므로 읽을 때 거른다. 행의 나머지 필드는 쓰기 경로 하나가 같은 타입으로 만든다.
 */
function hasValidSameTimeValues(rows: readonly unknown[]): boolean {
    return rows.every(
        row =>
            isPlainRecord(row) &&
            (row.vsPrevSameTimePct === undefined ||
                (typeof row.vsPrevSameTimePct === 'number' &&
                    Number.isFinite(row.vsPrevSameTimePct)))
    );
}

const MACRO_SERIES: ReadonlySet<string> = new Set([
    'cpi',
    'cpiYoy',
    'coreCpiYoy',
    'payrolls',
    'unemployment',
]);

const isFiniteNumber = (value: unknown): value is number =>
    typeof value === 'number' && Number.isFinite(value);

const isNumberOrNull = (value: unknown): boolean =>
    value === null || isFiniteNumber(value);

/** 글이 싣는 줄의 의미는 다음 FOMC(`fomc`)와 CPI·고용(`macro`)뿐이다. 종류마다 화면이 읽는 필드를 확인한다. */
function isExpectationMeaning(value: unknown): boolean {
    if (!isPlainRecord(value)) return false;
    if (value.kind === 'fomc') return typeof value.date === 'string';
    if (value.kind === 'macro') {
        return (
            typeof value.series === 'string' &&
            MACRO_SERIES.has(value.series) &&
            typeof value.period === 'string'
        );
    }
    return false;
}

function isExpectationLabel(value: unknown): boolean {
    if (!isPlainRecord(value)) return false;
    switch (value.kind) {
        case 'fed':
            return (
                isFiniteNumber(value.steps) && typeof value.over === 'boolean'
            );
        case 'target':
            return isFiniteNumber(value.lower) && isFiniteNumber(value.upper);
        case 'bounds':
            return (
                isNumberOrNull(value.lower) &&
                isNumberOrNull(value.upper) &&
                typeof value.unit === 'string'
            );
        case 'raw':
            return typeof value.text === 'string';
        default:
            return false;
    }
}

function isExpectationOutcome(value: unknown): boolean {
    return (
        isPlainRecord(value) &&
        isExpectationLabel(value.label) &&
        isFiniteNumber(value.pct)
    );
}

function isOptionalNonEmptyString(value: unknown): boolean {
    return value === undefined || (typeof value === 'string' && value !== '');
}

function isExpectationRow(value: unknown): boolean {
    return (
        isPlainRecord(value) &&
        isExpectationMeaning(value.meaning) &&
        (value.sourceKind === 'futures' ||
            value.sourceKind === 'prediction_market') &&
        (value.reflection === null ||
            value.reflection === 'mostly' ||
            value.reflection === 'largely' ||
            value.reflection === 'mixed') &&
        typeof value.asOf === 'string' &&
        // 예상치·적중 기록은 선택 필드다. 있으면 글자여야 하고, 모양이 틀린 줄은 읽을 때 거른다(빈 글자는 글에서 거절된다).
        isOptionalNonEmptyString(value.estimate) &&
        isOptionalNonEmptyString(value.trackRecord) &&
        Array.isArray(value.outcomes) &&
        value.outcomes.every(isExpectationOutcome)
    );
}

/** 시장 기대 값 자체의 검사(`null`이거나 화면이 그리는 줄들). 버전 판정은 호출부가 한다. */
function isValidExpectations(expectations: unknown): boolean {
    if (expectations === null) return true;
    return (
        isPlainRecord(expectations) &&
        typeof expectations.asOf === 'string' &&
        Array.isArray(expectations.rows) &&
        expectations.rows.every(isExpectationRow)
    );
}

function isActiveIssue(value: unknown): boolean {
    return (
        isPlainRecord(value) &&
        typeof value.slug === 'string' &&
        value.slug !== '' &&
        typeof value.title === 'string' &&
        value.title !== '' &&
        typeof value.summary === 'string' &&
        value.summary !== '' &&
        MARKET_ISSUE_TOPIC_VALUES.some(topic => topic === value.topic) &&
        typeof value.firstSeenAt === 'string'
    );
}

/**
 * v3의 박제된 활성 이슈. 없으면(`undefined`) 통과하고, 있으면 1~3건의 완전한 항목이어야 한다. 화면이 슬러그로 링크를 만들어
 * 그리므로 모양이 틀린 항목은 읽을 때 거른다(빈 배열도 "없음"은 필드 생략이라 틀린 값으로 본다).
 */
function isValidActiveIssues(activeIssues: unknown): boolean {
    if (activeIssues === undefined) return true;
    return (
        Array.isArray(activeIssues) &&
        activeIssues.length >= 1 &&
        activeIssues.length <= MARKET_ISSUE_ACTIVE_LIMIT &&
        activeIssues.every(isActiveIssue)
    );
}

function hasValidActiveIssues(value: Record<string, unknown>): boolean {
    if (value.schemaVersion !== 3) return true;
    return isValidActiveIssues(value.activeIssues);
}

function isEarningsReaction(reaction: unknown): boolean {
    return (
        isPlainRecord(reaction) &&
        (reaction.session === 'regular' ||
            reaction.session === 'after-hours' ||
            reaction.session === 'pre-market') &&
        isFiniteNumber(reaction.changePct)
    );
}

function isEarningsOutcome(value: unknown): boolean {
    if (!isPlainRecord(value)) return false;
    const { reaction, afterHoursReaction } = value;
    return (
        typeof value.symbol === 'string' &&
        typeof value.nameKo === 'string' &&
        (value.timing === null ||
            value.timing === 'bmo' ||
            value.timing === 'amc') &&
        isNumberOrNull(value.epsActual) &&
        isNumberOrNull(value.epsEstimated) &&
        isNumberOrNull(value.revenueActual) &&
        isNumberOrNull(value.revenueEstimated) &&
        (reaction === null || isEarningsReaction(reaction)) &&
        // 시간외 반응은 마감 글만 더하는 선택 필드다.
        (afterHoursReaction === undefined ||
            isEarningsReaction(afterHoursReaction)) &&
        // 전 거래일 장후 발표 표시도 마감 글만 더하는 선택 필드다.
        (value.reportedPriorDay === undefined ||
            value.reportedPriorDay === true)
    );
}

/** 실적 결과는 선택 필드다. 있으면 1건 이상의 완전한 항목이어야 한다(빈 배열은 "없음"이라 필드 생략이 맞다). */
function isValidEarningOutcomes(outcomes: unknown): boolean {
    if (outcomes === undefined) return true;
    return (
        Array.isArray(outcomes) &&
        outcomes.length >= 1 &&
        outcomes.every(isEarningsOutcome)
    );
}

function isRemarkItem(value: unknown): boolean {
    return (
        isPlainRecord(value) &&
        typeof value.summary === 'string' &&
        value.summary !== '' &&
        typeof value.outlet === 'string' &&
        value.outlet !== '' &&
        typeof value.sourceId === 'string' &&
        value.sourceId !== '' &&
        (value.publishedAt === undefined ||
            typeof value.publishedAt === 'string')
    );
}

function isRemark(value: unknown): boolean {
    return (
        isPlainRecord(value) &&
        typeof value.speaker === 'string' &&
        typeof value.role === 'string' &&
        (value.event === null || typeof value.event === 'string') &&
        Array.isArray(value.items) &&
        value.items.length >= 1 &&
        value.items.every(isRemarkItem)
    );
}

/** 발언 요지는 선택 필드다. 있으면 기사 항목이 있는 인물만 담은 1건 이상의 배열이어야 한다. */
function isValidRemarks(remarks: unknown): boolean {
    if (remarks === undefined) return true;
    return (
        Array.isArray(remarks) && remarks.length >= 1 && remarks.every(isRemark)
    );
}

/** 금리 한 줄(`SnapshotRate`). */
function isRate(value: unknown): boolean {
    return (
        isPlainRecord(value) &&
        typeof value.asOf === 'string' &&
        isFiniteNumber(value.value) &&
        isNumberOrNull(value.previous)
    );
}

/** 국채 곡선 양끝은 선택 필드다: 없거나 기준일과 네 값(숫자 또는 `null`)이 있어야 한다. */
function isValidTreasuryCurve(value: unknown): boolean {
    return (
        value === undefined ||
        (isPlainRecord(value) &&
            typeof value.asOf === 'string' &&
            isNumberOrNull(value.month3) &&
            isNumberOrNull(value.year30) &&
            isNumberOrNull(value.prevMonth3) &&
            isNumberOrNull(value.prevYear30))
    );
}

/** 실질금리·기대인플레이션은 선택 필드다: 없거나 두 줄이 각각 `null`이거나 금리 한 줄이어야 한다. */
function isValidInflationLinked(value: unknown): boolean {
    return (
        value === undefined ||
        (isPlainRecord(value) &&
            (value.real10 === null || isRate(value.real10)) &&
            (value.breakeven10 === null || isRate(value.breakeven10)))
    );
}

/** 옵션 만기 표시는 선택 필드다: 없거나 월물·분기 중 하나여야 한다. */
function isValidOptionExpiry(value: unknown): boolean {
    return value === undefined || isOptionExpiryKind(value);
}

/** VIX 기간구조는 선택 필드다: 없거나 화면이 그리는 시세 줄(심볼·이름·가격·등락률)이어야 한다. */
function isValidVolatilityTerm(value: unknown): boolean {
    return (
        value === undefined ||
        (Array.isArray(value) &&
            value.every(
                row =>
                    isPlainRecord(row) &&
                    typeof row.symbol === 'string' &&
                    typeof row.nameKo === 'string' &&
                    isFiniteNumber(row.price) &&
                    isFiniteNumber(row.changePct)
            ))
    );
}

function hasValidCloseOutcomes(value: Record<string, unknown>): boolean {
    if (value.schemaVersion !== 3) return true;
    return (
        isValidVolatilityTerm(value.volatilityTerm) &&
        isValidEarningOutcomes(value.todayEarnings) &&
        isValidRemarks(value.remarks) &&
        isValidTreasuryCurve(value.treasuryCurve) &&
        isValidInflationLinked(value.inflationLinked) &&
        isOptionalKrQuoteRows(value.stockMoves)
    );
}

/** v3의 시장 기대. 없음(`null`)이거나, 화면이 그대로 그리는 줄들이 모양을 갖춰야 한다(깨진 줄은 `NaN%`로 보인다). */
function hasValidExpectations(value: Record<string, unknown>): boolean {
    if (value.schemaVersion !== 3) return true;
    return isValidExpectations(value.expectations);
}

/** v1·v2·v3를 모두 읽는다. v1에는 `vsPrevSameTimePct`가 없어 그 검사는 값이 있을 때만 의미가 있다. */
function isSnapshot(value: unknown): value is UsCloseSnapshot {
    return (
        isPlainRecord(value) &&
        (value.schemaVersion === 1 ||
            value.schemaVersion === 2 ||
            value.schemaVersion === 3) &&
        hasValidExpectations(value) &&
        hasValidActiveIssues(value) &&
        hasValidCloseOutcomes(value) &&
        value.market === 'us' &&
        value.kind === 'close' &&
        typeof value.sessionDate === 'string' &&
        Array.isArray(value.indices) &&
        Array.isArray(value.sectors) &&
        Array.isArray(value.assets) &&
        Array.isArray(value.releasedToday) &&
        Array.isArray(value.news) &&
        isStringArray(value.missing) &&
        isPlainRecord(value.nextSession) &&
        isValidOptionExpiry(value.nextSession.optionExpiry) &&
        hasValidSameTimeValues(value.indices) &&
        hasValidSameTimeValues(value.sectors) &&
        hasValidSameTimeValues(value.assets)
    );
}

export function parseSnapshot(raw: unknown, slug: string): UsCloseSnapshot {
    if (!isSnapshot(raw)) throw new MarketArticleRowError(slug, 'data');
    return raw;
}

/** 오늘 일정(`today`)은 표 세 줄이 배열이어야 화면이 그린다. 안쪽 필드는 쓰기 경로 하나가 같은 타입으로 만든다. */
function isTodaySchedule(value: unknown): boolean {
    return (
        isPlainRecord(value) &&
        typeof value.date === 'string' &&
        Array.isArray(value.economic) &&
        Array.isArray(value.earnings) &&
        Array.isArray(value.exDividends) &&
        isValidOptionExpiry(value.optionExpiry)
    );
}

function isPreviousClose(value: unknown): boolean {
    return (
        value === null ||
        (isPlainRecord(value) &&
            typeof value.sessionDate === 'string' &&
            typeof value.title === 'string' &&
            typeof value.path === 'string')
    );
}

/** 프리마켓 특징 종목은 선택 필드다. 있으면 표가 그리는 값(심볼·이름·가격·등락률)이 맞아야 한다. */
function isValidPremarketMovers(movers: unknown): boolean {
    if (movers === undefined) return true;
    return (
        Array.isArray(movers) &&
        movers.length >= 1 &&
        movers.every(
            row =>
                isPlainRecord(row) &&
                typeof row.symbol === 'string' &&
                typeof row.nameKo === 'string' &&
                isFiniteNumber(row.price) &&
                isFiniteNumber(row.changePct)
        )
    );
}

function isPreopenSnapshot(value: unknown): value is UsPreopenSnapshot {
    return (
        isPlainRecord(value) &&
        value.schemaVersion === 1 &&
        value.market === 'us' &&
        value.kind === 'preopen' &&
        typeof value.sessionDate === 'string' &&
        Array.isArray(value.futures) &&
        hasValidSameTimeValues(value.futures) &&
        isTodaySchedule(value.today) &&
        isPreviousClose(value.previousClose) &&
        isValidExpectations(value.expectations) &&
        isValidActiveIssues(value.activeIssues) &&
        isValidPremarketMovers(value.premarketMovers) &&
        isValidEarningOutcomes(value.overnightEarnings) &&
        isValidRemarks(value.remarks) &&
        Array.isArray(value.news) &&
        isStringArray(value.missing)
    );
}

/** 장 시작 전 글(`kind: 'preopen'`)의 `data`. 모양이 틀리면 던진다(`parseSnapshot`과 같은 이유). */
export function parsePreopenSnapshot(
    raw: unknown,
    slug: string
): UsPreopenSnapshot {
    if (!isPreopenSnapshot(raw)) throw new MarketArticleRowError(slug, 'data');
    return raw;
}

/**
 * 한국 스냅샷의 시세 한 줄. 미국 스냅샷은 최상위만 검사하지만 한국 글은 새 경로라 행의 필드(심볼·이름·값)까지 본다 — 깨진 행이
 * `NaN%`로 그려지느니 읽을 때 던진다.
 */
function isKrQuoteRow(value: unknown): boolean {
    return (
        isPlainRecord(value) &&
        typeof value.symbol === 'string' &&
        typeof value.nameKo === 'string' &&
        isFiniteNumber(value.price) &&
        isFiniteNumber(value.changePct) &&
        (value.asOf === null || typeof value.asOf === 'string')
    );
}

function isKrQuoteRows(value: unknown): boolean {
    return Array.isArray(value) && value.every(isKrQuoteRow);
}

/** 선택 필드: 없거나(옛 행·못 읽은 날) 모양이 맞는 배열이어야 한다. */
function isKrInvestorFlowRows(value: unknown): boolean {
    return (
        value === undefined ||
        (Array.isArray(value) &&
            value.every(
                row =>
                    isPlainRecord(row) &&
                    (row.market === 'kospi' || row.market === 'kosdaq') &&
                    typeof row.sessionDate === 'string' &&
                    isFiniteNumber(row.foreignNet) &&
                    isFiniteNumber(row.institutionNet) &&
                    isFiniteNumber(row.individualNet)
            ))
    );
}

function isOptionalKrQuoteRows(value: unknown): boolean {
    return value === undefined || isKrQuoteRows(value);
}

function isKrCalendarRow(value: unknown): boolean {
    return (
        isPlainRecord(value) &&
        typeof value.date === 'string' &&
        typeof value.event === 'string' &&
        typeof value.nameKo === 'string' &&
        typeof value.impact === 'string' &&
        isNumberOrNull(value.actual) &&
        isNumberOrNull(value.estimate) &&
        isNumberOrNull(value.previous)
    );
}

function isKrSchedule(value: unknown): boolean {
    return (
        isPlainRecord(value) &&
        typeof value.date === 'string' &&
        Array.isArray(value.economic) &&
        value.economic.every(isKrCalendarRow) &&
        isValidOptionExpiry(value.optionExpiry)
    );
}

function isUsOvernight(value: unknown): boolean {
    return (
        value === null ||
        (isPlainRecord(value) &&
            typeof value.sessionDate === 'string' &&
            typeof value.title === 'string' &&
            (typeof value.path === 'string' || value.path === null) &&
            isKrQuoteRows(value.rows) &&
            isOptionalKrQuoteRows(value.assets) &&
            (value.treasury10y === undefined || isRate(value.treasury10y)))
    );
}

/** 국고채는 선택 필드다: 없거나 기준일과 네 값(숫자 또는 `null`)이 있어야 한다. */
function isValidKrTreasury(value: unknown): boolean {
    return (
        value === undefined ||
        (isPlainRecord(value) &&
            typeof value.asOf === 'string' &&
            isNumberOrNull(value.year3) &&
            isNumberOrNull(value.year10) &&
            isNumberOrNull(value.prevYear3) &&
            isNumberOrNull(value.prevYear10))
    );
}

function isKrEarningFigure(value: unknown): boolean {
    return (
        value === null ||
        (isPlainRecord(value) &&
            isNumberOrNull(value.value) &&
            isNumberOrNull(value.yoyPct) &&
            (value.yoyTurn === null ||
                (typeof value.yoyTurn === 'string' &&
                    (KR_EARNING_TURNS as readonly string[]).includes(
                        value.yoyTurn
                    ))))
    );
}

function isKrProvisionalEarning(value: unknown): boolean {
    return (
        isPlainRecord(value) &&
        typeof value.symbol === 'string' &&
        typeof value.nameKo === 'string' &&
        value.nameKo !== '' &&
        typeof value.rceptNo === 'string' &&
        typeof value.rceptDate === 'string' &&
        (value.basis === 'consolidated' || value.basis === 'separate') &&
        (value.periodLabel === null || typeof value.periodLabel === 'string') &&
        isKrEarningFigure(value.revenue) &&
        isKrEarningFigure(value.operatingIncome) &&
        isKrEarningFigure(value.netIncome) &&
        (value.sessionChangePct === undefined ||
            isFiniteNumber(value.sessionChangePct))
    );
}

/** 잠정 실적은 선택 필드다: 없으면 유효, 있으면 비지 않은 배열이고 모든 행이 모양을 갖춰야 한다. */
function isValidProvisionalEarnings(value: unknown): boolean {
    if (value === undefined) return true;
    return (
        Array.isArray(value) &&
        value.length >= 1 &&
        value.every(isKrProvisionalEarning)
    );
}

function isKrCloseSnapshot(value: unknown): value is KrCloseSnapshot {
    return (
        isPlainRecord(value) &&
        value.schemaVersion === 1 &&
        value.market === 'kr' &&
        value.kind === 'close' &&
        typeof value.sessionDate === 'string' &&
        isKrQuoteRows(value.indices) &&
        isKrQuoteRows(value.fx) &&
        isKrQuoteRows(value.sectors) &&
        isUsOvernight(value.usOvernight) &&
        isKrInvestorFlowRows(value.investorFlows) &&
        isOptionalKrQuoteRows(value.futures) &&
        isValidRemarks(value.remarks) &&
        isValidProvisionalEarnings(value.provisionalEarnings) &&
        isOptionalKrQuoteRows(value.asiaIndices) &&
        isOptionalKrQuoteRows(value.stockMoves) &&
        isValidKrTreasury(value.krTreasury) &&
        Array.isArray(value.releasedToday) &&
        value.releasedToday.every(isKrCalendarRow) &&
        isKrSchedule(value.nextSession) &&
        Array.isArray(value.news) &&
        isStringArray(value.missing)
    );
}

/** 한국 장 마감 글(`market: 'kr'`, `kind: 'close'`)의 `data`. 모양이 틀리면 던진다. */
export function parseKrCloseSnapshot(
    raw: unknown,
    slug: string
): KrCloseSnapshot {
    if (!isKrCloseSnapshot(raw)) throw new MarketArticleRowError(slug, 'data');
    return raw;
}

function isKrPreopenSnapshot(value: unknown): value is KrPreopenSnapshot {
    return (
        isPlainRecord(value) &&
        value.schemaVersion === 1 &&
        value.market === 'kr' &&
        value.kind === 'preopen' &&
        typeof value.sessionDate === 'string' &&
        isKrQuoteRows(value.fx) &&
        isUsOvernight(value.usOvernight) &&
        isKrInvestorFlowRows(value.investorFlows) &&
        isOptionalKrQuoteRows(value.futures) &&
        isValidRemarks(value.remarks) &&
        isValidProvisionalEarnings(value.provisionalEarnings) &&
        isKrSchedule(value.today) &&
        isPreviousClose(value.previousClose) &&
        Array.isArray(value.news) &&
        isStringArray(value.missing)
    );
}

/** 한국 장 시작 전 글(`market: 'kr'`, `kind: 'preopen'`)의 `data`. 모양이 틀리면 던진다. */
export function parseKrPreopenSnapshot(
    raw: unknown,
    slug: string
): KrPreopenSnapshot {
    if (!isKrPreopenSnapshot(raw))
        throw new MarketArticleRowError(slug, 'data');
    return raw;
}

/** 서술이 없는 행(`data_only`, `failed`)은 `null`이다. */
export function parseNarrative(
    raw: unknown,
    slug: string
): MarketArticleNarrative | null {
    if (raw === null) return null;
    if (
        !isPlainRecord(raw) ||
        typeof raw.summary !== 'string' ||
        !Array.isArray(raw.paragraphs) ||
        !raw.paragraphs.every(isParagraph)
    )
        throw new MarketArticleRowError(slug, 'narrative');
    return { summary: raw.summary, paragraphs: raw.paragraphs };
}

export function parseSources(
    raw: unknown,
    slug: string
): MarketArticleSource[] {
    if (!Array.isArray(raw) || !raw.every(isSource))
        throw new MarketArticleRowError(slug, 'sources');
    return raw;
}

function isAttempt(
    value: unknown
): value is MarketArticleVerification['attempts'][number] {
    return (
        isPlainRecord(value) &&
        (value.check === null || isPlainRecord(value.check)) &&
        (value.review === null || isPlainRecord(value.review))
    );
}

function isSeoRecord(value: unknown): value is MarketArticleSeoRecord {
    return (
        isPlainRecord(value) &&
        typeof value.indexable === 'boolean' &&
        isStringArray(value.reasons) &&
        (value.similarity === null || typeof value.similarity === 'number')
    );
}

function isPromptVersions(
    value: unknown
): value is NonNullable<MarketArticleVerification['promptVersions']> {
    return (
        isPlainRecord(value) &&
        typeof value.write === 'string' &&
        typeof value.review === 'string'
    );
}

function isTrimmed(
    value: unknown
): value is NonNullable<MarketArticleVerification['trimmed']> {
    return (
        isPlainRecord(value) &&
        typeof value.attempt === 'number' &&
        isStringArray(value.removed)
    );
}

/**
 * 운영 기록이라 화면이 읽지 않는다. 시도 목록은 배열이면 통과하고(빈 객체 `{}`는 시도 없음), SEO 기록과
 * 알림 표식은 모양이 맞을 때만 싣는다.
 */
export function parseVerification(
    raw: unknown,
    slug: string
): MarketArticleVerification {
    if (!isPlainRecord(raw))
        throw new MarketArticleRowError(slug, 'verification');
    const attempts = raw.attempts ?? [];
    if (!Array.isArray(attempts))
        throw new MarketArticleRowError(slug, 'verification');
    return {
        attempts: attempts.filter(isAttempt),
        ...(isSeoRecord(raw.seo) ? { seo: raw.seo } : {}),
        ...(isPromptVersions(raw.promptVersions)
            ? { promptVersions: raw.promptVersions }
            : {}),
        ...(isTrimmed(raw.trimmed) ? { trimmed: raw.trimmed } : {}),
        ...(typeof raw.alerted === 'boolean' ? { alerted: raw.alerted } : {}),
    };
}
