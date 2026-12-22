'use client';

import { useQuery } from '@tanstack/react-query';
import type {
    ModelId,
    OverallAnalysisResponse,
    Tier,
    Timeframe,
} from '@y0ngha/siglens-core';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { QUERY_KEYS } from '@/shared/config/queryConfig';
import { useStreamErrorMessages } from '@/shared/hooks/useStreamErrorMessages';
import { useCurrentLocale } from '@/shared/i18n/LocaleContext';
import type { WithPlain } from '@/shared/lib/plainEnvelope';
import type { OverallAnalysisState } from '../types';
import { deriveOverallState } from '../utils/deriveOverallState';
import { fetchOverallAnalysis } from '../utils/fetchOverallAnalysis';
import { fetchOverallPeek } from '../utils/fetchOverallPeek';
import { useMountScopedSeed } from './useMountScopedSeed';
import { useOverallRequestIntent } from './useOverallRequestIntent';

export interface UseOverallAnalysisReturn {
    state: OverallAnalysisState;
    /**
     * 분석을 시작하거나 오류 뒤 다시 시도한다. 일반 요청이라 캐시를 우회하지 않는다.
     * 이미 결과가 있거나 요청이 진행 중이면 아무것도 하지 않는다.
     */
    trigger: () => void;
    /**
     * 사용자가 누른 재분석. 재분석 **의도**만 보내고, 캐시 우회 여부는 서버가 쿨다운
     * 획득으로 정한다. 진행 중인 요청이 있으면 취소하지 않고 무시한다.
     */
    reanalyze: () => void;
}

/**
 * 종합 분석 훅. 쿼리가 둘이다.
 *
 * - **엿보기**(`GET /api/analysis/overall-peek`): 마운트하면 저장된 최근 분석이 있는지 묻는다. 저장소 읽기뿐이고
 *   입력 조회·생성이 없다. 적중하면 받기 버튼 없이 바로 보이고, 미스(`null`)도 성공 값으로
 *   세션 동안 담아 다시 묻지 않는다. 엿보기가 실패해도 오류 카드 대신 받기 버튼이다. SSR seed가
 *   마운트 key를 이미 채웠으면 묻지 않고, 크롤러·비색인 페이지(`isPeekAllowed`가 거짓)도 묻지 않는다.
 *   저장된 쉬운 글이 있으면 함께 오므로 처음 만든 사람이 본 화면과 같다. 쉬운 글은 분석보다 몇 초 늦게 저장되므로,
 *   쉬운 글 없이 온 답은 굳히지 않는다. 그런 seed는 마운트하면 한 번 더 묻고, 그런 엿보기는 탭에 다시 오면 다시 묻는다.
 * - **생성**(SSE): 사용자가 받기·다시 시도·다시 분석을 눌렀을 때만 돈다. 같은 key에 SSR seed가 있으면
 *   `initialData`로 채워 두고(생성 없음) 다시 분석만 받는다.
 *
 * 화면에는 생성 결과가 엿보기 결과보다 우선한다.
 */
