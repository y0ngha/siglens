import 'server-only';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { isDynamicServerError } from '@/shared/lib/isDynamicServerError';
import { isBatchWork, isRenderBudgetActive } from '@/shared/lib/renderBudget';
import { getCachedMarketDataProvider } from './getCachedMarketDataProvider';
import { quoteWithTimeout } from './quoteTimeout';
import { readRecentPrice, usablePriceOf } from './recentPriceStore';

/**
 * FMP 종목의 지금 주가 — 펀더멘털 배수를 맞추는 데 쓴다(`PricedFundamentals`). 한국 종목은 yahoo 경로라
 * 여기로 오지 않는다. 조회에 실패하면 `null`이고 던지지 않는다(Next 동적 서버 오류만 다시 던진다).
 *
 * - 사람이 기다리는 요청(에이전트·분석 요청)은 시세 스냅샷(장중 60초)을 그대로 쓴다. 같은 응답에 싣는
 *   현재가와 같은 스냅샷이라 배수와 현재가가 어긋나지 않는다.
 * - 페이지 렌더와 배치는 6시간 안에 조회된 주가가 있으면 그것을 쓴다. 종목 페이지의 헤더가 이미 시세를
 *   읽으므로 대부분 `quote` 호출이 늘지 않고, 결과가 페이지 캐시에 하루 남으므로 분 단위로 새로울 필요가 없다.
 *   크립토도 같은 이유로 6시간 안의 주가를 쓴다.
 */
export async function loadFmpPrice(symbol: string): Promise<number | null> {
    const fetchQuote = () =>
        quoteWithTimeout(getCachedMarketDataProvider(), symbol);
    try {
        return isRenderBudgetActive() || isBatchWork()
            ? await readRecentPrice(symbol, fetchQuote)
            : usablePriceOf(await fetchQuote());
    } catch (error) {
        if (isDynamicServerError(error)) throw error;
        console.warn(
            '[loadFmpPrice] quote failed, using FMP multiples as they are:',
            redactDbErrorForLog(error)
        );
        return null;
    }
}
