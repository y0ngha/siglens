import { TREND_EMA_PERIOD, type FearGreedLabel } from '@y0ngha/siglens-core';
import { reportSymbolLabel } from '@/entities/email-report/lib/reportSymbolLabel';
import {
    formatClose,
    formatDate,
    formatSignedPercent,
} from '@/entities/email-report/templates/emailFormat';
import { COLORS, FONT } from '@/entities/email-report/templates/emailTheme';
import { MARKET_EXPECTATIONS_PATH } from '@/entities/market-expectations/lib/expectationsPath';
import { marketIssuePath } from '@/entities/market-issue/lib/issuePaths';
import type { EmailMessage } from '@/shared/email/types';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import { brandName } from '@/shared/lib/brandName';
import { escapeHtml } from '@/shared/lib/escapeHtml';
import { kstDateKey } from '@/shared/lib/etTimeUtils';
import { formatPrefixedMoney } from '@/shared/lib/priceFormat';
import { formatAlertPrice } from '../lib/formatAlertPrice';
import {
    buildMailAlertFearGreedUrl,
    buildMailAlertHubUrl,
    buildMailAlertMarketWrapUrl,
    buildMailAlertSymbolFearGreedUrl,
    buildMailAlertSymbolUrl,
} from '../lib/mailAlertLinks';
import type {
    MailAlertChangeItem,
    MailAlertFearGreedItem,
    MailAlertFearGreedMarket,
    MailAlertMarketWrapItem,
    MailAlertMineItem,
    MailAlertPriceAlertItem,
    MailAlertSignalItem,
    MailAlertSymbolFearGreedItem,
    MailAlertVoidedPriceAlertItem,
    MarketWrapMailExpectation,
    MarketWrapMailRow,
    MarketWrapMailScheduleRow,
} from '../model';
import type {
    BuildMailAlertEmailInput,
    MailAlertEmailTranslator,
} from './mailAlertEmailTypes';

/**
 * HTML 본문 크기 상한(바이트). Gmail은 약 102KB를 넘는 메일을 잘라 "메시지 전체 보기"로 숨긴다. 담은 종목
 * 20줄과 신호별 8개 섹션(줄 10개씩)이 이 안에 드는지 테스트가 고정한다.
 */
export const MAIL_ALERT_EMAIL_MAX_HTML_BYTES = 100_000;

/** 연준이 움직이는 한 칸(bp). */
const BP_PER_STEP = 25;

/** 한 줄의 링크 달린 제목과 설명 줄들 — HTML과 평문이 같은 조각에서 나온다. */
interface Row {
    readonly title: string;
    readonly url: string | null;
    /** 설명 줄. 번역 조각을 코드에서 이어 붙이지 않으려고 줄마다 한 문장(키)이다(I18-14). */
    readonly details: readonly string[];
}

interface Block {
    readonly heading: string;
    readonly headingUrl: string | null;
    readonly rows: readonly Row[];
    /** 줄 수 상한으로 싣지 못한 종목이 있을 때의 한 줄. */
    readonly footnote: string | null;
    /** 각주 뒤에 이어지는 줄. 가격대 알림 섹션에서 "한 번 알리면 끝나요" 바로 뒤에 끝낸 알림 안내를 싣는다. */
    readonly closingRows?: readonly Row[];
    /**
     * 제목 줄 목록으로 담기지 않는 섹션(아침 시장 요약: 요약 문단, 표, 일정)의 본문. 있으면 `rows`·`footnote` 대신
     * 이 조각을 쓴다. `html`은 이미 이스케이프된 조각이다.
     */
    readonly body?: {
        readonly html: string;
        readonly text: readonly string[];
    };
}

/**
 * 종목 줄의 제목. 메일 리포트와 같은 `reportSymbolLabel`로 고른다: ko는 한글명, 다른 로케일은 영문 법인명,
 * 보이는 코드는 거래소 접미사를 뗀 표기(`005930`)다. 링크는 원문 심볼로 만든다(`signalRow`).
 *
 * 이름 조회가 없을 때만 신호 기록이 남긴 한글명(`item.name`)을 ko에서 쓴다 — 다른 로케일에 한글을 섞지 않는다.
 */
function signalTitle(
    item: Pick<MailAlertMineItem, 'name' | 'symbol'>,
    input: BuildMailAlertEmailInput
): string {
    const { locale } = input;
    const looked = input.symbolNames.get(item.symbol) ?? null;
    const names =
        looked ??
        (item.name === null || locale !== DEFAULT_LOCALE
            ? null
            : { name: '', koreanName: item.name });
    return reportSymbolLabel(item.symbol, names, locale).text;
}

