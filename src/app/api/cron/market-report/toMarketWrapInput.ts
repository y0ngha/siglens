import type {
    MarketWrapInput,
    MarketWrapRow,
    MarketWrapScheduleItem,
    MarketWrapSectorFlow,
    SectorGroupDef,
} from '@y0ngha/siglens-core';
import type { OptionExpiryMarket } from '@/entities/market-article/lib/optionExpiry';
import {
    VIX_3M_SYMBOL,
    VIX_INDEX_SYMBOL,
    usablePrice,
    vixGap,
    type VixGap,
} from '@/entities/market-article/lib/volatilityTerm';
import type {
    CalendarRow,
    OptionExpiryKind,
    QuoteRow,
    SnapshotInflationLinked,
    SnapshotRate,
    SnapshotTreasury,
    SnapshotTreasuryCurve,
    UsCloseSnapshot,
} from '@/entities/market-article/model';
import { SECTOR_GROUPS } from '@/shared/config/dashboard-tickers';
import { ARTICLE_INDEX_LABELS } from '@/shared/config/marketArticle';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import { roundTo2Decimals } from '@/shared/lib/roundTo2Decimals';
import {
    calendarCurrencyOf,
    formatCalendarValue,
    isRewrittenCalendarUnit,
} from '@/widgets/economy/utils/calendarValueParts';
import { articleAssetLabel } from './macroAssets';
import { toWrapActiveIssues } from './toWrapActiveIssues';
import { toWrapExpectations } from './toWrapExpectations';
import { toWrapEarnings, toWrapRemarks } from './toWrapOutcomes';

