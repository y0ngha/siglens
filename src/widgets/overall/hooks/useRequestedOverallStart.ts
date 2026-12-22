'use client';

import { useEffect, useEffectEvent, useSyncExternalStore } from 'react';
import type { OverallAnalysisState } from '../types';
import {
    clearOverallAnalysisRequest,
    hasOverallAnalysisRequest,
    holdOverallAnalysisRequest,
    subscribeOverallAnalysisRequest,
} from '../utils/overallAnalysisRequest';

interface UseRequestedOverallStartOptions {
    symbol: string;
    status: OverallAnalysisState['status'];
    /** 시작 버튼을 누를 수 있는 때인가(뉴스 카드 기다림이 끝났고 실패하지 않았다). */
    canStart: boolean;
    trigger: () => void;
}

/**
 * 앞 화면의 "종합 분석 보기"를 눌러 온 사람이면 저장된 분석이 없을 때 생성을 바로 시작한다. 뉴스 카드 준비를 기다리는
 * 동안에도 참을 돌려주므로 호출부는 꺼진 시작 버튼 대신 만드는 중 카드를 보여 준다.
 */
export function useRequestedOverallStart({
    symbol,
    status,
    canStart,
    trigger,
}: UseRequestedOverallStartOptions): boolean {
    const isRequested = useSyncExternalStore(
        subscribeOverallAnalysisRequest,
        () => hasOverallAnalysisRequest(symbol),
        () => false
    );
    const start = useEffectEvent(trigger);

    useEffect(
        () => (isRequested ? holdOverallAnalysisRequest() : undefined),
        [isRequested]
    );

    useEffect(() => {
        if (!isRequested || status === 'checking') return;
        if (status !== 'idle') {
            // 저장된 분석이 이미 보이거나 요청이 도는 중이다. 표식이 남으면 다음에 이 탭을 열 때 다시 쓰인다.
            clearOverallAnalysisRequest();
            return;
        }
        if (!canStart) return;
        start();
        clearOverallAnalysisRequest();
    }, [isRequested, status, canStart]);

    return isRequested;
}