/**
 * 문장 속에 들어가는 종목 표기(가격대 알림 줄). 종목 줄 제목과 같은 이름 원천·규칙이다. 이름 조회가 없으면
 * 접미사를 뗀 코드 하나다.
 */
function symbolText(symbol: string, input: BuildMailAlertEmailInput): string {
    return reportSymbolLabel(
        symbol,
        input.symbolNames.get(symbol) ?? null,
        input.locale
    ).text;
}

function signalRow(
    item: MailAlertSignalItem,
    input: BuildMailAlertEmailInput
): Row {
    return {
        title: signalTitle(item, input),
        url: buildMailAlertSymbolUrl(input.siteUrl, input.locale, item.symbol),
        details: [signalDetail(item, input)],
    };
}

function trendLabel(
    trend: 'bullish' | 'bearish' | 'neutral',
    t: MailAlertEmailTranslator
): string {
    switch (trend) {
        case 'bullish':
            return t('trendBullish');
        case 'bearish':
            return t('trendBearish');
        case 'neutral':
            return t('trendNeutral');
    }
}

/**
 * 달라진 점 한 줄의 문장과 근거 줄. 문장이 그 종가의 날짜와 종가를 직접 말하고(CS-18), 근거 줄은 무엇으로 읽었는지를
 * 적는다: 추세는 계산 기준, 가격대·진입 구간은 그 가격을 낸 AI 분석의 날짜다. 가격은 시장 표기 그대로 쓴다.
 * 말은 사실의 서술만 한다 — 이 변화로 무엇을 하라는 말도, 앞으로의 예상도 없다.
 */
function changeLines(
    item: MailAlertChangeItem,
    input: BuildMailAlertEmailInput
): string[] {
    const { t, locale } = input;
    const { change } = item;
    const date = formatDate(item.sessionDate, locale);
    const price = (value: number) => formatAlertPrice(value, item.market);
    const analysisDate = (analyzedAt: string) =>
        formatDate(kstDateKey(new Date(analyzedAt)), locale);
    switch (change.kind) {
        case 'trend': {
            const key = {
                bullish: 'changeTrendToBullish',
                bearish: 'changeTrendToBearish',
                neutral: 'changeTrendToNeutral',
            }[change.to];
            return [
                t(key, {
                    v0: date,
                    v1: trendLabel(change.from, t),
                    v2: trendLabel(change.to, t),
                }),
                // 일봉 두 종가를 읽은 판정이라 코어의 봉 수가 곧 일수다.
                t('changeTrendBasis', { v0: String(TREND_EMA_PERIOD) }),
            ];
        }
        case 'level': {
            const key = {
                support: {
                    down: 'changeSupportDown',
                    up: 'changeSupportUp',
                },
                resistance: {
                    up: 'changeResistanceUp',
                    down: 'changeResistanceDown',
                },
            }[change.side][change.direction];
            return [
                t(key, {
                    v0: date,
                    v1: [change.price, ...(change.alsoPrices ?? [])]
                        .map(price)
                        .join(', '),
                    v2: price(change.close),
                }),
                t(
                    change.side === 'support'
                        ? 'changeBasisSupport'
                        : 'changeBasisResistance',
                    { v0: analysisDate(change.analyzedAt) }
                ),
            ];
        }
        case 'plan_zone': {
            const key = {
                in_zone: 'changePlanInZone',
                above_zone: 'changePlanAbove',
                below_zone: 'changePlanBelow',
            }[change.position];
            return [
                t(key, {
                    v0: date,
                    v1: price(change.low),
                    v2: price(change.high),
                    v3: price(change.close),
                }),
                t('priceAlertBasisEntry', {
                    v0: analysisDate(change.analyzedAt),
                }),
            ];
        }
        case 'plan_stopped':
            return [
                t('changePlanStopped', {
                    v0: date,
                    v1: price(change.stop),
                    v2: price(change.close),
                }),
                t('priceAlertBasisInvalidation', {
                    v0: analysisDate(change.analyzedAt),
                }),
            ];
    }
}

function signalDetail(
    item: MailAlertSignalItem,
    input: BuildMailAlertEmailInput
): string {
    const { t, locale, signalLabel } = input;
    const session = t(item.market === 'us' ? 'sessionUs' : 'sessionKr', {
        v0: formatDate(item.sessionDate, locale),
    });
    const change =
        item.changePercent === null
            ? []
            : [t('change', { v0: formatSignedPercent(item.changePercent) })];
    // 라벨 사전에 없는 유형은 알림 대상(허브 유형)에서는 일어나지 않는다 — 카탈로그 테스트가 고정한다.
    return [
        signalLabel(item.signalType) ?? item.signalType,
        session,
        ...change,
    ].join(' | ');
}

