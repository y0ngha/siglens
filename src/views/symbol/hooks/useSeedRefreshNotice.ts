'use client';

import { useEffect, useState } from 'react';
import { MS_PER_SECOND } from '@/shared/config/time';
import type { SeedRefreshNotice } from '@/widgets/analysis/model/types';

/**
 * 조용한 요청이 이보다 오래 걸리면 캐시 히트가 아니라 새 분석을 만드는 중으로 본다. 분석 스트림은 생성 중이라는
 * 중간 신호를 보내지 않는다(`runAnalysisStream`은 `done`만 읽는다). 캐시 히트는 보통 1초 안에 끝나고 새 분석은
 * 수십 초가 걸리므로 그 사이에 둔다 — 히트에서 한 줄이 잠깐 떴다 사라지는 깜빡임을 만들지 않는다.
 */
export const SEED_REFRESH_SLOW_MS = 2 * MS_PER_SECOND;

/** "방금 새로 분석했어요"를 보이는 시간. 그 뒤에는 카드가 분석 시각을 다시 보인다("방금"이 낡지 않게). */
export const SEED_REPLACED_NOTICE_MS = 6 * MS_PER_SECOND;

/**
 * 캐시 seed 위의 조용한 갱신(`useAnalysis`의 `isSeedRequestInFlight`·`seedReplacedAt`)을 "한눈에 보기" 한 줄로 바꾼다.
 *
 * - 요청이 `SEED_REFRESH_SLOW_MS`보다 오래 걸리는 동안 `receiving`.
 * - 새로 만든 분석으로 seed를 바꾼 뒤 `SEED_REPLACED_NOTICE_MS` 동안 `replaced`(같은 분석 시각으로는 한 번만).
 * - 그 밖에는 `null`.
 */
export function useSeedRefreshNotice(
    isRequestInFlight: boolean,
    replacedAt: string | null
): SeedRefreshNotice | null {
    const [isSlow, setIsSlow] = useState(false);
    const [expiredReplacedAt, setExpiredReplacedAt] = useState<string | null>(
        null
    );

    // 요청이 끝나면 느림 표시도 끝난다 — 다음 요청은 처음부터 다시 잰다(렌더 중 조정, REACT.md#HK-4).
    if (!isRequestInFlight && isSlow) setIsSlow(false);

    useEffect(() => {
        if (!isRequestInFlight) return;
        const timeoutId = window.setTimeout(
            () => setIsSlow(true),
            SEED_REFRESH_SLOW_MS
        );
        return () => window.clearTimeout(timeoutId);
    }, [isRequestInFlight]);

    useEffect(() => {
        if (replacedAt === null) return;
        const timeoutId = window.setTimeout(
            () => setExpiredReplacedAt(replacedAt),
            SEED_REPLACED_NOTICE_MS
        );
        return () => window.clearTimeout(timeoutId);
    }, [replacedAt]);

    if (isRequestInFlight && isSlow) return 'receiving';
    if (replacedAt !== null && replacedAt !== expiredReplacedAt) {
        return 'replaced';
    }
    return null;
}
