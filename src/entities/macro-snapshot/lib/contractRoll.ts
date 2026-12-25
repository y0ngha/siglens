import { isContinuousFuture } from '@/shared/config/macroPulse';
import { MS_PER_MINUTE } from '@/shared/config/time';
import type { MacroPricePoint } from '../model';

/**
 * 시세 시각이 이보다 벌어진 두 슬롯은 세션 사이일 수 있다(CME 휴식은 60분). 기준 정산가가 정당하게 바뀌므로 판정하지 않는다. 슬롯이
 * 두 번까지 빠진 것은 같은 세션으로 본다.
 */
export const MAX_ROLL_JUDGE_GAP_MS = 50 * MS_PER_MINUTE;
/**
 * 가격으로 본 변화와 등락률로 본 변화가 이 값(%p) 이상 다르면 어긋난 것이다. 지수의 15분 임계값(`CO_MOVE_RULES`, 0.2%)보다 작은
 * 어긋남은 판정을 바꾸지 않으므로 보지 않는다(실측한 교체의 차이는 0.5~11%였다).
 */
const MIN_ROLL_DIVERGENCE_PCT_POINT = 0.2;

function usableChangePct(point: MacroPricePoint): number | null {
    const { changePct } = point;
    return changePct != null && Number.isFinite(changePct) && changePct > -100
        ? changePct
        : null;
}

/**
 * **이어진 두 슬롯** 사이에 연속 선물의 월물이 바뀌었나.
 *
 * 월물과 기준 정산가가 같으면 가격의 변화와 전일 대비 등락률로 본 변화가 같다. 둘이 어긋나면서 **등락률 쪽이 더 작으면**
 * 가격만 다른 월물로 건너뛴 것이다. 기준 정산가만 갱신되면 반대로 가격은 이어지고 등락률이 튄다(교체가 아니다).
 *
 * 전제: `changePct`가 **지금 월물의 정산가 대비**(야후의 당일 등락률)여야 한다. 일봉의 직전 종가로 계산한 값은 가격과 함께 뛰어
 * 교체가 보이지 않는다.
 *
 * 한계: 세션 휴식 중에 바뀐 교체는 못 잡는다. 2026년 12월의 ES·NQ·CL·NG 교체 네 번은 모두 세션 중(08:45~14:45 UTC)이었다. 그달의
 * 저장 가격 4,941쌍에 월물별 정산가로 되살린 등락률을 넣어 돌리면 그 네 쌍만 교체로 나온다. 완전히 가리려면 슬롯에 월물을 함께
 * 저장해야 한다.
 */
export function isContractRoll(
    instrument: string,
    prev: MacroPricePoint,
    cur: MacroPricePoint
): boolean {
    if (!isContinuousFuture(instrument) || !(prev.price > 0)) return false;
    const prevPct = usableChangePct(prev);
    const curPct = usableChangePct(cur);
    if (prevPct === null || curPct === null) return false;
    const gapMs =
        (cur.quoteAt ?? cur.slotAt).getTime() -
        (prev.quoteAt ?? prev.slotAt).getTime();
    if (gapMs > MAX_ROLL_JUDGE_GAP_MS) return false;
    const priceMove = (cur.price / prev.price - 1) * 100;
    const dayChangeMove = ((1 + curPct / 100) / (1 + prevPct / 100) - 1) * 100;
    return (
        Math.abs(priceMove - dayChangeMove) >= MIN_ROLL_DIVERGENCE_PCT_POINT &&
        Math.abs(dayChangeMove) < Math.abs(priceMove)
    );
}

/**
 * `fromMs`~`toMs`(양끝 포함) 슬롯 사이에 월물 교체가 있나. `points`의 순서는 상관없다. 등락률이 없는 슬롯은 건너뛰고 앞뒤
 * 슬롯끼리 견준다 — 그 슬롯에 걸친 교체를 놓치지 않는다.
 */
export function spansContractRoll(
    instrument: string,
    points: readonly MacroPricePoint[],
    fromMs: number,
    toMs: number
): boolean {
    const span = points
        .filter(p => {
            const ms = p.slotAt.getTime();
            return ms >= fromMs && ms <= toMs && usableChangePct(p) !== null;
        })
        .toSorted((a, b) => a.slotAt.getTime() - b.slotAt.getTime());
    return span.some(
        (point, index) =>
            index > 0 && isContractRoll(instrument, span[index - 1], point)
    );
}