/** "담은 종목" 섹션: 종목마다 한 줄 제목 아래에 그 종목의 줄들을 싣는다(플래너가 정한 순서 그대로). */
function mineRows(
    items: readonly MailAlertMineItem[],
    input: BuildMailAlertEmailInput
): Row[] {
    const groups = Map.groupBy(items, item => `${item.market}:${item.symbol}`);
    return [...groups.values()].map(group => {
        const first = group[0];
        const named = group.find(item => item.name !== null) ?? first;
        return {
            title: signalTitle(named, input),
            url: buildMailAlertSymbolUrl(
                input.siteUrl,
                input.locale,
                first.symbol
            ),
            // 같은 근거 줄(`기준: 12월 11일 AI 분석의 …`)이 한 종목에 되풀이되지 않게 첫 줄만 남긴다.
            details: [
                ...new Set(
                    group.flatMap(item =>
                        item.kind === 'signal'
                            ? [signalDetail(item, input)]
                            : changeLines(item, input)
                    )
                ),
            ],
        };
    });
}

function marketName(
    market: MailAlertFearGreedMarket,
    t: MailAlertEmailTranslator
): string {
    switch (market) {
        case 'us':
            return t('marketUs');
        case 'kr':
            return t('marketKr');
        case 'crypto':
            return t('marketCrypto');
    }
}

function zoneName(zone: FearGreedLabel, t: MailAlertEmailTranslator): string {
    switch (zone) {
        case 'EXTREME_FEAR':
            return t('zoneExtremeFear');
        case 'FEAR':
            return t('zoneFear');
        case 'NEUTRAL':
            return t('zoneNeutral');
        case 'GREED':
            return t('zoneGreed');
        case 'EXTREME_GREED':
            return t('zoneExtremeGreed');
    }
}

/**
 * 종목 공포 탐욕 줄. 시장 지수 줄과 같은 문장 모양이고 주어만 종목 이름이다(이름 원천과 규칙은 종목 줄 제목과
 * 같다). 링크는 그 종목의 공포 탐욕 탭으로 간다.
 */
function symbolFearGreedRow(
    item: MailAlertSymbolFearGreedItem,
    input: BuildMailAlertEmailInput
): Row {
    const { t, locale, siteUrl } = input;
    return {
        title: t('symbolFearGreedRow', {
            v0: symbolText(item.symbol, input),
            v1: zoneName(item.zone, t),
            v2: formatDate(item.date, locale),
            // 종목 화면이 보여 주는 정수 점수 그대로다(시장 지수 줄과 같은 이유로 경계는 붙이지 않는다).
            v3: String(Math.round(item.score)),
        }),
        url: buildMailAlertSymbolFearGreedUrl(siteUrl, locale, item.symbol),
        details: [t('viewFearGreed')],
    };
}

function fearGreedRow(
    item: MailAlertFearGreedItem,
    input: BuildMailAlertEmailInput
): Row {
    const { t, locale, siteUrl } = input;
    const zone = zoneName(item.zone, t);
    return {
        title: t('fearGreedRow', {
            v0: marketName(item.market, t),
            v1: zone,
            v2: formatDate(item.date, locale),
            // 허브가 보여 주는 정수 점수 그대로다. 경계(25점 미만·75점 이상)는 이 줄에 붙이지 않는다 — 반올림된 점수
            // 옆에 놓으면 "25점"이 "25점 미만"과 어긋나 보인다. 구간 경계는 링크한 공포 탐욕 지수 화면의 게이지가 보여 준다.
            v3: String(Math.round(item.score)),
        }),
        url: buildMailAlertFearGreedUrl(siteUrl, locale, item.market),
        details: [t('viewFearGreed')],
    };
}

/**
 * 가격대 알림 한 줄의 문장. 조건 종류와(구간이면) 코어가 판정한 종가의 위치(`zonePosition`)로 사실인 문장을
 * 고른다: 구간 안에서 마감했으면 "안에 들어왔어요", 구간을 건너뛰어 아래·위에서 마감했으면 "아래로 내려왔어요"·
 * "위로 올라왔어요". 종가와 그 세션 날짜를 문장이 직접 말한다(CS-18).
 */
function priceAlertSentence(
    item: MailAlertPriceAlertItem,
    input: BuildMailAlertEmailInput
): string {
    const { t, locale } = input;
    const price = (value: number) => formatAlertPrice(value, item.market);
    const common = {
        v0: symbolText(item.symbol, input),
        v1: formatDate(item.firedSession, locale),
        v2: price(item.firedClose),
    };
    const { condition } = item;
    if (condition.kind === 'enter_zone') {
        const zone = {
            ...common,
            v3: price(condition.low),
            v4: price(condition.high),
        };
        switch (item.zonePosition) {
            case 'below':
                return t('priceAlertZonePassedDown', zone);
            case 'above':
                return t('priceAlertZonePassedUp', zone);
            default:
                return t('priceAlertZoneInside', zone);
        }
    }
    const level = { ...common, v3: price(condition.level) };
    return condition.kind === 'close_below'
        ? t('priceAlertCloseBelow', level)
        : t('priceAlertCloseAbove', level);
}

