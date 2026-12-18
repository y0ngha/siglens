import {
    VIX_3M_SYMBOL,
    VIX_9D_SYMBOL,
} from '@/entities/market-article/lib/volatilityTerm';
import type { QuoteRow } from '@/entities/market-article/model';
import type { YahooChartQuote } from '@/shared/api/yahoo/yahooChartQuote';
import { roundTo2Decimals } from '@/shared/lib/roundTo2Decimals';

/**
 * 마감 글이 싣는 VIX 기간구조의 양끝. 순서가 표 순서다(30일물 VIX는 지수 표의 행이라 그 사이에 끼운다). 야후 `chart()` 시세다 —
 * FMP 지수 시세와 출처가 다르지만 둘 다 마감 값이라 모양(콘탱고·백워데이션)을 가르는 데는 충분하다.
 *
 * `nameKo`는 표 이름이자 글 생성 모델 입력의 라벨이다(`macroAssets.ts`와 같은 자리: 저장 데이터이지 화면 문구가 아니다).
 */
export const VOLATILITY_TERM_SERIES = [
    { symbol: VIX_9D_SYMBOL, nameKo: 'VIX 9일물' },
    { symbol: VIX_3M_SYMBOL, nameKo: 'VIX 3개월물' },
] as const;

/**
 * 야후 시세 → 표 행. 시세가 없거나 전일 대비 등락률을 못 구한 줄은 뺀다 — 등락률 0%를 지어 싣지 않는다.
 */
export function toVolatilityTermRows(
    quotes: ReadonlyMap<string, YahooChartQuote | null>
): QuoteRow[] {
    return VOLATILITY_TERM_SERIES.flatMap(({ symbol, nameKo }) => {
        const quote = quotes.get(symbol);
        if (
            quote === undefined ||
            quote === null ||
            quote.price <= 0 ||
            quote.changePct === null
        )
            return [];
        return [
            {
                symbol,
                nameKo,
                price: roundTo2Decimals(quote.price),
                changePct: roundTo2Decimals(quote.changePct),
                asOf: quote.timeIso,
            },
        ];
    });
}
