import 'server-only';
import { isRegularSessionOpen, US_EQUITY_SESSION } from '@y0ngha/siglens-core';
import { shortenListName } from '@/features/agent-tools/lib/instrumentName';
import type { ToolExecutor } from '@/features/agent-tools/model';
import {
    GET_MARKET_MOVERS_TOOL,
    MARKET_MOVERS_NOTES,
    MOVER_KINDS,
    MOVERS_LIMIT_DEFAULT,
    MOVERS_LIMIT_MAX,
} from '@/features/agent-tools/spec/getMarketMovers';
import {
    type FmpMarketMover,
    type FmpMarketMovers,
    getFmpMarketMovers,
    type MarketMoverKind,
} from '@/shared/api/fmp/marketMoversClient';
import { MS_PER_SECOND } from '@/shared/config/time';
import { logToolDegrade } from '@/shared/lib/logToolDegrade';
import { lastClosedSessionDate } from '@/shared/lib/marketSessionDate';
import { withTimeout } from '@/shared/lib/withTimeout';

/** 순위를 기다리는 최대 시간. 넘겨도 읽기는 뒤에서 마저 돌아 캐시를 채운다. core 도구 제한(30초) 안이다. */
const LOAD_TIMEOUT_MS = 20 * MS_PER_SECOND;

const PENNY_PRICE_USD = 1;
/** 장외 시장. `OTC`, `OTCQB`, `PNK`, `Pink Sheets`처럼 공급자마다 적는 이름이 다르다. */
const OTC_RE = /\bOTC|\bPNK\b|\bPINK\b|\bGREY\b/i;

const isMoverKind = (value: unknown): value is MarketMoverKind =>
    MOVER_KINDS.some(kind => kind === value);

const isLimit = (value: unknown): value is number =>
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= MOVERS_LIMIT_MAX;

/** 1달러 이상이고 장외가 아닌 행. 가격을 모르면 1달러 이상인지 알 수 없어 뺀다. */
const isListed = ({ price, exchange }: FmpMarketMover): boolean =>
    price !== null &&
    price >= PENNY_PRICE_USD &&
    !(exchange !== null && OTC_RE.test(exchange));

const round2 = (value: number | null): number | null =>
    value === null ? null : Math.round(value * 100) / 100;

async function loadMovers(
    kind: MarketMoverKind
): Promise<FmpMarketMovers | null> {
    try {
        return await withTimeout(
            getFmpMarketMovers(kind),
            LOAD_TIMEOUT_MS,
            null
        );
    } catch (error) {
        logToolDegrade(GET_MARKET_MOVERS_TOOL, 'movers read', error);
        return null;
    }
}

/**
 * 미국 시장의 급등·급락·거래량 상위 순위. 공급자의 순서를 지키고, 1달러 미만과 장외 종목은 `includePenny`가 아니면 뺀다.
 * 조건 목록이지 추천이 아니다.
 */
export const getMarketMoversTool: ToolExecutor = async args => {
    const { kind, limit = MOVERS_LIMIT_DEFAULT, includePenny = false } = args;
    if (
        !isMoverKind(kind) ||
        !isLimit(limit) ||
        typeof includePenny !== 'boolean'
    )
        return { error: 'invalid_args' };
    const movers = await loadMovers(kind);
    if (movers === null)
        return {
            market: 'us',
            kind,
            available: false,
            reason: 'provider_failed',
        };
    const now = new Date();
    const marketOpen = isRegularSessionOpen(US_EQUITY_SESSION, now);
    const lastSessionDate = lastClosedSessionDate(US_EQUITY_SESSION, now, 0);
    const eligible = includePenny ? movers.rows : movers.rows.filter(isListed);
    return {
        asOf: movers.fetchedAt,
        source: 'market data provider ranking',
        market: 'us',
        kind,
        marketOpen,
        lastSessionDate,
        items: eligible.slice(0, limit).map(row => ({
            symbol: row.symbol,
            name: row.name === null ? null : shortenListName(row.name),
            price: row.price,
            changePct: round2(row.changePct),
            exchange: row.exchange,
        })),
        excluded: movers.rows.length - eligible.length,
        notes: [
            MARKET_MOVERS_NOTES.screen,
            ...(marketOpen
                ? []
                : [MARKET_MOVERS_NOTES.marketClosed(lastSessionDate)]),
            ...(eligible.length < limit ? [MARKET_MOVERS_NOTES.shortList] : []),
        ],
    };
};