/** "기준" 줄: 무엇을 보고 만든 알림인지. 분석 기준 알림은 그 분석 날짜를, 직접 말한 가격은 그 사실을 적는다. */
function priceAlertBasis(
    item: MailAlertPriceAlertItem,
    input: BuildMailAlertEmailInput
): string[] {
    const { t, locale } = input;
    if (item.basis === 'price_level') return [t('priceAlertBasisPrice')];
    // 분석 기준 알림은 분석 시각을 함께 저장한다. 없으면 날짜를 지어내지 않고 줄을 뺀다.
    if (item.analysisAt === null) return [];
    const analysisDate = formatDate(kstDateKey(item.analysisAt), locale);
    return [
        item.basis === 'analysis_entry_zone'
            ? t('priceAlertBasisEntry', { v0: analysisDate })
            : t('priceAlertBasisInvalidation', { v0: analysisDate }),
    ];
}

/** 가격 기준이 달라져 끝낸 알림을 알리는 줄. 설명 줄은 없다. */
function voidedPriceAlertRow(
    item: MailAlertVoidedPriceAlertItem,
    input: BuildMailAlertEmailInput
): Row {
    const { t, locale, siteUrl } = input;
    return {
        title: t('priceAlertVoided', { v0: symbolText(item.symbol, input) }),
        url: buildMailAlertSymbolUrl(siteUrl, locale, item.symbol),
        details: [],
    };
}

function priceAlertRow(
    item: MailAlertPriceAlertItem,
    input: BuildMailAlertEmailInput
): Row {
    const { t, locale, siteUrl } = input;
    return {
        title: priceAlertSentence(item, input),
        url: buildMailAlertSymbolUrl(siteUrl, locale, item.symbol),
        details: [
            ...priceAlertBasis(item, input),
            t('priceAlertCreated', {
                v0: formatDate(kstDateKey(item.createdAt), locale),
                v1: formatAlertPrice(item.referenceClose, item.market),
            }),
        ],
    };
}

/** 등락 글자의 색. 오른 쪽은 초록, 내린 쪽은 빨강이고 없거나 0이면 보조 색이다(부호는 글자에 있다). */
function changeColor(changePct: number | null): string {
    if (changePct === null || changePct === 0) return COLORS.muted;
    return changePct > 0 ? COLORS.bullish : COLORS.bearish;
}

function marketWrapRowLabel(
    key: MarketWrapMailRow['key'],
    t: MailAlertEmailTranslator
): string {
    switch (key) {
        case 'spx':
            return t('marketWrapRowSpx');
        case 'nasdaq':
            return t('marketWrapRowNasdaq');
        case 'dow':
            return t('marketWrapRowDow');
        case 'russell':
            return t('marketWrapRowRussell');
        case 'vix':
            return t('marketWrapRowVix');
        case 'us10y':
            return t('marketWrapRowUs10y');
        case 'gold':
            return t('marketWrapRowGold');
    }
}

/** 10년물은 금리(%)이고 나머지는 시세다. */
function marketWrapRowValue(
    row: MarketWrapMailRow,
    input: BuildMailAlertEmailInput
): string {
    if (row.key === 'us10y') return `${row.value.toFixed(2)}%`;
    // 금은 글의 표(`QuoteTable`)와 같은 `$3,671.40` 모양이다. 지수는 로케일별 숫자 표기를 따른다.
    if (row.key === 'gold') return formatPrefixedMoney(row.value, '$');
    return formatClose(row.value, input.locale);
}

function marketWrapScheduleText(
    row: MarketWrapMailScheduleRow,
    input: BuildMailAlertEmailInput
): string {
    const { t, locale } = input;
    // 첫 줄만 날짜가 빠져 보이던 문제(2026-12 QA)로 날짜를 항상 붙인다.
    const time = t('marketWrapScheduleDay', {
        v0: formatDate(row.kstDate, locale),
        v1: row.timeKst,
    });
    return t('marketWrapScheduleLine', { v0: time, v1: row.label });
}

/** 다음 FOMC에서 가장 높은 결과 이름. 인상·인하는 폭(bp)을 붙이고 동결은 폭이 없다. */
function marketWrapExpectationOutcome(
    expectation: MarketWrapMailExpectation,
    t: MailAlertEmailTranslator
): string {
    if (expectation.steps === 0) return t('marketWrapExpectationHold');
    const bp = Math.abs(expectation.steps) * BP_PER_STEP;
    if (expectation.steps > 0) {
        return expectation.over
            ? t('marketWrapExpectationHikeOver', { v0: bp })
            : t('marketWrapExpectationHike', { v0: bp });
    }
    return expectation.over
        ? t('marketWrapExpectationCutOver', { v0: bp })
        : t('marketWrapExpectationCut', { v0: bp });
}

