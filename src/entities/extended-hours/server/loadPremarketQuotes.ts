import 'server-only';
import { withConcurrencyLimit } from '@/shared/lib/withConcurrencyLimit';
import { loadExtendedHoursQuote } from '../api';
import type { ExtendedHoursQuote } from '../model';

/**
 * 한 번에 부르는 심볼 수. 심볼마다 FMP 체결 조회(최대 5초 상한)와 기준 종가 조회가 따라붙고 빈 캐시에서는 자산 정보
 * 조회까지 가므로, 후보 수십 개를 한꺼번에 던지지 않는다(크론이 하루 한두 번 부른다).
 */
export const PREMARKET_QUOTE_CONCURRENCY = 4;

/** 장 시작 전 글이 읽는 프리마켓 시세. 등락률은 직전 정규장 종가 대비다. */
export interface PremarketQuote {
    price: number;
    changePct: number;
    /** 체결 시각 ISO. */
    tradedAt: string;
}

/**
 * 심볼 여럿의 **프리마켓** 시세를 읽는다(시장 글 크론 전용 — 표시 전용 규칙은 `ExtendedHoursQuote`와 같다: 봉·지표·분석에 섞지
 * 않는다). 내부는 종목 화면과 같은 `loadExtendedHoursQuote`(FMP `aftermarket-trade` + `/quote` 기준 종가, 60초 캐시)다.
 *
 * 프리마켓이 아니면(정규장·애프터마켓·휴장·E2E) 모든 심볼이 `null`이다 — 애프터마켓 가격을 "프리마켓 특징 종목"으로 싣지 않는다.
 * 심볼 하나의 실패는 그 심볼만 `null`로 접는다(나머지는 산다).
 */
export async function loadPremarketQuotes(
    symbols: readonly string[],
    now: Date
): Promise<Map<string, PremarketQuote | null>> {
    const unique = [...new Set(symbols)];
    const settled = await withConcurrencyLimit(
        unique,
        PREMARKET_QUOTE_CONCURRENCY,
        symbol => loadExtendedHoursQuote(symbol, now)
    );
    return new Map(
        unique.map((symbol, index): [string, PremarketQuote | null] => {
            const result = settled[index];
            const quote: ExtendedHoursQuote | null =
                result?.status === 'fulfilled' ? result.value : null;
            if (quote === null || quote.session !== 'pre-market') {
                return [symbol, null];
            }
            return [
                symbol,
                {
                    price: quote.price,
                    changePct: quote.changePercent,
                    tradedAt: new Date(quote.tradedAtMs).toISOString(),
                },
            ];
        })
    );
}

/**
 * 심볼 여럿의 **애프터마켓** 등락률(%)을 읽는다. 장 마감 글이 방금 실적을 낸 종목의 시간외 반응을 싣는다(기준은 그날 정규장 종가).
 * 애프터마켓이 아니면(20시 ET 이후·장중·휴장·E2E) 모든 심볼이 `null`이다 — 프리마켓 가격을 시간외라고 싣지 않는다.
 * 표시 전용 규칙은 `loadPremarketQuotes`와 같다.
 */
export async function loadAfterHoursChangePct(
    symbols: readonly string[],
    now: Date
): Promise<Map<string, number | null>> {
    const unique = [...new Set(symbols)];
    const settled = await withConcurrencyLimit(
        unique,
        PREMARKET_QUOTE_CONCURRENCY,
        symbol => loadExtendedHoursQuote(symbol, now)
    );
    return new Map(
        unique.map((symbol, index): [string, number | null] => {
            const result = settled[index];
            const quote: ExtendedHoursQuote | null =
                result?.status === 'fulfilled' ? result.value : null;
            return [
                symbol,
                quote !== null && quote.session === 'after-hours'
                    ? quote.changePercent
                    : null,
            ];
        })
    );
}
