import 'server-only';
import type { FilteredAnalysisResult } from '@y0ngha/siglens-core';
import { shortenRevalidateForRuntimeDegrade } from '@/shared/cache/buildDegradedRevalidate';
import { staticSymbolCache } from '@/shared/cache/staticSymbolCache';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import type { Locale } from '@/shared/i18n/locales';
import { isDynamicServerError } from '@/shared/lib/isDynamicServerError';
import { findPastAnalysis } from './findPastAnalysis';
import { PEEK_ANALYSIS_STATIC_REVALIDATE_SECONDS } from './peekAnalysisStaticCache';

/** 값 모양이 바뀌면 올린다(데이터 캐시가 배포를 넘어 공유된다). */
const CACHE_KEY = 'past-analysis-v1';

/**
 * 차트 탭 ISR HTML의 지난 분석 seed. 지금 창의 분석이 캐시에 없을 때(`peekAnalysisStatic` 미스)만 읽는다.
 *
 * 공유 HTML이라 늘 무료 등급으로 거른 값이다. 가격대는 클라이언트의 분석 요청이 보는 사람의 등급으로 채운다. DB 읽기는
 * 데이터 캐시 안에서만 하고(렌더 본문에서 읽으면 ISR이 동적으로 뒤집힌다), TTL은 라우트의 `revalidate`(6h)와 같다.
 *
 * 읽지 못하면 캐시에 남기지 않고 `null`로 이어 가며 그 렌더의 revalidate를 낮춘다. Next 제어 흐름 오류는 올린다.
 */
export async function peekPastAnalysisStatic(
    symbol: string,
    locale: Locale
): Promise<FilteredAnalysisResult | null> {
    const upper = symbol.toUpperCase();
    try {
        return await staticSymbolCache(
            [CACHE_KEY, upper, locale],
            upper,
            () => findPastAnalysis({ symbol: upper, locale, tier: 'free' }),
            [],
            PEEK_ANALYSIS_STATIC_REVALIDATE_SECONDS
        );
    } catch (error) {
        if (isDynamicServerError(error)) throw error;
        console.warn(
            '[peekPastAnalysisStatic] read failed, rendering without a past analysis:',
            redactDbErrorForLog(error)
        );
        await shortenRevalidateForRuntimeDegrade();
        return null;
    }
}
