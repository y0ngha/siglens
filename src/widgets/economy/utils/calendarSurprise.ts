/**
 * 발표값이 시장 예상(컨센서스)보다 높았는지 낮았는지, 그리고 그 발표의 시장 영향(강세·약세) 문구 —
 * 경제 캘린더와 시황 글 지표 표가 같은 판정과 같은 문구를 쓴다.
 *
 * 방향은 숫자만 본다. 높게 나온 것이 시장에 좋은지 나쁜지는 지표마다 다르므로(실업률은 낮을수록 좋다)
 * 강세·약세는 발표 뒤 AI 분석의 `sentiment`가 따로 맡는다.
 */
import type { NewsSentiment } from '@y0ngha/siglens-core';

export type CalendarSurprise = 'above' | 'below' | 'inline';

/** 판정 자릿수. 저장값의 부동소수 오차(0.30000000000000004)가 "상회"로 읽히지 않게 이 자리에서 맞춘다. */
const SURPRISE_DECIMALS = 4;

/** 실제값과 예상값이 둘 다 있을 때만 방향을 낸다. 하나라도 없으면 `null`. */
export function calendarSurprise(
    actual: number | null,
    estimate: number | null
): CalendarSurprise | null {
    if (!Number.isFinite(actual) || !Number.isFinite(estimate)) return null;
    const a = Number((actual as number).toFixed(SURPRISE_DECIMALS));
    const e = Number((estimate as number).toFixed(SURPRISE_DECIMALS));
    if (a > e) return 'above';
    if (a < e) return 'below';
    return 'inline';
}

type SurpriseKey =
    | 'EconomicCalendarGrid.surpriseAbove'
    | 'EconomicCalendarGrid.surpriseBelow'
    | 'EconomicCalendarGrid.surpriseInline';

type CalendarSentimentKey =
    | 'EconomicCalendarGrid.sentimentBullish'
    | 'EconomicCalendarGrid.sentimentNeutral'
    | 'EconomicCalendarGrid.sentimentBearish';

/** 방향·영향 문구를 푸는 번역 함수 — `widgets.economy` 번역자를 좁힌 형태. */
export type SurpriseTranslator = (
    key: SurpriseKey | CalendarSentimentKey
) => string;

/**
 * 방향 → 화면 문구("예상 상회" 등). 키를 갈래마다 글자 그대로 부르는 것은 `scripts/i18n/extract.mjs`가
 * `t('…')` 글자를 보고 키를 살려 두기 때문이다 — 맵에서 꺼내 부르면 `--write` 한 번에 카탈로그에서 지워진다.
 */
export function surpriseLabel(
    surprise: CalendarSurprise,
    t: SurpriseTranslator
): string {
    switch (surprise) {
        case 'above':
            return t('EconomicCalendarGrid.surpriseAbove');
        case 'below':
            return t('EconomicCalendarGrid.surpriseBelow');
        case 'inline':
            return t('EconomicCalendarGrid.surpriseInline');
    }
}

/**
 * 발표의 시장 영향 → "강세"·"중립"·"약세". 뉴스의 긍정·부정(`shared.enumLabel`)과 따로 둔 것은, 지표에서는
 * "긍정"이 경기가 좋다는 뜻인지 증시에 좋다는 뜻인지 헷갈리기 때문이다. 키는 `surpriseLabel`처럼 글자 그대로 부른다.
 */
export function calendarSentimentLabel(
    sentiment: NewsSentiment,
    t: SurpriseTranslator
): string {
    switch (sentiment) {
        case 'bullish':
            return t('EconomicCalendarGrid.sentimentBullish');
        case 'neutral':
            return t('EconomicCalendarGrid.sentimentNeutral');
        case 'bearish':
            return t('EconomicCalendarGrid.sentimentBearish');
    }
}
