import 'server-only';
import type {
    AnalysisMarketContextKind,
    Timeframe,
} from '@y0ngha/siglens-core';
import { unstable_cache } from 'next/cache';
import {
    resolvePeekMarketOptions,
    type PeekMarketOptions,
} from '@/entities/market-expectations/api/resolvePeekMarketOptions';
import { MARKET_EXPECTATIONS_CACHE_TAG } from '@/entities/market-expectations/lib/expectationsCacheTag';
import { peekMarketContextDigest } from '@/entities/market-expectations/lib/peekMarketContextDigest';
import { isAnalysisMarketContextEnabled } from '@/shared/api/analysisMarketContextEnabled';
import { SECONDS_PER_HALF_DAY } from '@/shared/config/time';

/**
 * `[symbol]` 탭 ISR(6h·12h)을 끌어내리지 않도록 이 캐시를 읽는 탭 중 가장 긴 선언(overall 12h)과 맞춘다.
 * Next는 렌더 중 읽힌 모든 `unstable_cache`의 revalidate 최솟값으로 라우트 revalidate를 낮추므로 짧게 두면
 * 탭이 그 주기로 재생성된다. 신선도는 TTL이 아니라 `market-expectations` 태그(5pp 버킷 변화 때 무효화)와
 * 키의 UTC 날짜(하루 단위 이벤트 창 롤오버)가 맡는다. `symbolTabRevalidateClamp` 가드가 이 값을 읽는다.
 */
export const PEEK_MARKET_CONTEXT_REVALIDATE_SECONDS = SECONDS_PER_HALF_DAY;

export interface PeekMarketContextStatic {
    readonly marketOptions: PeekMarketOptions;
    /** 정적 peek 캐시 키에 넣을 지문. 맥락이 없으면 빈 문자열. */
    readonly digest: string;
}

const EMPTY: PeekMarketContextStatic = { marketOptions: {}, digest: '' };

export interface PeekMarketContextStaticParams {
    readonly symbol: string;
    readonly kind: AnalysisMarketContextKind;
    readonly timeframe: Timeframe;
}

/**
 * ISR 렌더 본문에서 부르는 peek용 시장 기대 맥락. 맥락 읽기는 Redis(Upstash, no-store fetch)라 렌더 본문에서 직접 읽으면
 * 페이지가 동적으로 뒤집힌다. 그래서 읽기와 지문 계산(= `now`를 읽는 일)을 모두 `unstable_cache` 안에 넣는다.
 * 스위치가 꺼져 있으면 캐시도 I/O도 `Date` 읽기도 없이 빈 값이다.
 *
 * 맥락은 자산 종류와 (코인이면) 심볼에 달려 있으므로 키에 심볼을 넣는다. 지문은 `kind`·`timeframe`마다 다르다.
 */
export async function getPeekMarketContextStatic(
    params: PeekMarketContextStaticParams
): Promise<PeekMarketContextStatic> {
    if (!isAnalysisMarketContextEnabled()) return EMPTY;
    const { symbol, kind, timeframe } = params;
    // 스위치가 켜진 경로에서만 시계를 읽는다. 키에 넣어 일 단위 이벤트 창이 매일 새로 계산되게 한다.
    const utcDate = new Date().toISOString().slice(0, 10);
    return unstable_cache(
        async (): Promise<PeekMarketContextStatic> => {
            const marketOptions = await resolvePeekMarketOptions(symbol);
            const digest = peekMarketContextDigest({
                ...marketOptions,
                kind,
                timeframe,
                now: new Date(),
            });
            return { marketOptions, digest };
        },
        ['peek-market-context-v2', symbol, kind, timeframe, utcDate],
        {
            revalidate: PEEK_MARKET_CONTEXT_REVALIDATE_SECONDS,
            tags: [MARKET_EXPECTATIONS_CACHE_TAG],
        }
    )();
}
