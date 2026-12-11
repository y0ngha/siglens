import type { MarketIssueReactionMetric } from '@y0ngha/siglens-core';
import { KST_OFFSET_HOURS, MS_PER_HOUR } from '@/shared/config/time';
import type { MarketIssueReactionEntry } from '../model';

/**
 * 이슈 라벨 문구 키(`entities.market-issue.labels.*`). 호출부가 같은 네임스페이스의 번역자를 넘긴다(서버에서는
 * `getTranslations({ locale: DEFAULT_LOCALE, namespace })`). 이슈 본문은 한국어 전용이라 번역자는 항상 기본 로케일이다 —
 * 브리프 입력(크론)과 페이지의 반응 표가 **같은 이름**을 쓰게 한 곳에 둔다. 이름과 단위가 어긋나면 화면 숫자와 요약 숫자가
 * 따로 논다.
 */
export type IssueLabelKey =
    | 'metric.index_futures'
    | 'metric.vix'
    | 'metric.us10y'
    | 'metric.dxy'
    | 'metric.wti'
    | 'metric.gold'
    | 'metric.btc'
    | 'metric.usdkrw'
    | 'metric.kospi'
    | 'metric.kosdaq'
    | 'reactionLine'
    | 'firstSeenAm'
    | 'firstSeenPm'
    | 'monthDay';

/** next-intl 번역자의 좁은 부분집합. 순수 함수로 두려고 번역 라이브러리를 직접 받지 않는다. */
export type IssueLabelTranslator = (
    key: IssueLabelKey,
    values?: Record<string, string | number>
) => string;

/** 지표의 이름. 키를 리터럴로 부른다(`I18N.md#I18-16`: 변수로 만든 키는 추출기가 못 본다). */
export function metricLabel(
    metric: MarketIssueReactionMetric,
    t: IssueLabelTranslator
): string {
    switch (metric) {
        case 'index_futures':
            return t('metric.index_futures');
        case 'vix':
            return t('metric.vix');
        case 'us10y':
            return t('metric.us10y');
        case 'dxy':
            return t('metric.dxy');
        case 'wti':
            return t('metric.wti');
        case 'gold':
            return t('metric.gold');
        case 'btc':
            return t('metric.btc');
        case 'usdkrw':
            return t('metric.usdkrw');
        case 'kospi':
            return t('metric.kospi');
        case 'kosdaq':
            return t('metric.kosdaq');
    }
}

/** 화면에 보이는 지표 순서. 주가, 변동성, 금리, 달러, 원자재, 코인, 원화 순이다. */
const REACTION_METRIC_ORDER: readonly MarketIssueReactionMetric[] = [
    'index_futures',
    'vix',
    'us10y',
    'dxy',
    'wti',
    'gold',
    'btc',
    'usdkrw',
    'kospi',
    'kosdaq',
];

function isMetric(value: string): value is MarketIssueReactionMetric {
    return (REACTION_METRIC_ORDER as readonly string[]).includes(value);
}

/**
 * 화면이 보여 주는 정밀도로 반올림한 값. 금리는 bp 정수, 나머지는 소수 한 자리다. 방향(오름·내림·보합)은 저장된 값이 아니라
 * 이 값의 부호로 정한다: `-0.04`는 화면에서 `0.0%`라 보합이다.
 */
export function roundReactionValue(
    metric: MarketIssueReactionMetric,
    value: number
): number {
    // `+ 0`은 `-0`을 `0`으로 바꾼다(`Math.round(-0.4)`는 `-0`이다).
    return (
        (metric === 'us10y' ? Math.round(value) : Math.round(value * 10) / 10) +
        0
    );
}

/** 부호를 붙인 값. 금리는 bp 정수, 나머지는 소수 한 자리 %다. 0은 부호 없이 `0.0%`다. */
export function formatReactionValue(
    metric: MarketIssueReactionMetric,
    value: number
): string {
    const rounded = roundReactionValue(metric, value);
    if (metric === 'us10y') {
        return `${rounded > 0 ? '+' : ''}${rounded}bp`;
    }
    // -0.04 같은 값이 `-0.0%`로 찍히지 않게 반올림한 뒤의 값으로 부호를 정한다.
    const sign = rounded > 0 ? '+' : '';
    return `${sign}${rounded.toFixed(1)}%`;
}

export interface ReactionDisplayRow {
    readonly metric: MarketIssueReactionMetric;
    readonly label: string;
    readonly value: string;
    /** `value` 문자열이 나타내는 반올림된 숫자(`roundReactionValue`). 방향 판정에 쓴다. */
    readonly roundedValue: number;
}

/** 저장된 반응 목록을 표시용 줄로 바꾼다. 모르는 지표(옛 행)는 건너뛰고 화면 순서로 정렬한다. */
export function toReactionRows(
    reaction: readonly MarketIssueReactionEntry[],
    t: IssueLabelTranslator
): ReactionDisplayRow[] {
    return reaction
        .flatMap(entry =>
            isMetric(entry.metric)
                ? [{ metric: entry.metric, value: entry.value }]
                : []
        )
        .sort(
            (a, b) =>
                REACTION_METRIC_ORDER.indexOf(a.metric) -
                REACTION_METRIC_ORDER.indexOf(b.metric)
        )
        .map(({ metric, value }) => ({
            metric,
            label: metricLabel(metric, t),
            value: formatReactionValue(metric, value),
            roundedValue: roundReactionValue(metric, value),
        }));
}

/** 브리프 입력용 한 줄: `S&P 500 선물 -0.9% (보도 1시간 뒤)`. 모델은 이 문자열의 숫자만 쓴다. */
export function reactionLines(
    reaction: readonly MarketIssueReactionEntry[],
    t: IssueLabelTranslator
): string[] {
    return toReactionRows(reaction, t).map(row =>
        t('reactionLine', { label: row.label, value: row.value })
    );
}

/** 한국 시각의 날짜와 시(0~23)를 뽑는다. */
function kstParts(at: Date): { month: number; day: number; hour: number } {
    const kst = new Date(at.getTime() + KST_OFFSET_HOURS * MS_PER_HOUR);
    return {
        month: kst.getUTCMonth() + 1,
        day: kst.getUTCDate(),
        hour: kst.getUTCHours(),
    };
}

/** 한국 시각의 `M월 D일 오전/오후 H시`(브리프 입력의 첫 보도 시각 라벨). 12시간제이고 0시는 12시다. */
export function firstSeenLabel(at: Date, t: IssueLabelTranslator): string {
    const { month, day, hour } = kstParts(at);
    const hour12 = hour % 12 === 0 ? 12 : hour % 12;
    const values = { month, day, hour: hour12 };
    return hour < 12 ? t('firstSeenAm', values) : t('firstSeenPm', values);
}

/** 한국 시각의 `M월 D일`. 제목 접미(`... ({M월 D일} 기준)`)가 쓴다. */
export function monthDayLabel(at: Date, t: IssueLabelTranslator): string {
    const { month, day } = kstParts(at);
    return t('monthDay', { month, day });
}