/**
 * 시장 기대 한 줄(`다음 FOMC 동결 확률 80% (금리 선물)`). 출처는 줄 안에 밝히고, 예측시장은 "참가자 전망"이라 선물처럼
 * 가격에 반영됐다고 읽히지 않는다. 이 문장에는 "반영"이라는 말이 없다.
 */
function marketWrapExpectationLine(
    expectation: MarketWrapMailExpectation,
    t: MailAlertEmailTranslator
): string {
    return t('marketWrapExpectationLine', {
        v0: marketWrapExpectationOutcome(expectation, t),
        v1: expectation.pct,
        v2:
            expectation.sourceKind === 'futures'
                ? t('marketWrapExpectationFutures')
                : t('marketWrapExpectationPrediction'),
    });
}

/** 줄바꿈(`\n`)을 살려 한 문단으로 낸다. 줄마다 이스케이프하고 `<br />`로 잇는다. */
function multilineHtml(text: string): string {
    return text.split('\n').map(escapeHtml).join('<br />');
}

/** 실적·발언 블록의 한 묶음: `head`(인물 이름, 없으면 `null`) 아래 줄 하나. */
interface OutcomeGroup {
    head: string | null;
    line: string;
}

/**
 * 아침 시장 요약 섹션. 제목 줄은 글 제목(링크), 요약 문단(없으면 "표만 실었어요"), 지수·금리·금 표, 다음 거래일
 * 일정, 글 링크 순이다. 표의 등락률은 부호를 글자로 적고 색은 보조다.
 */
