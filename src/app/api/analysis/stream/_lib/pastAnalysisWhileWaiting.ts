import type { FilteredAnalysisResult } from '@y0ngha/siglens-core';
import {
    findPastAnalysis,
    type FindPastAnalysisInput,
} from '@/entities/analysis/server/findPastAnalysis';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import type { AnalysisMeter } from '@/shared/lib/types';

/**
 * 이보다 오래 걸리면 캐시 적중이 아니라 새 분석을 만드는 중으로 본다. 적중은 보통 수백 ms 안에 끝나므로, 적중한
 * 요청이 이력 테이블을 읽지 않게 그 뒤에 읽기 시작한다.
 */
export const PAST_ANALYSIS_DELAY_MS = 700;

/** 기다리는 동안 먼저 보내는 지난 분석. 본 결과와 같은 이름의 필드를 쓴다. */
export interface PastAnalysisPayload {
    result: FilteredAnalysisResult['result'];
    lockedInfoDepth: FilteredAnalysisResult['lockedInfoDepth'];
    meter?: AnalysisMeter;
}

interface PastAnalysisWhileWaitingInput extends FindPastAnalysisInput {
    /** 새 분석을 만드는 작업. 이것이 먼저 끝나면 읽지 않는다. */
    work: Promise<unknown>;
    /** 본 결과에 실릴 것과 같은 미터 판정. */
    meter: { readonly meter: AnalysisMeter } | Record<never, never>;
    /** 보낼 값이 정해졌을 때 부른다. 가격대를 이미 보여 준 요청은 뒤에 실패해도 오늘의 무료 공개를 쓴 것이다. */
    onReady: () => void;
}

/** `work`가 `PAST_ANALYSIS_DELAY_MS` 안에 끝났는가. */
function settlesSoon(work: Promise<unknown>): Promise<boolean> {
    return new Promise(resolve => {
        const timer = setTimeout(() => resolve(false), PAST_ANALYSIS_DELAY_MS);
        const settle = (): void => {
            clearTimeout(timer);
            resolve(true);
        };
        work.then(settle, settle);
    });
}

/**
 * 새 분석을 만드는 동안 먼저 보여 줄 지난 분석을 읽는다. 보는 사람의 등급(오늘의 무료 공개면 그 깊이)으로 걸러,
 * 만드는 데 30초쯤 걸리는 동안에도 볼 수 있는 가격대가 바로 보이게 한다. **던지지 않는다** — 없거나 읽지 못하면 `null`이다.
 */
export async function pastAnalysisWhileWaiting({
    work,
    meter,
    onReady,
    ...input
}: PastAnalysisWhileWaitingInput): Promise<PastAnalysisPayload | null> {
    if (await settlesSoon(work)) return null;
    try {
        const past = await findPastAnalysis(input);
        if (past === null) return null;
        onReady();
        return {
            result: past.result,
            lockedInfoDepth: past.lockedInfoDepth,
            ...meter,
        };
    } catch (error) {
        console.warn(
            '[streamAnalysisRoute] past analysis read failed:',
            redactDbErrorForLog(error)
        );
        return null;
    }
}
