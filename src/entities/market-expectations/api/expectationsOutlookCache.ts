import 'server-only';
import { unstable_cache } from 'next/cache';
import { loadExpectationsOutlook } from '@/entities/market-expectations/api/loadToolExpectations';
import { MARKET_EXPECTATIONS_CACHE_TAG } from '@/entities/market-expectations/lib/expectationsCacheTag';
import type { ExpectationsOutlook } from '@/entities/market-expectations/lib/expectationsToolView';
import { isOfflineBuild } from '@/shared/api/offlineBuild';
import { RELEASE_ID } from '@/shared/config/release';
import { SECONDS_PER_MINUTE } from '@/shared/config/time';

/** 캐시 안쪽에서 "보여 줄 것이 없다"를 알리는 신호. 던지면 데이터 캐시가 아무것도 저장하지 않는다. */
class NoOutlookToCacheError extends Error {
    constructor() {
        super('no outlook to cache');
        this.name = 'NoOutlookToCacheError';
    }
}

/**
 * 도구가 `outlook`을 읽는 값의 TTL. 화면(`expectationsStaticCache`)은 한 시간이지만 도구는 사용자 질문 시점의 값을 말하므로
 * 짧게 둔다. 5%p 구간이 바뀐 tick은 화면과 같은 `market-expectations` 태그로 먼저 비운다.
 */
const OUTLOOK_REVALIDATE_SECONDS = 15 * SECONDS_PER_MINUTE;

/**
 * 시장 요약·경제 도구의 `outlook`. 호출마다 저장소(Redis)를 읽지 않도록 데이터 캐시에 15분 둔다. 화면의 캐시는 구역 전체
 * 모양이라 재사용하지 않고, 같은 태그만 공유해 구간이 바뀌면 함께 비워진다. 비었으면 캐시에 남기지 않고(수집이 막 시작됐을
 * 때 `null`이 굳지 않게) `null`을 돌려준다. 읽기 실패는 그대로 던진다(호출한 도구가 기록하고 건너뛴다).
 */
export async function getExpectationsOutlookStatic(): Promise<ExpectationsOutlook | null> {
    if (isOfflineBuild()) return null;
    try {
        return await unstable_cache(
            async () => {
                const outlook = await loadExpectationsOutlook();
                if (outlook === null) throw new NoOutlookToCacheError();
                return outlook;
            },
            [MARKET_EXPECTATIONS_CACHE_TAG, 'outlook', RELEASE_ID],
            {
                revalidate: OUTLOOK_REVALIDATE_SECONDS,
                tags: [MARKET_EXPECTATIONS_CACHE_TAG],
            }
        )();
    } catch (error) {
        if (error instanceof NoOutlookToCacheError) return null;
        throw error;
    }
}
