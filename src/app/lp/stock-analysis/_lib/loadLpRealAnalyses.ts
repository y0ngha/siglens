import 'server-only';
import { DrizzleAnalysisHistoryRepository } from '@/entities/analysis/analysisHistoryRepository';
import { maskShareableResultToFree } from '@/entities/analysis/lib/maskShareableResult';
import { SNAPSHOT_MAX_AGE_MS } from '@/entities/seo-snapshot/model';
import { shortenRevalidateForRuntimeDegrade } from '@/shared/cache/buildDegradedRevalidate';
import { staticSymbolCache } from '@/shared/cache/staticSymbolCache';
import { getDatabaseClient } from '@/shared/db/client';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { isDynamicServerError } from '@/shared/lib/isDynamicServerError';
import { buildLpRealAnalysis } from '@/views/lp/lib/realAnalysis';
import { LP_ANALYSIS_SUBJECTS } from '@/views/lp/lib/stockAnalysisContent';
import type { LpRealAnalysis } from '@/views/lp/lib/types';

/** 이 페이지 하나가 쓰는 캐시 스코프 키(`symbol:` 태그의 값) — 종목이 아니라 페이지 센티널이다. */
const LP_CACHE_SCOPE = '__LP_STOCK_ANALYSIS__';

/**
 * 값 모양(완성된 카드 배열)이 바뀌면 올린다 — 데이터 캐시가 배포를 넘어 공유되므로 옛 모양을 새 빌드가 읽지
 * 않게 한다(`staticSymbolCache` JSDoc).
 */
const LP_CACHE_KEY_PARTS = ['lp-real-analyses', 'v1'] as const;

/**
 * 캐시 경계 안쪽 읽기 — 카드까지 만들어 JSON 안전한 값만 캐시에 남긴다. **카드가 하나도 없으면 던진다**:
 * `findLatestShareable`은 DB 오류를 삼켜 빈 맵으로 돌려주므로, 빈 결과를 그대로 반환하면 오류가 페이지
 * revalidate(6h) 동안 "카드 없음"으로 굳는다. 던진 결과는 저장되지 않고 호출부가 degrade로 받는다.
 */
async function readCards(): Promise<LpRealAnalysis[]> {
    const { db } = getDatabaseClient();
    const rows = await new DrizzleAnalysisHistoryRepository(
        db
    ).findLatestShareable({
        symbols: LP_ANALYSIS_SUBJECTS.map(subject => subject.symbol),
        timeframe: '1Day',
        tab: 'technical',
        notBefore: new Date(Date.now() - SNAPSHOT_MAX_AGE_MS),
        // 카드 발췌는 분석 산문이라 한국어로 생성된 행만 쓴다(이 랜딩은 한국어 전용).
        locale: 'ko',
    });
    const cards = LP_ANALYSIS_SUBJECTS.flatMap(subject => {
        const row = rows.get(subject.symbol);
        // 이력 행은 회원 등급이 만들었을 수 있다 — 무료 등급 깊이로 걸러 진입·손절·목표가가 새지 않게 한다.
        const content =
            row === undefined ? null : maskShareableResultToFree(row.result);
        if (row === undefined || content === null) return [];
        const card = buildLpRealAnalysis(subject, {
            content,
            generatedAt: row.generatedAt,
        });
        return card === null ? [] : [card];
    });
    if (cards.length === 0) throw new Error('no usable lp analysis rows');
    return cards;
}

/**
 * 광고 랜딩의 모든 대상 종목의 최신 기술 분석으로 발췌 카드를 만든다(대상 순서). 쓸 수 있는 행이 없는 종목은 뺀다.
 *
 * 소스는 분석 이력(`analysis_history`)의 맞춤 아닌 최신 행(7일 이내)이다 — 프리웜이 technical 스냅샷을 더 이상
 * 굽지 않는다. 한 번의 쿼리로 전 종목을 읽고, 무료 등급으로 거른 뒤 카드를 만든다. 요청이든 빌드든 LLM을
 * 부르지 않는다. ISR 렌더 안이라 DB 읽기는 `staticSymbolCache`(= `unstable_cache`) 안에서만 한다.
 * `revalidateSeconds`는 페이지의 `revalidate` 리터럴과 같아야 한다.
 *
 * 읽기 실패와 빈 결과는 캐시에 남기지 않고 `[]`로 degrade하며, 그 렌더의 revalidate를 낮춰 6h 동안 빈
 * 카드가 굳지 않게 한다. Next 제어 흐름 오류는 그대로 올린다.
 */
export async function loadLpRealAnalyses(
    revalidateSeconds: number
): Promise<LpRealAnalysis[]> {
    try {
        return await staticSymbolCache(
            [
                ...LP_CACHE_KEY_PARTS,
                ...LP_ANALYSIS_SUBJECTS.map(subject => subject.symbol),
            ],
            LP_CACHE_SCOPE,
            readCards,
            [],
            revalidateSeconds
        );
    } catch (error) {
        if (isDynamicServerError(error)) throw error;
        console.warn(
            '[loadLpRealAnalyses] read failed, rendering without cards:',
            redactDbErrorForLog(error)
        );
        await shortenRevalidateForRuntimeDegrade();
        return [];
    }
}
