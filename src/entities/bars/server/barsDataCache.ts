import 'server-only';
import {
    type BarsData,
    type MarketDataProvider,
    type MarketSessionSpec,
    type Timeframe,
    US_EQUITY_SESSION,
    fetchBarsWithIndicators,
} from '@y0ngha/siglens-core';
import { cache } from 'react';
import { barsMemoryTtlSeconds } from '@/shared/api/market/closingQuotes';
import {
    __resetMemoryLruForTests,
    createMemoryLru,
} from '@/shared/cache/memoryLru';
import { MS_PER_SECOND } from '@/shared/config/time';
import {
    __resetSingleFlightForTests,
    createSingleFlight,
} from '@/shared/lib/singleFlight';

/**
 * 메모리에 둘 파생 봉 데이터(봉+지표+공포·탐욕용 5년 일봉) 개수 상한.
 *
 * 일봉 항목 하나가 힙에서 약 1.1MB다(2026-10 실측: 봉 522개 + 지표 39종 + 5년 일봉
 * 1,357개; 봉 객체는 provider 히스토리 캐시와 공유되므로 대부분이 지표 배열이다).
 * 인트라데이 항목은 그보다 작다. 48개면 최악 ~55MB로 t4g.medium(4GB)에 부담이 없고,
 * 장중 동시에 뜨거운 종목(~30개 × 주 timeframe)을 덮는다.
 *
 * 재측정: `node --expose-gc`에서 서로 다른 종목 N개로 이 캐시를 채우기 전후에 `gc()` →
 * `process.memoryUsage().heapUsed`를 재고, 증가분 ÷ N이 항목 하나의 크기다.
 * (재확인: 대수는 ASG in-service 수, 사양은 launch template의 인스턴스 타입 —
 *  `aws autoscaling describe-auto-scaling-groups`로 본다.)
 */
export const BARS_MEMORY_MAX_ENTRIES = 48;

/**
 * fmpSymbol이 OHLCV 결과를 바꾸므로(예: '^SPX' vs 'SPX') 키에 포함. 세션도 공급자·오늘 봉의 처리·TTL을 바꾸므로 키에 넣는다:
 * 시장을 다르게 고른 읽기가 만든 항목을 다른 화면이 읽지 않는다. 호출부는 봉을 읽는 공급자와 같은 세션을 넘긴다.
 */
function buildBarsKey(
    symbol: string,
    timeframe: Timeframe,
    session: MarketSessionSpec,
    fmpSymbol?: string
): string {
    const market =
        session.kind === 'always-open' ? session.kind : session.timeZone;
    const suffix = fmpSymbol ? `:${fmpSymbol.toUpperCase()}` : '';
    return `bars:${market}:${symbol.toUpperCase()}:${timeframe}${suffix}`;
}

const barsMemory = createMemoryLru<BarsData>(BARS_MEMORY_MAX_ENTRIES);
const barsInFlight = createSingleFlight<BarsData>();

/**
 * OHLCV+지표를 메모리 → provider 순으로 가져온다.
 *
 * 캐시 레이어:
 *   1. React.cache — 요청 내 dedup(layout/page가 같은 TF prefetch 시 1회).
 *   2. 인스턴스 메모리 LRU(`BARS_MEMORY_MAX_ENTRIES`) — 시장 세션별 TTL
 *      (`barsMemoryTtlSeconds`: 장중 60초, 장외는 다음 개장까지, 한국 마감 뒤 얼마간은 `AWAITING_CLOSE_TTL_SECONDS`). 같은 키의 동시
 *      miss는 `createSingleFlight`로 한 번의 계산에 접힌다.
 *   3. provider(`CachedMarketDataProvider`)의 Redis 캐시 — 원재료 봉만 담는다. 일봉은
 *      세션마다 증분 갱신되는 히스토리(`bars:eodhist`) + 60초 시세 스냅샷(`quote:snapshot`, 오늘 봉 포함),
 *      인트라데이도 같은 모양(`bars:intrahist` + 오늘 tail)이라 장중 1분마다 다시
 *      받는 것은 작은 live 부분뿐이다.
 *
 * ## 왜 파생 값을 Redis에 두지 않는가
 *
 * 결과 전체(봉 + 지표 39종 + 5년 일봉)를 Redis에 60초 TTL로 두면 원본 ~658KB / zstd+base64 ~216KB를
 * 장중 활성 종목마다 **매분 다시 계산해 다시 SET**하고(2026-10 실측: 뜨거운 종목 ~30개면 하루
 * ~2.5GB egress), 클라이언트 `getBarsAction` 재조회도 같은 값을 매번 GET하게 된다. 그런데 이 값은
 * 원재료 봉의 순수 함수이고, 원재료는 이미 provider 계층에서 "무거운 과거(세션 롤 TTL) + 가벼운
 * 오늘(60초)"로 나뉘어 Redis에 있다. 그래서 파생 값은 인스턴스 메모리에만 두고, 매분 다시 받는 것은
 * 오늘 봉 하나로 줄인다. 지표 재계산은 일봉 기준 ~20ms다.
 *
 * 신선도 상한은 Redis TTL과 같은 값을 메모리 TTL로 쓴다. 예외는 한국 마감 직후다: 종가 체결을 기다리는 구간(`isAwaitingClosingQuotes`)이 끝난
 * 뒤에도 그 안에서 적힌 Redis 항목이 만료될 때까지 짧은 TTL을 이어 간다. 그러지 않으면 그 항목을 읽은 메모리가 종가
 * 없는 봉을 다음 개장까지 붙든다(`derivedCacheTtlSeconds`). 운영이 인스턴스 한 대라 교차 인스턴스 공유를
 * 잃는 비용은 롤링 배포 구간의 재계산 정도다. 옛 `bars:v2:<SYM>:<tf>` Redis 키는 더 이상 쓰지 않으며
 * TTL(최대 24h)로 저절로 사라진다.
 * (재확인: 대수는 ASG in-service 수, 사양은 launch template의 인스턴스 타입 —
 *  `aws autoscaling describe-auto-scaling-groups`로 본다.)
 *
 * 에러는 캐시하지 않는다(provider throw → 저장 전에 전파). 빈 봉도 캐시하지 않는다 —
 * transient 장애를 TTL 동안 굳히지 않도록.
 */
export const getCachedBarsWithIndicators = cache(
    async (
        provider: MarketDataProvider,
        symbol: string,
        timeframe: Timeframe,
        fmpSymbol?: string,
        session: MarketSessionSpec = US_EQUITY_SESSION
    ): Promise<BarsData> => {
        const key = buildBarsKey(symbol, timeframe, session, fmpSymbol);
        const hit = barsMemory.get(key);
        if (hit !== undefined) return hit;
        return barsInFlight.run(key, async () => {
            // TTL은 계산을 시작한 시각 기준으로 잰다.
            const ttlMs =
                barsMemoryTtlSeconds(timeframe, new Date(), session) *
                MS_PER_SECOND;
            // Retry(429/5xx + network)는 provider의 fmpGet(FMP_TRANSIENT_RETRY)에서 처리.
            const fresh = await fetchBarsWithIndicators(
                provider,
                symbol,
                timeframe,
                fmpSymbol
            );
            if (fresh.bars.length > 0) barsMemory.set(key, fresh, ttlMs);
            return fresh;
        });
    }
);

/** 테스트 전용 — 메모리 LRU와 in-flight 맵을 비운다. */
export function __resetBarsMemoryForTests(): void {
    __resetMemoryLruForTests(barsMemory);
    __resetSingleFlightForTests(barsInFlight);
}