function marketWrapBlock(
    item: MailAlertMarketWrapItem,
    input: BuildMailAlertEmailInput
): Block {
    const { t, locale, siteUrl } = input;
    const url = buildMailAlertMarketWrapUrl(siteUrl, item.url);
    const session = t('sessionUs', {
        v0: formatDate(item.sessionDate, locale),
    });
    const summary = item.summary ?? t('marketWrapTableOnly');
    const tableRows = item.rows.map(row => ({
        label: marketWrapRowLabel(row.key, t),
        value: marketWrapRowValue(row, input),
        change:
            row.changePct === null ? null : formatSignedPercent(row.changePct),
        color: changeColor(row.changePct),
    }));
    const schedule = item.nextSession.map(row =>
        marketWrapScheduleText(row, input)
    );
    const readMore = t('marketWrapReadMore');
    // 시장 기대는 `/market/expectations`로 잇는다. 글 주소와 같은 UTM·한국어 경로 규칙을 쓴다.
    const expectationLine =
        item.expectation === null
            ? null
            : marketWrapExpectationLine(item.expectation, t);
    const expectationUrl = buildMailAlertMarketWrapUrl(
        siteUrl,
        MARKET_EXPECTATIONS_PATH
    );
    // 주요 이슈는 글에 박제된 공개 이슈의 페이지로 잇는다. 글 주소와 같은 UTM·한국어 경로 규칙을 쓴다.
    const issueLines = item.issues.map(issue => ({
        text: t('marketWrapIssueLine', { v0: issue.title }),
        url: buildMailAlertMarketWrapUrl(siteUrl, marketIssuePath(issue.slug)),
    }));
    // 그날 나온 실적·발언은 코드가 모은 값만 싣는다(모델 글이 아니다). 비어 있으면 블록 자체를 싣지 않는다.
    // 발언은 인물 줄 아래에 `<매체>: <요약>`으로 싣는다(기사를 전하는 줄이라 인물 이름이 요약과 겹쳐 반복되지 않는다).
    const earningsGroups: OutcomeGroup[] = item.earnings.map(row => ({
        head: null,
        line: t('marketWrapEarningsLine', { v0: row.label, v1: row.detail }),
    }));
    const remarkGroups: OutcomeGroup[] = item.remarks.map(row => ({
        head: row.speaker,
        line: t('marketWrapRemarkLine', { v0: row.outlet, v1: row.summary }),
    }));
    const outcomeHtml = (
        heading: string,
        groups: readonly OutcomeGroup[]
    ): string =>
        groups.length === 0
            ? ''
            : `<p style="font-size:13px;line-height:1.6;margin:0 0 12px;color:${COLORS.body};"><span style="font-weight:600;">${escapeHtml(heading)}</span><br />${groups
                  .flatMap(group => [
                      ...(group.head === null
                          ? []
                          : [
                                `<span style="color:${COLORS.heading};">${escapeHtml(group.head)}</span>`,
                            ]),
                      escapeHtml(group.line),
                  ])
                  .join('<br />')}</p>`;
    // 글 텍스트 파트는 블록마다 앞에 빈 줄을 두고, 마지막 블록 뒤에도 한 줄 비워 아래 지수 목록과 이어지지 않게 한다.
    const outcomeText = (
        heading: string,
        groups: readonly OutcomeGroup[]
    ): string[] =>
        groups.length === 0
            ? []
            : [
                  '',
                  heading,
                  ...groups.flatMap(group => [
                      ...(group.head === null ? [] : [group.head]),
                      `- ${group.line}`,
                  ]),
              ];
    const outcomeTextLines = [
        ...outcomeText(t('marketWrapEarningsHeading'), earningsGroups),
        ...outcomeText(t('marketWrapRemarksHeading'), remarkGroups),
    ];
    const cell = 'padding:4px 0;font-size:14px;line-height:1.5;';
    const tableHtml =
        tableRows.length === 0
            ? ''
            : `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 12px;">
${tableRows
    .map(
        row =>
            `    <tr><td style="${cell}color:${COLORS.body};">${escapeHtml(row.label)}</td><td align="right" style="${cell}color:${COLORS.heading};font-weight:600;">${escapeHtml(row.value)}</td><td align="right" style="${cell}color:${row.color};width:72px;">${row.change === null ? '' : escapeHtml(row.change)}</td></tr>`
    )
    .join('\n')}
  </table>`;
    const scheduleHtml =
        schedule.length === 0
            ? ''
            : `<p style="font-size:13px;line-height:1.6;margin:0 0 12px;color:${COLORS.muted};"><span style="color:${COLORS.body};font-weight:600;">${escapeHtml(t('marketWrapSchedule'))}</span><br />${schedule.map(escapeHtml).join('<br />')}</p>`;
    const expectationHtml =
        expectationLine === null
            ? ''
            : `<p style="font-size:13px;line-height:1.6;margin:0 0 12px;">${linked(expectationLine, expectationUrl, `color:${COLORS.link};`)}</p>`;
    const issuesHtml =
        issueLines.length === 0
            ? ''
            : `<p style="font-size:13px;line-height:1.6;margin:0 0 12px;">${issueLines.map(line => linked(line.text, line.url, `color:${COLORS.link};`)).join('<br />')}</p>`;
    const html = [
        `<p style="font-size:13px;color:${COLORS.muted};margin:0 0 4px;">${escapeHtml(session)}</p>`,
        `<p style="font-size:15px;line-height:1.5;margin:0 0 8px;">${linked(item.title, url, `color:${COLORS.link};font-weight:600;text-decoration:none;`)}</p>`,
        `<p style="font-size:14px;line-height:1.7;margin:0 0 12px;color:${COLORS.body};">${multilineHtml(summary)}</p>`,
        outcomeHtml(t('marketWrapEarningsHeading'), earningsGroups),
        outcomeHtml(t('marketWrapRemarksHeading'), remarkGroups),
        tableHtml,
        expectationHtml,
        issuesHtml,
        scheduleHtml,
        `<p style="font-size:13px;margin:0;">${linked(readMore, url, `color:${COLORS.link};`)}</p>`,
    ]
        .filter(part => part !== '')
        .join('\n  ');
    const text = [
        session,
        item.title,
        ...summary.split('\n'),
        ...(outcomeTextLines.length === 0 ? [] : [...outcomeTextLines, '']),
        ...tableRows.map(
            row =>
                `- ${row.label} ${row.value}${row.change === null ? '' : ` (${row.change})`}`
        ),
        ...(expectationLine === null
            ? []
            : [`${expectationLine}: ${expectationUrl}`]),
        ...issueLines.map(line => `${line.text}: ${line.url}`),
        ...(schedule.length === 0
            ? []
            : [t('marketWrapSchedule'), ...schedule.map(line => `- ${line}`)]),
        `${readMore}: ${url}`,
    ];
    return {
        heading: t('sectionMarketWrap'),
        headingUrl: null,
        rows: [],
        footnote: null,
        body: { html, text },
    };
}

