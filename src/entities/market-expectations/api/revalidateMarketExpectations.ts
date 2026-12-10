import 'server-only';
import { revalidateTag } from 'next/cache';
import {
    detectBucketChange,
    type BucketSignature,
} from '@/entities/market-expectations/lib/bucketChange';
import { MARKET_EXPECTATIONS_CACHE_TAG } from '@/entities/market-expectations/lib/expectationsCacheTag';

/** `/market/expectations`의 데이터 캐시와 그 위의 ISR HTML을 새로 굽게 한다. */
export function revalidateMarketExpectations(): void {
    revalidateTag(MARKET_EXPECTATIONS_CACHE_TAG, 'max');
}

/**
 * 펄스 단계가 부르는 입구: 5%p 구간이 바뀌었을 때만 태그를 무효화한다. 바뀌었으면 `true`.
 *
 * 호출부(크론)는 이번 서명을 저장해 다음 tick에 `previous`로 넘긴다. 저장소가 서명을 잃으면(`null`) 바뀐 것으로
 * 세므로 한 번 더 굽는 것이 안전한 쪽이다. `revalidate`는 테스트가 갈아 끼운다.
 */
export function revalidateIfBucketChanged(
    previous: BucketSignature | null,
    next: BucketSignature,
    revalidate: () => void = revalidateMarketExpectations
): boolean {
    const { changed } = detectBucketChange(previous, next);
    if (changed) revalidate();
    return changed;
}
