import 'server-only';
import { unstable_cache } from 'next/cache';
import type { ExpectationsDisplay } from '@/entities/market-expectations/lib/displayModel';
import { MARKET_EXPECTATIONS_CACHE_TAG } from '@/entities/market-expectations/lib/expectationsCacheTag';
import { isOfflineBuild } from '@/shared/api/offlineBuild';
import { RELEASE_ID } from '@/shared/config/release';
import { SECONDS_PER_HOUR } from '@/shared/config/time';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';

/**
 * 읽기 결과. "보여 줄 것이 없다"와 "읽지 못했다"를 `null` 하나로 합치면 빈 화면이 한 시간 굳는다. 호출부는 둘 다 빈 화면으로
 * 보내되 `degraded`는 이 렌더의 재생성 주기를 짧게 건다.
 */
export type ExpectationsLoad =
    | { readonly status: 'found'; readonly value: ExpectationsDisplay }
    | { readonly status: 'missing' }
    | { readonly status: 'degraded' };

/** 캐시 **안쪽**에서 "비었다"를 알리는 신호. 던지면 데이터 캐시가 아무것도 저장하지 않는다. */
class NothingToCacheError extends Error {
    constructor() {
        super('nothing to cache');
        this.name = 'NothingToCacheError';
    }
}

/** 페이지 revalidate(1시간)와 맞춘 TTL. 구간이 바뀌면 태그가 먼저 무효화한다. */
const REVALIDATE_SECONDS = SECONDS_PER_HOUR;

/**
 * 화면 값을 데이터 캐시에 한 시간 둔다. 페이지는 ISR 정적 렌더라 캐시 밖 I/O는 렌더를 동적으로 바꾼다
 * (`src/app/CLAUDE.md` 축 1) — 저장소 읽기는 전부 `read` 안에서 한다. 구역이 하나도 없으면 캐시에 남기지 않는다
 * (수집이 막 시작됐거나 Redis가 비었을 때 빈 화면이 굳지 않게).
 *
 * `read`는 키에 들어가지 않는다. 호출부마다 같은 함수를 넘기는 것이 계약이다(`loadMarketExpectationsStatic`).
 */
export async function readExpectationsThroughCache(
    read: () => Promise<ExpectationsDisplay>
): Promise<ExpectationsLoad> {
    if (isOfflineBuild()) return { status: 'degraded' };
    try {
        const value = await unstable_cache(
            async () => {
                const display = await read();
                if (display.sections.length === 0) {
                    throw new NothingToCacheError();
                }
                return display;
            },
            [MARKET_EXPECTATIONS_CACHE_TAG, 'display', RELEASE_ID],
            {
                revalidate: REVALIDATE_SECONDS,
                tags: [MARKET_EXPECTATIONS_CACHE_TAG],
            }
        )();
        return { status: 'found', value };
    } catch (error) {
        if (error instanceof NothingToCacheError) return { status: 'missing' };
        console.error(
            '[market-expectations] display read failed:',
            redactDbErrorForLog(error)
        );
        return { status: 'degraded' };
    }
}
