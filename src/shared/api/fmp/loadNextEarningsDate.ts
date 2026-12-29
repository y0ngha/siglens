import type { FundamentalDataProvider } from '@y0ngha/siglens-core';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';

/**
 * 다음 실적 예정일(`YYYY-MM-DD…`). 일정이 없거나 조회에 실패하면 `null`이고 **던지지 않는다** —
 * 재무제표 TTL을 정하는 데 쓰는 보조 값이라, 이 조회 때문에 방금 받은 재무제표를 잃으면 안 된다.
 */
export async function loadNextEarningsDate(
    provider: Pick<FundamentalDataProvider, 'getEarningsReport'>,
    symbol: string
): Promise<string | null> {
    try {
        const report = await provider.getEarningsReport(symbol);
        return report?.earningsDate ?? null;
    } catch (error) {
        console.warn(
            '[loadNextEarningsDate] lookup failed, using the short TTL:',
            redactDbErrorForLog(error)
        );
        return null;
    }
}
