import {
    etDayNumber,
    previousTradingEtDay,
    type DayMarketWindow,
} from '@/shared/api/market/usSessionClock';
import { MS_PER_SECOND } from '@/shared/config/time';
import type { DayMarketQuote, DayMarketTrade } from '../model';
import type { ReferenceQuote } from './buildExtendedQuote';

const PERCENT = 100;

/**
 * 데이장 체결을 도구 결과 모양으로 바꾼다. 등락률은 직전 거래일의 정규장 종가 대비다. 기준 시세의 날짜가 직전 거래일이
 * 아니면(동결된 시세, 데이장 체결로 움직인 시각) 종가라고 볼 수 없어 등락률만 `null`로 둔다.
 */
export function buildDayMarketQuote(
    trade: DayMarketTrade,
    reference: ReferenceQuote,
    window: DayMarketWindow
): DayMarketQuote {
    const { price, timestampSec } = reference;
    const referenceMs =
        timestampSec === undefined ? null : timestampSec * MS_PER_SECOND;
    const isLastClose =
        price > 0 &&
        referenceMs !== null &&
        Number.isFinite(referenceMs) &&
        referenceMs < window.startMs &&
        etDayNumber(referenceMs) === previousTradingEtDay(window.tradingEtDay);
    return {
        price: trade.price,
        tradedAt: new Date(trade.timestampMs).toISOString(),
        changePctFromLastClose: isLastClose
            ? Math.round(((trade.price - price) / price) * PERCENT * PERCENT) /
              PERCENT
            : null,
    };
}
