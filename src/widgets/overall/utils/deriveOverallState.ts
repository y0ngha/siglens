import type { OverallAnalysisResponse } from '@y0ngha/siglens-core';
import { AwaitingInteractionError } from '@/shared/lib/AwaitingInteractionError';
import type { WithPlain } from '@/shared/lib/plainEnvelope';
import { AnalysisRateLimitedError } from '@/shared/lib/sse/analysisRateLimit';
import type {
    OverallAnalysisNotice,
    OverallAnalysisState,
    OverallErrorKind,
} from '../types';
import {
    OverallAnalysisError,
    OverallCooldownError,
    OverallLimitError,
} from './overallErrors';

export interface DeriveOverallStateInput {
    /** 쿼리가 들고 있는 마지막 결과. 재실행이 실패해도 React Query가 남겨 둔다. */
    data: WithPlain<OverallAnalysisResponse> | undefined;
    error: unknown;
    isFetching: boolean;
    /**
     * 사용자가 분석 생성을 요청했는지(받기·다시 시도·다시 분석). 아니면 도는 요청은 저장된
     * 분석이 있는지 보는 캐시 확인뿐이다.
     */
    isGenerationAuthorized: boolean;
    /** 마운트 엿보기(저장된 분석 확인)가 아직 답을 기다리는 중인지. */
    isChecking: boolean;
    /** `Error`가 아닌 값이 던져졌을 때 쓸 로케일 문구. */
    fallbackMessage: string;
}

function toNotice(
    error: unknown,
    fallbackMessage: string
): OverallAnalysisNotice | null {
    if (error === null || error instanceof AwaitingInteractionError)
        return null;
    const message = error instanceof Error ? error.message : fallbackMessage;
    return {
        kind: error instanceof OverallCooldownError ? 'cooldown' : 'failed',
        message,
    };
}

function toErrorKind(error: unknown): OverallErrorKind {
    // 일일 사용량 초과(core `limit_error`)도 지금 다시 눌러 봐야 같은 거절이다.
    if (error instanceof OverallLimitError)
        return { kind: 'rateLimited', offerSignup: false };
    if (!(error instanceof AnalysisRateLimitedError)) return { kind: 'failed' };
    const { audience, reason } = error.payload;
    return {
        kind: 'rateLimited',
        offerSignup: audience === 'guest' && reason === 'quota',
    };
}

/**
 * 쿼리 상태를 위젯이 분기하는 상태 유니온으로 바꾼다. **결과가 오류보다 먼저다** —
 * 재분석이 쿨다운이나 실패로 끝나도 보고 있던 분석은 그대로 두고 안내만 덧붙인다.
 *
 * 결과도 오류도 없을 때: 생성을 요청했으면 `submitting`, 마운트 엿보기가 답을 기다리면 `checking`,
 * 아니면 받기 버튼(`idle`)이다. 엿보기의 미스·실패는 여기로 오지 않는다(오류 카드 없이 `idle`).
 * 엿보기는 설정 하이드레이션 뒤에만 돌아서 서버 HTML에는 `checking`이 아니라 받기 버튼이 그려진다.
 */
export function deriveOverallState({
    data,
    error,
    isFetching,
    isGenerationAuthorized,
    isChecking,
    fallbackMessage,
}: DeriveOverallStateInput): OverallAnalysisState {
    if (data !== undefined)
        return {
            status: 'done',
            result: data.data,
            plain: data.plain,
            reanalyzing: isFetching,
            // 새 요청이 도는 동안 직전 실패 안내는 낡은 정보다.
            notice: isFetching ? null : toNotice(error, fallbackMessage),
        };

    if (error !== null) {
        // 생성 쿼리는 사용자가 요청했을 때만 돈다 — 도는 중이면 재시도다.
        if (isFetching) return { status: 'submitting' };
        if (error instanceof AwaitingInteractionError)
            return { status: 'idle' };
        return {
            status: 'error',
            error: error instanceof Error ? error.message : fallbackMessage,
            axis:
                error instanceof OverallAnalysisError ? error.axis : undefined,
            reason: toErrorKind(error),
        };
    }

    if (isGenerationAuthorized) return { status: 'submitting' };
    return isChecking ? { status: 'checking' } : { status: 'idle' };
}