export function useOverallAnalysis(
    symbol: string,
    companyName: string,
    timeframe: Timeframe,
    modelId: ModelId,
    /** 서버에서 peek로 미리 읽은 저장된 분석과 그 쉬운 글(SSR seed). 마운트 key에만 적용된다. */
    initialResult?: WithPlain<OverallAnalysisResponse>,
    /** 회원 "깊은 생각" 토글. 쿼리 키의 일부라 토글하면 별도 캐시 key로 분석한다. */
    reasoning = false,
    /**
     * `modelId`/`reasoning`이 확정값인지 여부 — 호출부에서
     * `useAnalysisSettingsHydrated()`로 넘긴다. 기본값 `true`는 단위 테스트용.
     */
    isSettingsHydrated = true,
    /**
     * 마운트 엿보기를 해도 되는지 — 호출부가 `useAiAutoRunAllowed(symbol).allowed`를 넘긴다. 거짓이면
     * 받기 버튼만 보인다. 기본값 `true`는 단위 테스트용.
     */
    isPeekAllowed = true,
    /**
     * 보는 사람의 tier(`useSymbolModel().tier`). 엿보기 캐시 키에 들어가 로그인·등급 변경 뒤 비회원 때의
     * 미스를 다시 쓰지 않는다. 기본값 `'free'`는 단위 테스트용.
     */
    viewerTier: Tier = 'free'
): UseOverallAnalysisReturn {
    const tError = useTranslations('shared.ui.analysisError');
    const streamMessages = useStreamErrorMessages();
    // 로케일이 키에 들어가야 ko에서 본 결과가 ja 화면에 재사용되지 않는다.
    const locale = useCurrentLocale();
    const intent = useOverallRequestIntent();
    const queryKey = QUERY_KEYS.overallAnalysis(
        symbol,
        companyName,
        timeframe,
        modelId,
        reasoning,
        locale
    );
    // 입력(queryKey)이 파생값이라 그 바로 뒤에 선언한다(HK-1 예외).
    const seed = useMountScopedSeed(queryKey, initialResult);
    const isGenerationEnabled =
        isSettingsHydrated &&
        (intent.isGenerationAuthorized || seed !== undefined);

    const query = useQuery({
        queryKey,
        queryFn: ({
            signal,
            queryKey: [
                ,
                qSymbol,
                qCompanyName,
                qTimeframe,
                qModelId,
                qReasoning,
            ],
        }) =>
            fetchOverallAnalysis(
                {
                    symbol: qSymbol,
                    companyName: qCompanyName,
                    timeframe: qTimeframe,
                    modelId: qModelId,
                    reasoning: qReasoning,
                    intent: intent.consumeIntent(),
                },
                streamMessages,
                signal
            ),
        enabled: isGenerationEnabled,
        retry: false,
        // 오류 뒤 창 포커스·재연결만으로 AI 분석이 다시 도는 것을 막는다.
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        staleTime: Infinity,
        initialData: seed,
        // 0이면 "받아 온 적 없음"이다. 이 값으로 seed와 생성 결과를 가른다(`staleTime`이 무한이라 다시 받지는 않는다).
        initialDataUpdatedAt: 0,
    });

    const isSeedComplete = seed !== undefined && seed.plain !== null;
    const isPeekEnabled =
        isSettingsHydrated && isPeekAllowed && !isSeedComplete;
    const peek = useQuery({
        queryKey: QUERY_KEYS.overallPeek(
            symbol,
            timeframe,
            modelId,
            reasoning,
            locale,
            viewerTier
        ),
        queryFn: ({ signal }) =>
            fetchOverallPeek(
                { symbol, timeframe, modelId, reasoning, locale },
                signal
            ),
        enabled: isPeekEnabled,
        retry: false,
        retryOnMount: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        // 미스(`null`)도 세션 동안 기억한다 — 탭을 오갈 때마다 다시 묻지 않는다. 쉬운 글만 빠진 답은 예외다(위 JSDoc).
        staleTime: ({ state }) => (state.data?.plain === null ? 0 : Infinity),
        gcTime: Infinity,
    });

    const { error, isFetching, refetch } = query;
    // 이 세션에서 만든 결과가 가장 우선이다. 쿼리에 담긴 seed는 앞선 마운트의 것일 수 있어 쓰지 않고, 지금 받은 seed를
    // 쓴다. seed에 쉬운 글이 없을 때만 엿보기가 앞선다 — 앞서 담아 둔 엿보기가 쉬운 글이 든 새 seed를 덮지 않게.
    const generated = query.dataUpdatedAt > 0 ? query.data : undefined;
    const stored = isSeedComplete ? seed : (peek.data ?? seed);
    const data = generated ?? stored;
    const isChecking = isPeekEnabled && peek.isPending;
    const fallbackMessage = tError('analysisFailed');
    const state = useMemo(
        () =>
            deriveOverallState({
                data,
                error,
                isFetching,
                isGenerationAuthorized: intent.isGenerationAuthorized,
                isChecking,
                fallbackMessage,
            }),
        [
            data,
            error,
            isFetching,
            intent.isGenerationAuthorized,
            isChecking,
            fallbackMessage,
        ]
    );

    const trigger = () => {
        if (data !== undefined) return;
        // 생성 요청이 이미 돌고 있으면 그대로 둔다(연타).
        if (isFetching && intent.hasAuthorizedGeneration()) return;
        intent.authorizeGeneration();
        // 꺼져 있던 쿼리는 허락으로 켜지는 순간 스스로 돈다. 이미 켜진 쿼리(오류 뒤)는 자동으로 다시
        // 돌지 않아 직접 다시 돌린다.
        if (isGenerationEnabled && !isFetching)
            void refetch({ cancelRefetch: false });
    };

    const reanalyze = () => {
        if (isFetching) return;
        intent.markReanalyze();
        void refetch({ cancelRefetch: false }).finally(intent.clearReanalyze);
    };

    return { state, trigger, reanalyze };
}