function blocksOf(input: BuildMailAlertEmailInput): Block[] {
    const { t, locale, siteUrl, signalLabel } = input;
    const {
        marketWrap,
        priceAlerts,
        voidedPriceAlerts,
        fearGreed,
        symbolFearGreed,
        mine,
        hubs,
    } = input.plan.sections;
    return [
        ...marketWrap.map(item => marketWrapBlock(item, input)),
        ...(priceAlerts.length === 0 && voidedPriceAlerts.length === 0
            ? []
            : [
                  {
                      heading: t('sectionPriceAlert'),
                      headingUrl: null,
                      rows: priceAlerts.map(item => priceAlertRow(item, input)),
                      // 섹션 전체에 해당하는 문장이라 충족한 줄들 바로 뒤에 한 번만 싣는다.
                      footnote:
                          priceAlerts.length === 0
                              ? null
                              : t('priceAlertOneShot'),
                      closingRows: voidedPriceAlerts.map(item =>
                          voidedPriceAlertRow(item, input)
                      ),
                  },
              ]),
        ...(fearGreed.length === 0 && symbolFearGreed.length === 0
            ? []
            : [
                  {
                      heading: t('sectionFearGreed'),
                      headingUrl: null,
                      // 시장 지수 줄 뒤에 종목 줄을 싣는다.
                      rows: [
                          ...fearGreed.map(item => fearGreedRow(item, input)),
                          ...symbolFearGreed.map(item =>
                              symbolFearGreedRow(item, input)
                          ),
                      ],
                      footnote: null,
                  },
              ]),
        ...(mine.length === 0
            ? []
            : [
                  {
                      heading: t('sectionMine'),
                      headingUrl: null,
                      rows: mineRows(mine, input),
                      footnote: null,
                  },
              ]),
        ...hubs.map(section => {
            const label = signalLabel(section.signalType) ?? section.signalType;
            return {
                heading: t('sectionHub', { v0: label }),
                headingUrl: buildMailAlertHubUrl(
                    siteUrl,
                    locale,
                    section.signalType
                ),
                rows: section.items.map(item => signalRow(item, input)),
                footnote:
                    section.moreCount > 0
                        ? t('moreRows', { v0: String(section.moreCount) })
                        : null,
            };
        }),
    ];
}

function linked(text: string, url: string | null, style: string): string {
    return url === null
        ? escapeHtml(text)
        : `<a href="${escapeHtml(url)}" style="${style}">${escapeHtml(text)}</a>`;
}

function rowHtml(row: Row): string {
    return `<p style="font-size:14px;line-height:1.6;margin:0 0 12px;color:${COLORS.body};">${linked(row.title, row.url, `color:${COLORS.link};font-weight:600;text-decoration:none;`)}${row.details.length === 0 ? '' : `<br /><span style="font-size:13px;color:${COLORS.muted};">${row.details.map(escapeHtml).join('<br />')}</span>`}</p>`;
}

function blockHtml(block: Block): string {
    const heading = linked(
        block.heading,
        block.headingUrl,
        `color:${COLORS.heading};text-decoration:none;`
    );
    return `<div style="background:${COLORS.card};border-radius:12px;padding:20px 24px;margin:0 0 16px;">
  <h2 style="font-size:16px;margin:0 0 12px;color:${COLORS.heading};">${heading}</h2>
  ${block.body === undefined ? block.rows.map(rowHtml).join('\n  ') : block.body.html}
  ${block.footnote === null ? '' : `<p style="font-size:13px;color:${COLORS.muted};margin:${(block.closingRows ?? []).length > 0 ? '0 0 12px' : '0'};">${escapeHtml(block.footnote)}</p>`}
  ${(block.closingRows ?? []).map(rowHtml).join('\n  ')}
</div>`;
}

function blockText(block: Block): string[] {
    if (block.body !== undefined) {
        return [`[${block.heading}]`, ...block.body.text, ''];
    }
    return [
        `[${block.heading}]`,
        ...block.rows.flatMap(row => [
            `- ${row.title}`,
            ...row.details.map(detail => `  ${detail}`),
            ...(row.url === null ? [] : [`  ${row.url}`]),
        ]),
        ...(block.footnote === null ? [] : [block.footnote]),
        ...(block.closingRows ?? []).flatMap(row => [
            `- ${row.title}`,
            ...row.details.map(detail => `  ${detail}`),
            ...(row.url === null ? [] : [`  ${row.url}`]),
        ]),
        '',
    ];
}

/** 시장 요약만 실린 메일인가(제목과 머리말이 "새로 잡힌 변화"가 아니라 요약을 말한다). */
function isMarketWrapOnly(input: BuildMailAlertEmailInput): boolean {
    const { plan } = input;
    return (
        plan.sections.marketWrap.length > 0 &&
        plan.itemKeys.length === plan.sections.marketWrap.length
    );
}

/**
 * 제목. 시장 요약만 실린 메일은 "새로 잡힌 변화 N건"이 맞지 않으므로 요약 제목을 쓰고, 다른 항목이 함께 실리면 그
 * 항목들의 건수만 센다(시장 요약은 "새로 잡힌 변화"가 아니다).
 */