export function formatLevel(value: number): string {
    return value.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

/** `+0.16%` / `-0.21%` / `0.00%`. 표에 보이는 모양 그대로 모델이 옮겨 쓴다. */
export function formatSignedPct(value: number): string {
    const rounded = roundTo2Decimals(value);
    const sign = rounded > 0 ? '+' : '';
    return `${sign}${rounded.toFixed(2)}%`;
}

/*
 * 이 파일의 한국어(`dateLabelOf`·`TIMING_LABEL`·`예상 주당순이익` 등)는 화면 문구가 아니라 core 글 생성 모델이 읽는
 * 입력이다. 모델에게 가는 텍스트라 i18n 카탈로그 대상이 아니다(I18N.md: AI 프롬프트·모델 입력).
 */

/** `2026-12-09` → `12월 9일`. */
export function dateLabelOf(date: string): string {
    const [, month, day] = date.split('-');
    return `${Number(month)}월 ${Number(day)}일`;
}

/**
 * 전 거래일 같은 시각 대비 값이 있으면 모델이 옮겨 쓸 문장으로 싣는다(v2 스냅샷). 모델은 계산하지 않고 이 문자열을 인용한다.
 * 문구는 화면 열 제목(`views.market-daily.colVsSameTime`)과 같은 말로 맞춘다 — 한쪽만 바꾸면 글과 표가 어긋난다.
 * 라벨은 새 자산이면 표와 같은 이름(`articleAssetLabel`), 아니면 저장된 이름이다.
 */
function quoteRow(row: QuoteRow): MarketWrapRow {
    return {
        label: articleAssetLabel(row.symbol) ?? row.nameKo,
        value: formatLevel(row.price),
        changePct: formatSignedPct(row.changePct),
        note:
            row.vsPrevSameTimePct === undefined
                ? null
                : `전 거래일 같은 시각 대비 ${formatSignedPct(row.vsPrevSameTimePct)}`,
    };
}

function indexRow(row: QuoteRow): MarketWrapRow {
    return {
        ...quoteRow(row),
        label: ARTICLE_INDEX_LABELS[row.symbol] ?? row.nameKo,
    };
}

/**
 * 섹터 행은 ETF 가격(43.72)을 싣지 않는다. 모델이 그 숫자를 지수 수준처럼 글에 옮겨 쓴다. core `MarketWrapRow.value`는
 * 필수 문자열이라 비울 수 없어, 부호 있는 등락률을 값 자리에 두고 `changePct`는 null로 둔다(렌더는 `- 라벨: 값`).
 */
function sectorRow(row: QuoteRow): MarketWrapRow {
    return {
        label: row.nameKo,
        value: formatSignedPct(row.changePct),
        changePct: null,
        note: null,
    };
}

/** 대형주 종가의 통화 표기: 미국은 소수 둘째 자리 `달러`, 한국은 원 단위 정수 `원`. */
export type StockMoveCurrency = 'usd' | 'krw';

/**
 * 스냅샷의 대형주 행(`stockMoves`)을 모델 입력 행으로 옮긴다: 이름, 통화를 붙인 종가, 부호 있는 등락률. 옛 스냅샷이나 못 모은
 * 날은 빈 배열이고, 호출부는 빈 배열이면 필드째 생략한다.
 */
export function toWrapStockMoves(
    rows: readonly QuoteRow[] | undefined,
    currency: StockMoveCurrency
): MarketWrapRow[] {
    return (rows ?? []).map(row => ({
        label: row.nameKo,
        value:
            currency === 'usd'
                ? `${formatLevel(row.price)}달러`
                : `${Math.round(row.price).toLocaleString('en-US')}원`,
        changePct: formatSignedPct(row.changePct),
        note: null,
    }));
}

/**
 * 섹터 표(마켓 페이지가 보여 주는 섹터 ETF와 글 전용 업종)로 그날 장 흐름을 센다: 오르고 내린 행 수와, 마켓 페이지 묶음
 * (`SECTOR_GROUPS`·`KR_SECTOR_GROUPS`)별 평균 등락률. 모델이 행을 하나씩 읽지 않고 "성장주 쪽으로 쏠렸다"처럼 말로 쓰게
 * 하려는 재료다. 수는 표에 보이는 소수 둘째 자리 값으로 센다(표에 `0.00%`인 행은 보합). 표에 없는 묶음 구성원은 평균에서
 * 빠지고, 구성원이 하나도 없는 묶음은 싣지 않는다. 표가 비면 `undefined`(필드째 생략)다.
 */
export function toWrapSectorFlow(
    rows: readonly QuoteRow[],
    groups: readonly SectorGroupDef[]
): MarketWrapSectorFlow | undefined {
    if (rows.length === 0) return undefined;
    const shown = rows.map(row => roundTo2Decimals(row.changePct));
    return {
        advancing: shown.filter(pct => pct > 0).length,
        declining: shown.filter(pct => pct < 0).length,
        unchanged: shown.filter(pct => pct === 0).length,
        groups: groups.flatMap(group => {
            const members = rows.filter(row =>
                group.symbols.includes(row.symbol)
            );
            if (members.length === 0) return [];
            const average =
                members.reduce((sum, row) => sum + row.changePct, 0) /
                members.length;
            return [
                {
                    label: group.label,
                    members: members.map(row => row.nameKo),
                    averageChangePct: formatSignedPct(average),
                },
            ];
        }),
    };
}

/** 소수 둘째 자리 문자열. 반올림하면 0이 되는 아주 작은 값은 넷째 자리까지 둔다. */
export function formatMoney(value: number): string {
    const rounded = roundTo2Decimals(value);
    return rounded === 0 && value !== 0
        ? String(Number(value.toFixed(4)))
        : rounded.toFixed(2);
}

/** `+0.05%p` / `-0.12%p` / `0.00%p`. 금리·금리차의 변화 폭이다. */
function formatSignedPp(value: number): string {
    const rounded = roundTo2Decimals(value);
    return `${rounded > 0 ? '+' : ''}${rounded.toFixed(2)}%p`;
}

/**
 * 금리 한 줄: 값은 `4.38%`, 설명은 기준일과(이전 값이 있으면) 전일 대비 변화 폭이다. 변화는 코드가 계산해 싣는다 — 모델은
 * 숫자를 계산하지 않는다(plan 결정 #5). 값이 없으면 줄이 없다. 미국·한국 국채 줄이 같은 모양을 쓴다.
 */
export function rateRow(
    label: string,
    value: number | null,
    previous: number | null,
    asOf: string
): MarketWrapRow[] {
    if (value === null) return [];
    const base = `기준일 ${dateLabelOf(asOf)}`;
    const note =
        previous === null
            ? base
            : `${base}, 전일 대비 ${formatSignedPp(value - previous)}`;
    return [{ label, value: `${value.toFixed(2)}%`, changePct: null, note }];
}

/**
 * 10년물에서 2년물을 뺀 금리차. 음수면 장단기 금리가 뒤집힌 상태다. 두 값이 다 있을 때만 싣고, 이전 차이도 두 이전 값이
 * 다 있을 때만 계산한다.
 */
function spreadRow(treasury: SnapshotTreasury): MarketWrapRow[] {
    const { year2, year10, prevYear2, prevYear10 } = treasury;
    if (year2 === null || year10 === null) return [];
    const previous =
        prevYear2 === null || prevYear10 === null
            ? null
            : prevYear10 - prevYear2;
    const spread = year10 - year2;
    const base = `기준일 ${dateLabelOf(treasury.asOf)}`;
    return [
        {
            label: '미국 국채 10년물-2년물 금리차',
            value: formatSignedPp(spread),
            changePct: null,
            note:
                previous === null
                    ? base
                    : `${base}, 전일 대비 ${formatSignedPp(spread - previous)}`,
        },
    ];
}

function treasuryRows(treasury: SnapshotTreasury | null): MarketWrapRow[] {
    if (treasury === null) return [];
    const { asOf } = treasury;
    return [
        ...rateRow(
            '미국 국채 2년물 금리',
            treasury.year2,
            treasury.prevYear2,
            asOf
        ),
        ...rateRow(
            '미국 국채 10년물 금리',
            treasury.year10,
            treasury.prevYear10,
            asOf
        ),
        ...spreadRow(treasury),
    ];
}

/** 미국 국채 3개월물·30년물. 곡선의 양 끝이라 2년·10년과 함께 읽으면 곡선 모양이 보인다. */
function curveRows(curve: SnapshotTreasuryCurve | undefined): MarketWrapRow[] {
    if (curve === undefined) return [];
    return [
        ...rateRow(
            '미국 국채 3개월물 금리',
            curve.month3,
            curve.prevMonth3,
            curve.asOf
        ),
        ...rateRow(
            '미국 국채 30년물 금리',
            curve.year30,
            curve.prevYear30,
            curve.asOf
        ),
    ];
}

/** 10년 물가연동국채 실질금리와 10년 기대인플레이션(명목 10년물 - 실질 10년물, FRED). 각자 기준일이 다를 수 있다. */
function inflationLinkedRows(
    linked: SnapshotInflationLinked | undefined
): MarketWrapRow[] {
    if (linked === undefined) return [];
    const row = (label: string, rate: SnapshotRate | null): MarketWrapRow[] =>
        rate === null
            ? []
            : rateRow(label, rate.value, rate.previous, rate.asOf);
    return [
        ...row('미국 10년 실질금리(물가연동국채)', linked.real10),
        ...row('미국 10년 기대인플레이션', linked.breakeven10),
    ];
}

/**
 * 직전 정규장 한 줄 요약에 그 장의 날짜를 앞세운다. 제목 안에 날짜가 있어도 모델이 요약만 옮겨 쓰면 "정규장은 S&P 500이 2.91%
 * 하락 마감"처럼 어느 날 이야기인지 빠졌다. 날짜를 입력 쪽에서 명시해 글이 인용하게 한다. `suffix`는 날짜 뒤 보충(미국 장은 `(미국 현지)`).
 */
export function recapWithSessionDate(
    sessionDate: string,
    title: string,
    suffix = ''
): string {
    return `${dateLabelOf(sessionDate)}${suffix} 정규장 마감 기준: ${title}`;
}

/**
 * 지표 값 한 개를 모델 입력 글로 쓴다. 배수 단위(`K`·`M`·`B`·`T`)는 경제지표 표와 **같은 함수**로 `19만 3,000`·`-1,830억 달러`처럼
 * 한국식 큰 단위로 풀어 넘긴다 — 영어 약어(`193K`)를 그대로 넘기면 모델이 글에 옮겨 쓴다. 단위가 `%`면 붙이고,
 * 다른 단위는 띄운다. 부동소수 잡음은 지운다.
 */
export function formatValue(
    value: number,
    unit: string | null,
    event: string
): string {
    const text = String(Number(value.toFixed(4)));
    if (unit === null || unit === '') return text;
    if (isRewrittenCalendarUnit(unit)) {
        return formatCalendarValue(
            value,
            unit,
            DEFAULT_LOCALE,
            calendarCurrencyOf(event)
        );
    }
    return unit === '%' ? `${text}%` : `${text} ${unit}`;
}

function nullableValue(
    value: number | null,
    unit: string | null,
    event: string
): string | null {
    return value === null ? null : formatValue(value, unit, event);
}

export function economicItem(row: CalendarRow): MarketWrapScheduleItem {
    const parts = [
        row.estimate === null
            ? null
            : `예상 ${formatValue(row.estimate, row.unit, row.event)}`,
        row.previous === null
            ? null
            : `이전 ${formatValue(row.previous, row.unit, row.event)}`,
    ].filter((part): part is string => part !== null);
    return {
        label: row.nameKo,
        detail: parts.length === 0 ? null : parts.join(', '),
    };
}

/** 배당락 한 줄. 뜻을 함께 적는다 — 금액만 넘기면 모델이 배당락일을 "배당을 받는 날"이라고 쓴다. */
export function exDividendItem(
    item: UsCloseSnapshot['nextSession']['exDividends'][number]
): MarketWrapScheduleItem {
    return {
        label: `${item.nameKo}(${item.symbol})`,
        detail: `주당 ${formatMoney(item.amount)}달러, 이날부터 사면 이번 배당을 받지 못함`,
    };
}

const TIMING_LABEL = { bmo: '장 시작 전', amc: '장 마감 후' } as const;

/**
 * 옵션 만기 일정 한 줄. 미국 분기 만기는 국내 기사가 부르는 이름(쿼드러플 위칭), 한국 분기 만기는 "네 마녀의 날"이다. 설명은
 * 무엇이 만기되는지만 적는다 — 요일을 적지 않는 것은 휴장으로 앞당겨진 만기일이 규칙의 요일과 다를 수 있어서다.
 */
const OPTION_EXPIRY_ITEMS: Readonly<
    Record<
        OptionExpiryMarket,
        Readonly<Record<OptionExpiryKind, MarketWrapScheduleItem>>
    >
> = {
    us: {
        monthly: {
            label: '미국 월물 옵션 만기',
            detail: '주가지수·개별주식 옵션의 이달 만기',
        },
        quarterly: {
            label: '미국 분기 선물·옵션 동시 만기(쿼드러플 위칭)',
            detail: '주가지수 선물·옵션과 개별주식 옵션이 함께 만기',
        },
    },
    kr: {
        monthly: {
            label: '코스피200 옵션 월물 만기',
            detail: '코스피200 옵션의 이달 만기',
        },
        quarterly: {
            label: '선물·옵션 동시 만기(네 마녀의 날)',
            detail: '코스피200 선물·옵션과 개별주식 선물·옵션이 함께 만기',
        },
    },
};

/** 일정의 `optionExpiry`를 일정 줄로 옮긴다. 만기일이 아니면(필드 없음) 빈 배열이다. */
export function optionExpiryItems(
    market: OptionExpiryMarket,
    kind: OptionExpiryKind | undefined
): MarketWrapScheduleItem[] {
    return kind === undefined ? [] : [OPTION_EXPIRY_ITEMS[market][kind]];
}

/** 3개월물 줄의 설명: 30일물과 견준 기간구조의 모양. */
const VIX_3M_NOTE: Readonly<Record<VixGap, string>> = {
    above: '30일물 VIX보다 높음: 평소 모양(콘탱고)',
    below: '30일물 VIX보다 낮음: 단기 불안이 더 큰 역전(백워데이션)',
    flat: '30일물 VIX와 비슷함',
};

/** 9일물 줄의 설명: 며칠 안의 기대 변동성이 30일물보다 높으면 당장의 불안이 크다는 뜻이다. */
const VIX_9D_NOTE: Readonly<Record<VixGap, string>> = {
    above: '30일물 VIX보다 높음: 며칠 안의 불안이 더 큼',
    below: '30일물 VIX보다 낮음',
    flat: '30일물 VIX와 비슷함',
};

/**
 * VIX 기간구조 줄(9일물·3개월물). 30일물은 지수 표의 VIX 행이라 다시 싣지 않고, 3개월물 줄의 설명에 그와 견준 모양을 코드가
 * 적는다 — 모델은 숫자를 비교하지 않는다(plan 결정 #5). 9일물 줄은 30일물보다 높은지 낮은지만 적는다. VIX 행이 없으면 설명이
 * 없다. 옛 스냅샷은 필드가 없어 빈 배열이다.
 */
export function volatilityTermRows(
    indices: readonly QuoteRow[],
    term: readonly QuoteRow[] | undefined
): MarketWrapRow[] {
    if (term === undefined) return [];
    const vix = usablePrice(indices, VIX_INDEX_SYMBOL);
    return term.map(row => {
        const notes = row.symbol === VIX_3M_SYMBOL ? VIX_3M_NOTE : VIX_9D_NOTE;
        return {
            label: row.nameKo,
            value: formatLevel(row.price),
            changePct: formatSignedPct(row.changePct),
            note: vix === null ? null : notes[vixGap(vix, row.price)],
        };
    });
}

/** 스냅샷의 결측 이름 중 core 규칙 문구와 다른 것. */
export const MISSING_NAME: Readonly<Record<string, string>> = {
    exDividends: 'ex_dividend',
};

/**
 * 스냅샷을 core `MarketWrapInput`(표시용 문자열)으로 옮긴다. 순수 함수다 — 같은 스냅샷은 같은 입력이다.
 *
 * - 마감 전에 만든 브리핑은 입력에서 뺀다(plan 결정 #2). 수집 단계도 거르지만 저장된 스냅샷을 다시 쓰는 경로
 *   (재시도·백필)에서도 같은 규칙이 지켜지게 여기서 한 번 더 본다.
 * - `snapshot.missing`은 `input.missing`으로 옮긴다. 못 받은 항목의 빈 목록이 "없다"로 읽히지 않게 하려는 것이다.
 *   이름은 core 규칙 문구와 맞춘다(`exDividends` → `ex_dividend`, 나머지는 그대로).
 */
export function toMarketWrapInput(snapshot: UsCloseSnapshot): MarketWrapInput {
    const { nextSession } = snapshot;
    // v1·v2에는 시장 기대가 없다(필드 자체가 없다). v3는 못 모았으면 `null`이고 `missing`에 `expectations`가 있다.
    const expectations = toWrapExpectations(
        snapshot.schemaVersion === 3 ? snapshot.expectations : null
    );
    const activeIssues = toWrapActiveIssues(
        snapshot.schemaVersion === 3 ? snapshot.activeIssues : undefined
    );
    // 실적 결과·발언 요지는 v3의 선택 필드다(옛 행은 없다). 비면 필드째 생략한다.
    const todayEarnings = toWrapEarnings(
        snapshot.schemaVersion === 3 ? snapshot.todayEarnings : undefined
    );
    const remarks = toWrapRemarks(
        snapshot.schemaVersion === 3 ? snapshot.remarks : undefined
    );
    // 금리 곡선 양 끝·실질금리·기대인플레이션은 v3의 선택 필드다(옛 행은 없다).
    const treasuryCurve =
        snapshot.schemaVersion === 3 ? snapshot.treasuryCurve : undefined;
    const inflationLinked =
        snapshot.schemaVersion === 3 ? snapshot.inflationLinked : undefined;
    // 마켓 페이지와 같은 섹터 ETF·묶음으로 센 그날 흐름.
    const sectorFlow = toWrapSectorFlow(snapshot.sectors, SECTOR_GROUPS);
    // 마켓 페이지 대형주의 종가·등락률(v3의 선택 필드, 옛 행은 없다).
    const stockMoves = toWrapStockMoves(
        snapshot.schemaVersion === 3 ? snapshot.stockMoves : undefined,
        'usd'
    );
    return {
        dateLabel: dateLabelOf(snapshot.sessionDate),
        earlyClose: snapshot.earlyClose,
        indices: snapshot.indices.map(indexRow),
        sectors: snapshot.sectors.map(sectorRow),
        ...(sectorFlow === undefined ? {} : { sectorFlow }),
        ...(stockMoves.length === 0 ? {} : { stockMoves }),
        assets: [
            ...snapshot.assets.map(quoteRow),
            ...volatilityTermRows(
                snapshot.indices,
                snapshot.schemaVersion === 3
                    ? snapshot.volatilityTerm
                    : undefined
            ),
        ],
        treasury: [
            ...treasuryRows(snapshot.treasury),
            ...curveRows(treasuryCurve),
            ...inflationLinkedRows(inflationLinked),
        ],
        // 수집이 `actual != null`만 남기지만 타입이 null을 허용한다. 실제값 없는 행은 "발표됐다"고 쓸 수 없어 뺀다.
        releasedEvents: snapshot.releasedToday.flatMap(row =>
            row.actual === null
                ? []
                : [
                      {
                          name: row.nameKo,
                          actual: formatValue(row.actual, row.unit, row.event),
                          estimate: nullableValue(
                              row.estimate,
                              row.unit,
                              row.event
                          ),
                          previous: nullableValue(
                              row.previous,
                              row.unit,
                              row.event
                          ),
                          interpretation: row.interpretationKo,
                      },
                  ]
        ),
        nextSession: {
            dateLabel: dateLabelOf(nextSession.date),
            economic: [
                ...nextSession.economic.map(economicItem),
                ...optionExpiryItems('us', nextSession.optionExpiry),
            ],
            earnings: nextSession.earnings.map(item => {
                const parts = [
                    item.timing === null ? null : TIMING_LABEL[item.timing],
                    item.epsEstimated === null
                        ? null
                        : `예상 주당순이익 ${formatMoney(item.epsEstimated)}달러`,
                ].filter((part): part is string => part !== null);
                return {
                    label: `${item.nameKo}(${item.symbol})`,
                    detail: parts.length === 0 ? null : parts.join(', '),
                };
            }),
            exDividends: nextSession.exDividends.map(exDividendItem),
        },
        briefingSummary:
            snapshot.briefing?.afterClose === true
                ? snapshot.briefing.summary
                : null,
        newsDigest:
            snapshot.newsDigest === null
                ? null
                : {
                      currentDriver: snapshot.newsDigest.currentDriverKo,
                      keyEvents: snapshot.newsDigest.keyEventsKo,
                  },
        ...(expectations === undefined ? {} : { expectations }),
        ...(activeIssues === undefined ? {} : { activeIssues }),
        ...(todayEarnings === undefined ? {} : { todayEarnings }),
        ...(remarks === undefined ? {} : { remarks }),
        missing: snapshot.missing.map(name => MISSING_NAME[name] ?? name),
        articles: snapshot.news.map(item => ({
            id: item.id,
            publisher: item.publisher,
            title: item.titleKo,
            summary: item.summaryKo,
        })),
    };
}
