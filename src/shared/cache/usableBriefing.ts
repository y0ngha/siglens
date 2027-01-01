import 'server-only';
import {
    createCacheProvider,
    type CacheOptions,
    type CacheProvider,
} from '@y0ngha/siglens-core';
import { isRecord } from '@/shared/lib/isRecord';

/**
 * 브리핑에 보여 줄 요약이 있는가. core는 요약이 빠진 답도 빈 문자열로 정규화해 정상 결과로 돌려준다. Redis에서 읽은 옛 값도
 * 받으므로 모양을 가정하지 않는다.
 */
export function hasBriefingSummary(briefing: unknown): boolean {
    return (
        isRecord(briefing) &&
        typeof briefing.summary === 'string' &&
        briefing.summary.trim() !== ''
    );
}

/** 요약이 빈 브리핑은 생성 실패로 다룬다. */
export function assertBriefingSummary(briefing: unknown): void {
    if (!hasBriefingSummary(briefing)) {
        throw new Error('briefing has no summary');
    }
}

/** core가 저장하는 `{ briefing, generatedAt }` 봉투인데 요약이 비었는가. 잠금 토큰 같은 다른 값은 false다. */
function isEmptyBriefingEntry(value: unknown): boolean {
    return (
        isRecord(value) &&
        isRecord(value.briefing) &&
        !hasBriefingSummary(value.briefing)
    );
}

/** 요약이 빈 브리핑을 저장하지도 읽지도 않는 캐시. 나머지 값과 잠금은 그대로 넘긴다. */
export function skipEmptyBriefings(cache: CacheProvider): CacheProvider {
    const { setIfAbsent, deleteIfEquals } = cache;
    return {
        get: async <T>(key: string) => {
            const value = await cache.get<T>(key);
            return isEmptyBriefingEntry(value) ? null : value;
        },
        set: async (key, value, ttlSeconds) => {
            if (isEmptyBriefingEntry(value)) return;
            await cache.set(key, value, ttlSeconds);
        },
        delete: key => cache.delete(key),
        ...(setIfAbsent !== undefined && {
            // 제네릭 화살표 함수(`<T>(…) =>`)는 i18n 추출기가 JSX로 읽다 실패하므로 메서드로 쓴다.
            setIfAbsent<T>(key: string, value: T, ttlSeconds: number) {
                return setIfAbsent.call(cache, key, value, ttlSeconds);
            },
        }),
        ...(deleteIfEquals !== undefined && {
            deleteIfEquals: (key: string, value: string) =>
                deleteIfEquals.call(cache, key, value),
        }),
    };
}

/**
 * 브리핑 생성 옵션에 {@link skipEmptyBriefings} 캐시를 더한다.
 *
 * core는 요약이 빈 브리핑도 캐시하고(시장 1시간, 거시 하루) 브리핑에는 다이제스트의 `force` 같은 옵션이 없다. 캐시에서
 * 걸러야 대기가 끝난 뒤 같은 키로 다시 만들 수 있다. 캐시가 설정되지 않았으면 옵션을 그대로 돌려준다.
 */
export function withUsableBriefingCache<T extends object>(
    options: T
): T & CacheOptions {
    const cache = createCacheProvider();
    return cache === null
        ? options
        : { ...options, cache: skipEmptyBriefings(cache) };
}
