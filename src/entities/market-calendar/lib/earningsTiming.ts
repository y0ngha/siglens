import type { AnalystEarningsHint } from '@/entities/analyst-views/model';
import type { EarningsTiming } from '../model';

/**
 * Yahoo 실적 힌트에서 장전·장후를 읽는다.
 *
 * 힌트가 **같은 날짜**를 **확정**(`isEstimate === false`)으로 말할 때만 믿는다. 날짜가 다르면 다른 분기의 값이고,
 * 추정이면 세션이 틀릴 수 있다. 장중(`during_market`) 발표는 글의 구분에 맞는 값이 없어 `null`이다.
 */
export function earningsTimingFromHint(
    hint: AnalystEarningsHint | null,
    date: string
): EarningsTiming | null {
    if (hint === null || hint.date !== date || hint.isEstimate !== false)
        return null;
    if (hint.session === 'before_market') return 'bmo';
    if (hint.session === 'after_market') return 'amc';
    return null;
}