function subjectOf(input: BuildMailAlertEmailInput, brand: string): string {
    const { t, locale, plan } = input;
    const changes = plan.itemKeys.length - plan.sections.marketWrap.length;
    const [wrap] = plan.sections.marketWrap;
    if (changes === 0 && wrap !== undefined) {
        // 마감한 세션의 날짜를 적는다. 보낸 날(KST)은 글의 마감일보다 하루 뒤다.
        return t('subjectMarketWrap', {
            v0: brand,
            v1: formatDate(wrap.sessionDate, locale),
        });
    }
    const date = formatDate(input.alertDate, locale);
    return t('subject', {
        v0: brand,
        v1: date,
        // 숫자 그대로 넘긴다 — en은 ICU 복수형(`one`/`other`)으로 고른다.
        v2: changes,
    });
}

/**
 * 머리 문장. 시장 요약만 실린 메일은 본문에 실제로 있는 것만 말한다: 모든 요약에 지수 표와 시장 기대 줄이 함께 있을 때만
 * "지수와 시장 기대"라고 쓰고, 아니면 약속 없이 정리했다고만 쓴다(한때 본문에 없는 "다음 일정"을 약속했다).
 */
function introOf(
    input: BuildMailAlertEmailInput,
    marketWrapOnly: boolean
): string {
    const { t, plan } = input;
    if (!marketWrapOnly) return t('intro');
    const wraps = plan.sections.marketWrap;
    const hasIndicesAndExpectation = wraps.every(
        item => item.rows.length > 0 && item.expectation !== null
    );
    return t(
        hasIndicesAndExpectation
            ? 'introMarketWrapWithExpectation'
            : 'introMarketWrap'
    );
}

/**
 * 알림 메일 한 통. 본문의 문자열은 전부 이스케이프한다(종목명은 외부에서 온 값이다).
 *
 * 순서는 아침 시장 요약 → 가격대 알림(사용자가 직접 요청한 것) → 공포·탐욕(시장 지수, 종목) → 담은 종목에서 달라진 점 → 신호별 새 종목. 홍보 문구는 싣지 않는다 — 신청한 사람이 요청한
 * 사실만 담는 메일이라야 광고성 정보로 보지 않는다(가입 권유는 신청 직후 화면에만 둔다). 투자 면책 고지와
 * 설정·수신거부 링크를 끝에 두고, `List-Unsubscribe`(+ `-Post`, RFC 8058)로 메일 앱의 원클릭 수신거부를 연다.
 */
export function buildMailAlertEmail(
    input: BuildMailAlertEmailInput
): EmailMessage & { idempotencyKey: string } {
    const { t, locale } = input;
    const brand = brandName(locale);
    const blocks = blocksOf(input);
    const marketWrapOnly = isMarketWrapOnly(input);
    const heading = t(marketWrapOnly ? 'headingMarketWrap' : 'heading');
    const intro = introOf(input, marketWrapOnly);
    const reason = t('reason', { v0: brand });

    const html = `<!doctype html><html lang="${locale}"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head><body style="font-family:${FONT};background:${COLORS.page};color:${COLORS.body};padding:24px 12px;margin:0;">
<div style="max-width:600px;margin:0 auto;">
  <div style="padding:8px 8px 20px;">
    <p style="font-size:13px;color:${COLORS.muted};margin:0 0 4px;">${escapeHtml(brand)}</p>
    <h1 style="font-size:22px;margin:0 0 8px;color:${COLORS.heading};">${escapeHtml(heading)}</h1>
    <p style="font-size:14px;color:${COLORS.body};margin:0;">${escapeHtml(intro)}</p>
  </div>
  ${blocks.map(blockHtml).join('\n  ')}
  <div style="padding:16px 8px;border-top:1px solid ${COLORS.rule};">
    <p style="font-size:12px;line-height:1.6;color:${COLORS.muted};margin:0 0 8px;">${escapeHtml(input.disclaimer)}</p>
    <p style="font-size:12px;line-height:1.6;color:${COLORS.faint};margin:0;">${escapeHtml(reason)} <a href="${escapeHtml(input.manageUrl)}" style="color:${COLORS.link};">${escapeHtml(t('manage'))}</a> | <a href="${escapeHtml(input.unsubscribePageUrl)}" style="color:${COLORS.link};">${escapeHtml(t('unsubscribe'))}</a></p>
  </div>
</div></body></html>`;

    const text = [
        heading,
        intro,
        '',
        ...blocks.flatMap(blockText),
        '---',
        input.disclaimer,
        reason,
        `${t('manage')}: ${input.manageUrl}`,
        `${t('unsubscribe')}: ${input.unsubscribePageUrl}`,
    ].join('\n');

    return {
        to: input.to,
        subject: subjectOf(input, brand),
        html,
        text,
        headers: {
            'List-Unsubscribe': `<${input.unsubscribeApiUrl}>`,
            'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        },
        idempotencyKey: input.idempotencyKey,
    };
}
