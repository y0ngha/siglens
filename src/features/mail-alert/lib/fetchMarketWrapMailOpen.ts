import { isPlainRecord } from '@/shared/lib/isPlainRecord';

/**
 * `GET /api/mail-alert/market-wrap-open`을 읽는다. 2xx가 아니면 던져 호출부가 닫힘으로 두게 하고,
 * 응답 모양이 다르면 닫힘(`false`)이다.
 */
export async function fetchMarketWrapMailOpen(
    signal: AbortSignal
): Promise<boolean> {
    const response = await fetch('/api/mail-alert/market-wrap-open', {
        signal,
    });
    if (!response.ok) {
        throw new Error(`market-wrap-open HTTP ${response.status}`);
    }
    const body: unknown = await response.json();
    return isPlainRecord(body) && body.open === true;
}
