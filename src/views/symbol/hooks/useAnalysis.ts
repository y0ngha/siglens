'use client';

import { useMutation } from '@tanstack/react-query';
import type {
    AnalysisResponse,
    ModelId,
    Tier,
    TierInfoDepth,
    Timeframe,
} from '@y0ngha/siglens-core';
import {
    useCallback,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { getReanalyzeCooldownMs as fetchReanalyzeCooldownMs } from '@/entities/analysis/actions/getReanalyzeCooldownMs';
import { normalizeAnalysisResponse } from '@/entities/analysis/lib/normalizeAnalysisResponse';
import { useSymbolHolding } from '@/features/portfolio-holding/hooks/useSymbolHolding';
import { useStreamErrorMessages } from '@/shared/hooks/useStreamErrorMessages';
import type { MeterState } from '@/shared/lib/funnel/funnelEvents';
import { reportClientError } from '@/shared/lib/reportClientError';
import { runAnalysisStream } from '@/shared/lib/sse/runAnalysisStream';
// symbol-page → analysis는 허용된 하향 의존(views → widgets).
import type { CooldownNotice } from '@/widgets/analysis/model/types';
import {
    CACHE_HIT_COOLDOWN_MS,
    FREE_LOCKED_INFO_DEPTH,
    REANALYZE_COOLDOWN_MS,
    cooldownKeyOf,
    cooldownUntilFromNow,
    rethrowStreamError,
    toAnalysisOutcome,
    toPastAnalysis,
    type AnalysisSubmitOutcome,
    type AnalyzeMutationVariables,
    type RunAnalysisActionResult,
} from '../utils/analysisStream';

interface UseAnalysisOptions {
    symbol: string;
    companyName: string;
    /** latestTimeframeRef를 통해 analyzeAction 호출 시 최신 timeframe 값을 읽기 위한 채널 */
    timeframe: Timeframe;
    initialAnalysis: AnalysisResponse;
    initialLockedInfoDepth?: readonly TierInfoDepth[];
    /**
     * 서버에서 초기 AI 분석이 실패했는지 여부.
     * true이면 마운트 시 자동으로 재분석을 실행한다.
     */
    initialAnalysisFailed: boolean;
    /**
     * 서버가 읽은 진짜 분석(캐시 HIT 또는 최근 7일의 지난 분석)을 seed로 그렸는가(`page.tsx`). 생략하면 `false`.
     *
     * 참이면 seed를 결과로 바로 보인다. 마운트 재시도는 그대로 보내되 조용한 제출(`background`)이라 진행 화면을
     * 띄우지 않고 seed를 비우지 않으며, 결과가 오면 갈아 끼운다. seed는 늘 무료 등급으로 거른, 보유 맞춤이
     * 아닌 값이라(`peekAnalysisStatic`, 없으면 이력의 `peekPastAnalysisStatic`) 회원 결과나 비회원의 하루 무료 공개와 다를 수 있다 — 그래서
     * 조용한 요청이 끝날 때까지 `isSeedRefreshing`을 세워 잠긴 가격 줄을 자리표시로 두게 한다.
     * `initialAnalysisFailed`처럼 마운트 때 한 번만 읽는다.
     */
    hasCachedSeed?: boolean;
    /** seed가 지금 창의 분석이 아니라 지난 분석인가. 참이면 새 분석이 실패했을 때 알린다. 생략하면 `false`. */
    isPastSeed?: boolean;
    fmpSymbol?: string;
    /**
     * 타임프레임이 변경된 누적 횟수. SymbolPageClient에서 추적하여 전달한다.
     * Suspense remount 시 isInitialMount ref가 초기화되는 문제를 우회하기 위해
     * 마운트 바깥에서 변경 여부를 추적한다.
     * 0이면 초기 마운트, 1 이상이면 타임프레임 변경으로 인한 마운트다.
     */
    timeframeChangeCount: number;
    modelId?: ModelId;
    /**
     * useSelectedModel이 localStorage에서 저장된 모델을 읽어 hydration이 완료됐는지 여부.
     * false인 동안에는 초기 기본값(DEFAULT_MODEL)을 사용 중이므로
     * initialAnalysisFailed 자동 재분석과 model-change 재분석을 보류한다.
     * undefined이면 hydration 추적을 하지 않는다(하위 호환).
     */
    isModelHydrated?: boolean;
    /**
     * 효과적(tier-gated) "깊은 생각" reasoning 값. SymbolModelContext에서 온다 — 회원이 아니면 항상 `false`.
     */
    reasoning?: boolean;
    /**
     * useReasoningToggle의 localStorage read가 끝났는지 여부. isModelHydrated와
     * 동일한 목적 — hydration 중간에 스푸리어스 재분석이 트리거되지 않도록 한다.
     * undefined이면 hydration 추적을 하지 않는다(하위 호환).
     */
    isReasoningHydrated?: boolean;
    isTierHydrated?: boolean;
    tier?: Tier;
    /**
     * AI 분석을 생성까지 요청해도 되는지(`useAiAutoRunAllowed().allowed`).
     * undefined면 `true`(게이트 없음, 하위 호환).
     *
     * 영향을 받는 것은 **SSR 시드가 실패한 마운트의 자동 재시도 하나뿐**이다. `false`면
     * 그 재시도를 캐시 전용(`cacheOnly`)으로 보내고, 미스면 `isAwaitingInteraction`을
     * 세운 채 기다리다가 `true`가 되는 순간 일반 제출을 한 번 보낸다. 타임프레임·모델·
     * reasoning 변경과 재분석 버튼은 사용자 조작이라 게이트하지 않는다(그 조작이 곧 입력이다).
     */
    autoRunAllowed?: boolean;
}

/** `useAnalysis`가 돌려주는 분석 상태와 핸들러. */
export interface UseAnalysisResult {
    analysis: AnalysisResponse;
    /** 새 분석이 완료됐을 때만 값이 세팅됨. initialAnalysis 기반 초기 로드엔 null. */
    analysisResult: AnalysisResponse | null;
    lockedInfoDepth: readonly TierInfoDepth[];
    isAnalyzing: boolean;
    analysisError: string | null;
    handleReanalyze: () => void;
    /**
     * 재분석 쿨다운이 끝나는 시각(epoch ms). 0이면 쿨다운이 없다.
     * 남은 시간은 그것을 보여 주는 컴포넌트가 `useCountdownMs`로 센다 — 여기서 매초 깎으면
     * 이 훅을 쓰는 화면 전체가 쿨다운 내내 매초 다시 렌더된다.
     */
    reanalyzeCooldownUntil: number;
    /** 사용자가 쿨다운 중에 재분석 버튼을 눌렀을 때 갱신되는 알림. */
    cooldownNotice: CooldownNotice | null;
    /**
     * 평이화 산문. 없으면(`null`) `AnalysisPanel`이 토글을 렌더하지 않고 원본만
     * 보여준다 — 아무 일도 하지 않는 토글은 고장으로 읽힌다.
     */
    plain: string | null;
    /**
     * 서버가 THIS 제출에서 실제로 개인화(포지션 버킷) 캐시 키를 사용했는지 여부.
     * SSE 분석 라우트가 반환하는 `personalized` 플래그를 그대로
     * 미러링한다 — 홀딩 존재 여부가 아니라, 서버가 실제로 `:pos=<bucket>` 키로
     * 분석을 조회/제출했는지가 유일한 진실값이다. `AnalysisPanel`의 배지가 이
     * 값으로 게이트되어야 한다(holding 존재만으로는 안 됨 — 서버 쿼트 읽기 실패나
     * 자유 티어 등으로 홀딩이 있어도 no-bucket으로 디그레이드될 수 있다).
     */
    isPersonalized: boolean;
    /**
     * 서버가 이번 응답에 실은 하루 무료 공개 미터 판정. 미터가 적용되지 않았거나 아직
     * 응답이 없으면 `null`이다.
     */
    meter: MeterState | null;
    /**
     * 캐시에 분석이 없고 AI 자동 실행 게이트가 닫혀 생성을 미뤄 둔 상태.
     * 호출부는 "AI 분석 시작" 대기 화면을 보여 준다(`AiAnalysisAwaitingSection`).
     */
    isAwaitingInteraction: boolean;
    /**
     * 마지막 제출이 서버가 **새로 생성하지 않고 곧장 돌려준** 응답으로 끝났는지
     * (`cached` 히트, 또는 `reanalyze_cooldown` 거절로 직전 결과 복원).
     *
     * 진행 화면의 마무리 애니메이션(`useAnalysisProgress`의 `FINISHING_*` 상수 합)은 응답이
     * 온 뒤에도 약 9초를
     * 더 도는데, 회원은 tier 확정 직후 마운트 재제출(아래 tier effect)을 매 방문마다 보내고
     * 그 응답은 대부분 캐시 히트다. 이미 화면에 있던 분석을 9초간 가짜 진행 화면으로
     * 덮을 근거가 없으므로 호출부는 이 값이 참이면 마무리 애니메이션을 건너뛴다.
     */
    isInstantResponse: boolean;
    /**
     * 캐시 seed(`hasCachedSeed`) 위의 조용한 갱신이 아직 끝나지 않았는가(설정 하이드레이션을 기다리는 구간 포함).
     * 끝나기 전까지 seed의 잠긴 가격 줄은 "회원 전용" 대신 자리표시다 — 회원 결과나 오늘의 무료 공개가 오면
     * 값이 되므로 "회원 전용"이 떴다가 값으로 바뀌는 깜빡임을 만들지 않는다. seed가 없으면 늘 `false`다.
     */
    isSeedRefreshing: boolean;
    /** 조용한 제출이 서버로 나가 응답을 기다리는 중인가. 오래 걸리면 호출부가 새 분석이 도는 중이라고 알린다. */
    isSeedRequestInFlight: boolean;
    /**
     * 조용한 제출이 **새로 만든**(`done`) 분석으로 seed를 바꿔 끼웠고 그 분석 시각이 seed와 다르면, 그 분석 시각.
     * 그 밖에는 `null`이다(캐시 히트로 같은 분석이거나, 다음 제출이 시작됨). 호출부가 새로 분석했다고 한 번
     * 보인다. 캐시 히트(`cached`)는 시각이 달라도 방금 만든 분석이 아니라 싣지 않는다.
     */
    seedReplacedAt: string | null;
    /**
     * 서버 쿨다운 진실값을 (아직 안 읽었으면) 읽는다. 재분석 버튼에 포인터가 올라가거나
     * 포커스가 갈 때 부른다 — 근거는 아래 쿨다운 동기화 주석.
     */
    syncReanalyzeCooldown: () => void;
}

/**
 * 기술적 분석 상태 머신. SSR seed(`initialAnalysis`)로 시작해, 하이드레이션·tier·모델·reasoning·
 * 타임프레임·보유 평단이 바뀌면 SSE 제출을 다시 보내고, 재분석 쿨다운은 서버가 단독으로 판정한다.
 */
export function useAnalysis({
    symbol,
    companyName,
    timeframe,
    initialAnalysis,
    initialLockedInfoDepth = [],
    initialAnalysisFailed,
    hasCachedSeed = false,
    isPastSeed = false,
    fmpSymbol,
    timeframeChangeCount,
    modelId,
    isModelHydrated,
    reasoning,
    isReasoningHydrated,
    isTierHydrated,
    tier,
    autoRunAllowed = true,
}: UseAnalysisOptions): UseAnalysisResult {
    const streamMessages = useStreamErrorMessages();
    // 1. useState
    const [analysisResult, setAnalysisResult] =
        useState<AnalysisResponse | null>(null);
    const [lockedInfoDepth, setLockedInfoDepth] = useState<
        readonly TierInfoDepth[]
    >(initialLockedInfoDepth);
    const [reanalyzeCooldownUntil, setReanalyzeCooldownUntil] =
        useState<number>(0);
    /** 카운트다운이 가리키는 `symbol|timeframe`. 바뀌면 이전 대상의 카운트다운을 버린다. */
    const [cooldownTargetKey, setCooldownTargetKey] = useState(() =>
        cooldownKeyOf(symbol, timeframe)
    );
    const [cooldownNotice, setCooldownNotice] = useState<CooldownNotice | null>(
        null
    );
    /**
     * 평이화("쉽게보기") 산문. SSE 라우트가 분석 결과와 함께 내려준다.
     *
     * 재작성이 실패하면 라우트가 `null`을 싣는다 — 그때는 토글을 렌더하지 않고
     * 원본만 보여준다. 롤링 배포 중 구버전 인스턴스는 필드 자체를 안 보내므로
     * `undefined`도 같은 의미로 처리한다.
     */
    const [plain, setPlain] = useState<string | null>(null);
    // 서버가 THIS 제출에서 개인화(포지션 버킷) 캐시 키를 실제로 썼는지 여부.
    // SSE 분석 라우트의 `personalized` 플래그를 그대로 미러링 — 배지의
    // 유일한 진실값.
    const [isPersonalized, setIsPersonalized] = useState(false);
    const [meter, setMeter] = useState<MeterState | null>(null);
    const [isAwaitingInteraction, setIsAwaitingInteraction] = useState(false);
    /**
     * 도는 제출이 먼저 보내 준 지난 분석을 보이는 중인가. 참이면 화면에 볼 결과가 있으므로 진행 화면을 띄우지 않고,
     * 가격대가 이미 보는 사람의 등급으로 걸러져 있어 자리표시도 두지 않는다. 다음 제출이 시작되면 내려간다.
     */
    const [isPastShown, setIsPastShown] = useState(false);
    /**
     * onMutate가 화면을 비우기 직전의 상태 스냅샷.
     *
     * 서버가 `reanalyze_cooldown`으로 거절하면 새 결과가 오지 않으므로, 이 값으로
     * 되돌려 사용자가 보고 있던 분석을 잃지 않게 한다. ref인 이유: 렌더에 쓰이지 않고
     * mutation 콜백 사이에서만 전달되는 값이라 state로 두면 불필요한 렌더가 생긴다.
     */
    const previousStateRef = useRef<{
        result: AnalysisResponse | null;
        personalized: boolean;
        /**
         * 평이화 산문도 함께 스냅샷한다. 담지 않으면 쿨다운으로 거절됐을 때
         * `analysisResult`만 복원되고 `plain`은 `onMutate`가 비운 `null`로 남아,
         * **같은 분석을 보고 있는데 쉽게보기 토글만 사라진다**.
         */
        plain: string | null;
    } | null>(null);
    // onMutate는 렌더 스코프 밖에서 실행되므로 최신 값을 ref로 미러링한다
    // (갱신은 아래 useLayoutEffect에서 — 렌더 중 ref 쓰기는 금지).
    const analysisResultRef = useRef<AnalysisResponse | null>(analysisResult);
    const isPersonalizedRef = useRef(isPersonalized);
    const isPastShownRef = useRef(isPastShown);
    const plainRef = useRef<string | null>(plain);
    // 초기 마운트 시 서버 분석 실패 여부를 캡처한다.
    // useState 초기화로 마운트 시 1회만 평가되며, 이후 prop 변경이 있어도 갱신되지 않는다.
    // useRef를 쓰지 않는 이유: 렌더 중 접근이 필요해 react-hooks/refs 룰을 위반하기 때문.
    const [initialAnalysisFailedAtMount] = useState(initialAnalysisFailed);
    // 같은 이유로 캐시 seed 여부도 마운트 때 한 번만 캡처한다.
    const [hasCachedSeedAtMount] = useState(hasCachedSeed);
    /**
     * 마운트 뒤 첫 제출이 끝났는가(성공·실패·중단 모두). seed 위의 조용한 갱신이 끝났다는 뜻으로 쓴다 — 게이트가
     * 닫혀 캐시 전용 조회로 갔거나, 다른 제출(타임프레임·tier 변경)이 조용한 제출을 끊고 들어온 경우도 끝난 것이다.
     * 그 뒤의 화면은 그 제출들의 상태(`isAnalyzing`)가 맡는다.
     */
    const [isFirstSubmitSettled, setIsFirstSubmitSettled] = useState(false);
    const [seedReplacedAt, setSeedReplacedAt] = useState<string | null>(null);

    // 2. useRef
    const latestRef = useRef<{
        symbol: string;
        companyName: string;
        fmpSymbol?: string;
    }>({
        symbol,
        companyName,
        fmpSymbol,
    });
    const latestTimeframeRef = useRef<Timeframe>(timeframe);
    const latestModelIdRef = useRef<ModelId | undefined>(modelId);
    const latestReasoningRef = useRef<boolean | undefined>(reasoning);
    const latestTierRef = useRef<Tier | undefined>(tier);
    // onSuccess(렌더 스코프 밖)가 새 결과를 seed와 비교하려고 읽는다.
    const latestSeedAnalyzedAtRef = useRef<string | undefined>(
        initialAnalysis.analyzedAt
    );
    const prevTimeframeChangeCountRef = useRef(0);
    /**
     * 서버 쿨다운을 마지막으로 읽은 `symbol|timeframe`. 같은 키로는 다시 읽지 않는다 —
     * 버튼 위를 오갈 때마다 Server Action이 줄을 서지 않게.
     */
    const cooldownSyncedKeyRef = useRef<string | null>(null);
    /**
     * 지금 보고 있는 `symbol|timeframe`(커밋된 렌더 기준). 늦게 온 쿨다운 응답이 여전히 그
     * 대상의 것인지 판정하고, 대상이 바뀌면 `cooldownSyncedKeyRef`를 비워 돌아왔을 때 다시
     * 읽게 한다 — 렌더 중에는 ref를 쓸 수 없어 아래 useLayoutEffect가 갱신한다.
     */
    const currentCooldownKeyRef = useRef(cooldownTargetKey);
    /**
     * SSR 시드 실패 시 마운트 재시도의 게이트 단계. `cache_only`는 게이트가 닫힌 채
     * 캐시만 물어본 상태이고, 그 조회가 HIT이면 `done`이 된다. 게이트가 닫혀 있는
     * 동안의 중복 조회와, 열린 직후 이미 받은 분석을 다시 제출하는 것만 막는다 —
     * 게이트가 열려 있을 때의 기존 동작(deps가 바뀌면 다시 제출)은 건드리지 않는다.
     */
    const mountRetryPhaseRef = useRef<'pending' | 'cache_only' | 'done'>(
        'pending'
    );
    const prevAutoRunAllowedRef = useRef(autoRunAllowed);
    const prevModelIdRef = useRef<ModelId | undefined>(modelId);
    const prevReasoningRef = useRef<boolean | undefined>(reasoning);
    const prevTierRef = useRef<Tier | undefined>(tier);
    const hasHandledTierHydrationRef = useRef(isTierHydrated !== false);
    /**
     * localStorage hydration으로 인한 model 변경(마운트 직후 DEFAULT_MODEL → 저장값)을
     * 사용자 의도 변경과 구분하기 위한 플래그.
     * isModelHydrated가 처음 true가 됐을 때 prevModelIdRef를 동기화한 뒤 true로 설정한다.
     */
    const hasHandledModelHydrationRef = useRef(
        isModelHydrated !== false // undefined(추적 안 함)이면 처음부터 true로 취급
    );
    /**
     * localStorage hydration으로 인한 reasoning 변경(마운트 직후 false → 저장값)을
     * 사용자 의도 변경과 구분하기 위한 플래그. hasHandledModelHydrationRef와 동일 패턴.
     */
    const hasHandledReasoningHydrationRef = useRef(
        isReasoningHydrated !== false // undefined(추적 안 함)이면 처음부터 true로 취급
    );
    /**
     * In-flight SSE AbortController. Aborted on unmount and replaced on each
     * new submit so a queued (not-yet-started) mutation cannot race with the
     * just-started one's stream.
     */
    const streamAbortRef = useRef<AbortController | null>(null);

    // 3. useMutation — submit
    const {
        data: submitData,
        error: submitError,
        isPending: isSubmitting,
        variables: submitVariables,
        reset,
        mutate,
    } = useMutation<AnalysisSubmitOutcome, Error, AnalyzeMutationVariables>({
        mutationFn: ({
            force: mutForce,
            symbol: mutSymbol,
            companyName: mutCompanyName,
            fmpSymbol: mutFmpSymbol,
            modelId: mutModelId,
            reasoning: mutReasoning,
            cacheOnly: mutCacheOnly,
        }) => {
            /**
             * Cancel any still-open SSE connection from a previous submit before
             * starting a new one. Without this, a slow prior request can race the
             * current mutation's onSuccess and write stale data.
             */
            streamAbortRef.current?.abort();
            const controller = new AbortController();
            streamAbortRef.current = controller;

            return runAnalysisStream<RunAnalysisActionResult>({
                messages: streamMessages,
                type: 'technical',
                // `force`(캐시 우회) 자체는 보내지 않는다 — 인증 없는 공개 라우트라
                // 클라이언트가 우회를 지시할 수 있으면 누구나 서버 키로 LLM을 무제한
                // 태울 수 있다. 대신 **의도**(`reanalyze`)만 보내고, 서버가 재분석
                // 쿨다운을 획득했을 때만 실제로 우회한다.
                params: {
                    symbol: mutSymbol,
                    companyName: mutCompanyName,
                    timeframe: latestTimeframeRef.current,
                    fmpSymbol: mutFmpSymbol,
                    modelId: mutModelId,
                    reasoning: mutReasoning,
                    ...(mutForce ? { reanalyze: true } : {}),
                    ...(mutCacheOnly ? { cacheOnly: true } : {}),
                },
                signal: controller.signal,
                onPast: payload => {
                    // 그사이 새 제출이 시작됐으면 그 화면의 값이 아니다.
                    if (streamAbortRef.current !== controller) return;
                    const past = toPastAnalysis(payload);
                    if (past === null) return;
                    setAnalysisResult(past.result);
                    setLockedInfoDepth(past.lockedInfoDepth);
                    setMeter(past.meter);
                    setIsPastShown(true);
                },
            })
                .then(result => toAnalysisOutcome(result, streamMessages))
                .catch((err: unknown) =>
                    rethrowStreamError(err, streamMessages)
                );
        },
        onMutate: variables => {
            // 대기 상태는 "캐시 미스, 입력을 기다리는 중"이라는 뜻이라 그 입력으로 시작한
            // 제출보다 오래 남으면 안 된다. 여기서 내리지 않으면 뒤이은 제출이 실패했을 때
            // 오류 배너 대신 이미 열린 게이트의 "AI 분석 시작" 버튼이 남는다.
            setIsAwaitingInteraction(false);
            setIsPastShown(false);
            // 조용한 제출은 서버가 그린 캐시 seed 위에서 돈다. 보고 있는 결과·쉽게보기·배지·미터를 비우지 않고,
            // 결과가 오면 onSuccess가 갈아 끼운다(비우면 seed가 사라졌다가 같은 분석으로 다시 그려진다).
            if (variables.background === true) return;
            // 다른 제출이 시작됐다 — 직전 조용한 갱신의 "방금 새로 분석했어요"는 더 이상 이 화면의 일이 아니다.
            setSeedReplacedAt(null);
            // 서버가 쿨다운을 이유로 새 분석을 거절할 수 있다(`reanalyze_cooldown`).
            // 그 경우 화면을 비운 채 아무 결과도 오지 않으므로, 되돌릴 수 있도록
            // 직전 상태를 스냅샷해 둔다.
            previousStateRef.current = {
                result: analysisResultRef.current,
                personalized: isPersonalizedRef.current,
                plain: plainRef.current,
            };
            setAnalysisResult(null);
            // 이전 결과의 평이화 산문은 새 제출과 무관하다. 지우지 않으면 새 분석이
            // 도착하기 전까지 이전 종목/타임프레임의 글이 쉽게보기에 남는다.
            setPlain(null);
            // 새 제출이 시작됨 — 이전 결과의 personalized 여부는 더 이상 유효하지
            // 않다. 새 서버 응답이 올 때까지 false로 되돌린다.
            setIsPersonalized(false);
            setMeter(null);
        },
        onSuccess: (data, variables) => {
            if (data.status === 'miss_no_trigger') {
                setIsAwaitingInteraction(true);
                return;
            }
            if (data.status === 'cached' || data.status === 'done') {
                setIsAwaitingInteraction(false);
                if (variables.cacheOnly === true) {
                    mountRetryPhaseRef.current = 'done';
                }
                setIsPersonalized(data.personalized ?? false);
                setMeter(data.meter?.state ?? null);
                // 이 가드는 하이드레이션 레이스(회원→비회원 전환) 대비다. 서버가 오늘의
                // 무료 공개 종목으로 판정했다면(`meter.state === 'revealed'`) 잠금 목록이
                // 비어 있는 것이 정상이므로 서버 값을 그대로 쓴다.
                if (
                    latestTierRef.current === 'free' &&
                    data.meter?.state !== 'revealed' &&
                    (data.lockedInfoDepth?.length ?? 0) === 0
                ) {
                    setAnalysisResult(null);
                    setLockedInfoDepth(FREE_LOCKED_INFO_DEPTH);
                    setPlain(null);
                    return;
                }
                const nextResult = normalizeAnalysisResponse(data.result);
                setAnalysisResult(nextResult);
                // 조용한 갱신이 새로 만든 분석으로 seed를 바꿨다 — 화면이 한 번 알린다. 캐시 히트는 시각이 달라도
                // 방금 만든 분석이 아니므로(회원 키의 오래된 항목 등) 알리지 않는다.
                if (
                    (variables.background === true || isPastShownRef.current) &&
                    data.status === 'done' &&
                    nextResult.analyzedAt !== undefined &&
                    nextResult.analyzedAt !== latestSeedAnalyzedAtRef.current
                ) {
                    setSeedReplacedAt(nextResult.analyzedAt);
                }
                setPlain(data.plain ?? null);
                // 롤링 배포 중 구버전 인스턴스가 lockedInfoDepth 필드 자체가 없는
                // 레거시 응답을 돌려줄 수 있다. free 분기는 위에서 이미 처리했으므로
                // 여기 도달하는 member/pro 호출자에게 undefined가 그대로 저장되면
                // AnalysisPanel 등 하위 소비자의 .length 접근이 크래시한다.
                setLockedInfoDepth(data.lockedInfoDepth ?? []);
                // force 경로는 정상 5분 쿨다운, 일반 캐시 히트/신규 LLM 결과는
                // 짧은 쿨다운(30s) — 같은 결과 즉시 재호출로 인한 스팸 방지.
                const until = cooldownUntilFromNow(
                    variables.force
                        ? REANALYZE_COOLDOWN_MS
                        : CACHE_HIT_COOLDOWN_MS
                );
                setReanalyzeCooldownUntil(prev => Math.max(prev, until));
            } else if (data.status === 'reanalyze_cooldown') {
                // 서버가 쿨다운을 못 잡았다 — 새 분석은 없다. onMutate가 비워 둔 화면을
                // 직전 결과로 되돌린 뒤 남은 시간만 알린다(비우고 끝내면 사용자가
                // 재분석을 눌렀다는 이유로 보고 있던 분석을 잃는다).
                const previous = previousStateRef.current;
                if (previous !== null) {
                    setAnalysisResult(previous.result);
                    setIsPersonalized(previous.personalized);
                    setPlain(previous.plain);
                }
                setReanalyzeCooldownUntil(
                    cooldownUntilFromNow(data.remainingMs)
                );
                setCooldownNotice({
                    nonce: Date.now(),
                    remainingMs: data.remainingMs,
                });
            }
        },
        onError: (error, { force, background }) => {
            // 조용한 갱신의 실패는 보고 있는 것이 지금 창의 분석이면 화면에 띄우지 않고, 지난 분석이면 띄운다(아래
            // `analysisError`). 어느 쪽이든 서버 로그로 보낸다(`reportClientError`, 페이지 로드당 상한이 있다). 다른 제출이 끊고 들어와
            // 중단된 경우(AbortError)는 실패가 아니라 보내지 않는다.
            if (background === true && error.name !== 'AbortError') {
                reportClientError(error, 'useAnalysis.backgroundRefresh');
            }
            // 쿨다운 **해제는 서버가 한다**(라우트의 `releaseOnFailure`). 여기서 하면
            // (a) 클라이언트가 호출 가능한 공개 액션이 필요해져 "해제 → 재요청" 루프로
            // 쿨다운이 무력화되고, (b) 새 제출이 이전 스트림을 abort할 때도 onError가
            // 도는데 그건 서버 작업이 살아 있는 상태라 해제 대상이 아니다.
            // 여기서는 카운트다운 표시만 되돌린다.
            if (!force) return;
            setReanalyzeCooldownUntil(0);
        },
        onSettled: () => {
            setIsFirstSubmitSettled(true);
        },
    });

    // 4. useSymbolHolding — source of the member's holding for THIS symbol. The SSR
    // `initialAnalysis` seed on mount is the shared no-bucket peek — a static
    // ISR page (`src/app/[locale]/[symbol]/page.tsx`'s `peekAnalysisStatic`) can't read
    // the member's cookie, so that seed is NEVER personalized. A member's
    // personalized analysis only ever arrives via a CLIENT re-submit: the
    // tier-hydration effect below forces one on mount for members
    // (`tier !== 'free'`), and this hook additionally catches a *later*
    // holding edit (the member sets/edits their avg via the holding chip
    // while already viewing the page) via its own effect below.
    const {
        holding,
        isHydrated: isHoldingHydrated,
        isLoading: isHoldingLoading,
    } = useSymbolHolding(symbol);
    // "Resolved" gates out two race windows: the query hasn't hydrated yet
    // (isHoldingHydrated===false), and a client-side symbol nav that
    // re-triggers isLoading on the shared holdings query. Treating an avg
    // value as authoritative before this is true risks a premature
    // no-bucket restart immediately followed by a bucketed one.
    const isHoldingResolved = isHoldingHydrated && !isHoldingLoading;
    const holdingAvgPrice = holding?.averagePrice ?? null;
    const prevHoldingAvgPriceRef = useRef<string | null>(holdingAvgPrice);
    const hasHandledHoldingHydrationRef = useRef(false);
    // `useSymbolHolding` reads from a SINGLE, non-symbol-keyed React Query
    // (`QUERY_KEYS.portfolioHoldings()`) and `.find()`s the current symbol out
    // of the full list — it is NOT re-fetched per symbol. On a client-side nav
    // from symbol X to symbol Y, `isLoading` can stay `false` throughout (the
    // list is already warm) while the derived `holdingAvgPrice` VALUE changes
    // (X's avg → Y's avg-or-none) on the very same render as `symbol`. Without
    // this ref, that reads as "the avg changed" and fires a spurious extra
    // `restartAnalysis()` on top of the tier-hydration effect's own re-submit
    // for Y — a redundant second submit+poll racing the first.
    const prevHoldingSymbolRef = useRef(symbol);

    // `@y0ngha/siglens-core`가 부분 응답(누락된 배열/객체)을 돌려줄 수 있으므로
    // 소스에서 1회 정규화해 타입 계약을 런타임에서 다시 보장한다. 이 결과를
    // AnalysisPanel·buildExpertAnalysisReport·useAnalysisDerivedData가 공유한다.
    // (훅은 파생 변수보다 먼저 선언 — REACT.md#HK-1)
    const analysis = useMemo(
        () => normalizeAnalysisResponse(analysisResult ?? initialAnalysis),
        [analysisResult, initialAnalysis]
    );

    /**
     * 서버 쿨다운 진실값을 재분석 버튼에 다가갈 때 한 번 읽는다.
     *
     * 마운트마다 읽으면 게스트와 크롤러 렌더를 포함해 **모든 차트 조회**마다 Server Action이
     * 나가고, Server Action은 한 번에 하나씩만 나가므로 같은 시점의 다른 액션을 한 왕복만큼
     * 민다. 쿨다운 값이 쓰이는 곳은 재분석
     * 버튼 하나뿐이고, 버튼을 그냥 눌러도 서버가 `reanalyze_cooldown`으로 남은 시간을 돌려준다
     * (onSuccess) — 미리 읽는 것은 버튼에 카운트다운을 먼저 띄우기 위한 표시용이다.
     *
     * tier 확정 전에는 읽지 않는다: 그 구간에는 버튼이 동작하지 않고(`handleReanalyze`),
     * 이 요청이 `currentUser`보다 먼저 줄을 서면 첫 분석 요청이 한 왕복 늦어진다.
     *
     * 대상 키는 아래 파생 변수 `cooldownKey`와 같은 `cooldownKeyOf`로 만든다 — 훅 순서
     * (REACT.md#HK-1)상 useCallback이 파생 변수보다 먼저 와야 해서 안에서 직접 만든다.
     */
    const syncReanalyzeCooldown = useCallback((): void => {
        if (isTierHydrated === false) return;
        const syncKey = cooldownKeyOf(symbol, timeframe);
        if (cooldownSyncedKeyRef.current === syncKey) return;
        cooldownSyncedKeyRef.current = syncKey;
        fetchReanalyzeCooldownMs(symbol, timeframe)
            .then(remaining => {
                // 응답이 오는 사이 보고 있는 종목·타임프레임이 바뀌었으면 버린다.
                if (currentCooldownKeyRef.current !== syncKey) return;
                setReanalyzeCooldownUntil(cooldownUntilFromNow(remaining));
            })
            .catch(() => {
                // 액션 자체가 실패(네트워크)하면 다음 접근 때 다시 읽게 한다.
                // 표시용 값이라 사용자에게 알릴 것은 없다 — 버튼을 누르면 서버가 판정한다.
                if (cooldownSyncedKeyRef.current === syncKey) {
                    cooldownSyncedKeyRef.current = null;
                }
            });
    }, [isTierHydrated, symbol, timeframe]);

    // 5. Derived variables
    // 캐시 전용 제출(게이트가 닫힌 마운트 재시도)은 생성이 아니라 캐시 조회라 "분석 중"
    // 진행 화면을 띄우지 않는다 — HIT이면 바로 결과, 미스면 대기 화면으로 넘어간다.
    const isCacheOnlySubmit = submitVariables?.cacheOnly === true;
    // 조용한 제출(캐시 seed가 이미 화면에 있는 마운트 재시도)도 진행 화면을 띄우지 않는다 — seed가 결과로 보이는 동안
    // 뒤에서 최신 분석을 받는다.
    const isBackgroundSubmit = submitVariables?.background === true;
    // 마운트 재시도가 설정 하이드레이션을 기다리는 구간.
    const isMountRetryWaiting =
        initialAnalysisFailedAtMount &&
        autoRunAllowed &&
        (isModelHydrated === false ||
            isReasoningHydrated === false ||
            isTierHydrated === false ||
            !isHoldingResolved);
    //
    // 같은 이유로, 설정 하이드레이션을 기다리는 마운트 직후 구간도 게이트가 닫혀 있으면
    // 분석 중이 아니다 — 그 뒤에 오는 것은 생성이 아니라 캐시 조회다. 이 구간에 한 번이라도
    // 참이 되면 진행 화면이 마무리 애니메이션(`useAnalysisProgress`, 약 10초)을 끝까지 돌아
    // 캐시 미스 대기 화면이 그만큼 늦게 뜬다. 캐시 seed가 있으면 그 구간도 분석 중이 아니다 — 그 뒤에 오는 것은
    // 조용한 제출이고, 진행 화면이 seed를 가리면 이미 받은 분석을 기다리게 된다.
    const isAnalyzing =
        (isSubmitting &&
            !isCacheOnlySubmit &&
            !isBackgroundSubmit &&
            !isPastShown) ||
        (!hasCachedSeedAtMount && isMountRetryWaiting);
    // seed가 있는 마운트는 반드시 재시도를 보내므로(`initialAnalysisFailed`) 첫 제출이 끝날 때까지가 갱신 구간이다.
    // 재시도가 없는 마운트(`initialAnalysisFailed=false`)에 세우면 잠긴 줄이 영원히 자리표시로 남는다.
    //
    // ⚠️ 이 값은 두 가지에 기댄다: (1) 아래 마운트 재시도 effect가 설정 하이드레이션 게이트를 지난 뒤 반드시 한 번
    // 제출한다(게이트가 닫혀도 캐시 전용으로 제출한다), (2) 어떤 제출이든 끝나면(성공·실패·다른 제출에 끊김)
    // `onSettled`가 `isFirstSubmitSettled`를 세운다. 재시도를 건너뛰는 조건을 더하거나 `onSettled`를 옮기면 여기
    // 조건도 같이 바꿔야 한다 — 아니면 카드와 모바일 판정 띠의 잠긴 줄이 자리표시로 영원히 남는다.
    const isSeedRefreshing =
        hasCachedSeedAtMount &&
        initialAnalysisFailedAtMount &&
        !isPastShown &&
        // 입력을 기다리는 동안(캐시 전용 조회가 미스)에도 가격대는 아직 정해지지 않았다 — 입력이 오면 새로 받는다.
        (!isFirstSubmitSettled ||
            isAwaitingInteraction ||
            (isSubmitting && isBackgroundSubmit));
    const isSeedRequestInFlight =
        isSubmitting && (isBackgroundSubmit || isPastShown);
    // 조용한 갱신이 실패해도 지금 창의 seed는 맞는 분석이라 오류 배너를 띄우지 않는다. 보이는 것이 지난 분석이면 새로
    // 만들지 못했다고 알린다 — 말없이 두면 며칠 전 분석을 새 결과로 읽는다.
    const analysisError =
        isBackgroundSubmit && !isPastSeed && !isPastShown
            ? null
            : (submitError?.message ?? null);
    // 지난 분석이 먼저 떠 진행 화면을 내릴 때도 마무리 애니메이션으로 가리지 않는다.
    const isInstantResponse =
        isPastShown ||
        submitData?.status === 'cached' ||
        submitData?.status === 'reanalyze_cooldown';
    // 쿨다운은 종목·타임프레임별이다. 서버 조회는 버튼에 다가갈 때로 미뤘으므로
    // (`syncReanalyzeCooldown`) 대상이 바뀌는 렌더에서 이전 대상의 카운트다운을 직접 비운다 —
    // 그대로 두면 소프트 내비게이션으로 넘어간 새 종목 버튼에 이전 종목의 남은 시간이 뜬다.
    const cooldownKey = cooldownKeyOf(symbol, timeframe);
    if (cooldownTargetKey !== cooldownKey) {
        setCooldownTargetKey(cooldownKey);
        setReanalyzeCooldownUntil(0);
    }

    // 6. Handlers
    // latestRef 패턴을 사용하므로 symbol을 deps에서 제외하고 안정적인 함수 참조를 유지한다.
    const handleReanalyze = useCallback((): void => {
        if (isTierHydrated === false) return;
        const { symbol: latestSymbol, fmpSymbol: latestFmpSymbol } =
            latestRef.current;
        // 쿨다운은 **서버가 단독으로** 획득한다. 여기서 미리 잡으면 라우트의 획득이
        // 반드시 실패해 재분석이 영원히 캐시 응답으로 강등된다. 쿨다운 중이면 서버가
        // `reanalyze_cooldown`을 돌려주고 onSuccess가 안내를 띄운다.
        reset();
        mutate({
            symbol: latestSymbol,
            companyName: latestRef.current.companyName,
            force: true,
            fmpSymbol: latestFmpSymbol,
            modelId: latestModelIdRef.current,
            reasoning: latestReasoningRef.current,
        });
    }, [isTierHydrated, reset, mutate]);

    /**
     * 타임프레임 변경·모델 변경·reasoning 변경 세 effect에서 공유한다.
     * modelIdOverride/reasoningOverride 미전달 시 각각 latestModelIdRef/
     * latestReasoningRef(=최신 렌더 값)를 사용한다.
     */
    const restartAnalysis = useCallback(
        (modelIdOverride?: ModelId, reasoningOverride?: boolean): void => {
            reset();
            mutate({
                symbol: latestRef.current.symbol,
                companyName: latestRef.current.companyName,
                force: false,
                fmpSymbol: latestRef.current.fmpSymbol,
                modelId: modelIdOverride ?? latestModelIdRef.current,
                reasoning: reasoningOverride ?? latestReasoningRef.current,
            });
        },
        [reset, mutate]
    );

    // 7. useLayoutEffect
    // symbol, timeframe의 최신 렌더 값을 DOM 커밋 전에 동기 갱신하여
    // mutation 호출 시점에 stale closure를 방지한다.
    useLayoutEffect(() => {
        latestRef.current = { symbol, companyName, fmpSymbol };
        latestTimeframeRef.current = timeframe;
        latestModelIdRef.current = modelId;
        latestReasoningRef.current = reasoning;
        latestTierRef.current = tier;
        latestSeedAnalyzedAtRef.current = initialAnalysis.analyzedAt;
        analysisResultRef.current = analysisResult;
        isPersonalizedRef.current = isPersonalized;
        isPastShownRef.current = isPastShown;
        plainRef.current = plain;
        if (currentCooldownKeyRef.current !== cooldownKey) {
            currentCooldownKeyRef.current = cooldownKey;
            // 다른 대상으로 넘어갔다 — 돌아왔을 때 비워진 카운트다운을 서버 값으로 다시 채운다.
            cooldownSyncedKeyRef.current = null;
        }
    });

    // 8. useEffect

    // 서버에서 초기 AI 분석이 실패한 경우, localStorage hydration이 완료된 뒤 자동으로 재분석을 실행한다.
    // isModelHydrated=false 동안에는 기본값(DEFAULT_MODEL)이 사용 중이므로 hydration 완료까지 대기한다.
    // isReasoningHydrated도 동일하게 대기한다 — 그렇지 않으면 회원의 저장된 reasoning=true가
    // 반영되기 전에 reasoning=false(기본값)로 초기 재시도가 나가버린다. isHoldingResolved도
    // 동일한 이유로 대기한다 —
    // 서버가 이 재시도에서도 자체적으로 홀딩을 다시 읽어 개인화하므로 정합성 문제는 아니지만,
    // 다른 hydration 게이트와 일관되게 홀딩 쿼리가 아직 진행 중인 채로 재시도가 나가는 것을
    // 피한다.
    //
    // AI 자동 실행 게이트(`autoRunAllowed`)가 닫혀 있으면 먼저 캐시만 묻는다. 미스면
    // `isAwaitingInteraction`으로 기다리다가 게이트가 열리는 순간 이 effect가 다시 돌아
    // 일반 제출을 한 번 보낸다(`mountRetryPhaseRef`가 단계를 지켜 중복 제출을 막는다).
    useEffect(() => {
        if (!initialAnalysisFailedAtMount) return;
        if (isModelHydrated === false) return;
        if (isReasoningHydrated === false) return;
        if (isTierHydrated === false) return;
        if (!isHoldingResolved) return;
        const wasAllowed = prevAutoRunAllowedRef.current;
        prevAutoRunAllowedRef.current = autoRunAllowed;
        const phase = mountRetryPhaseRef.current;
        if (!autoRunAllowed) {
            if (phase !== 'pending') return;
            mountRetryPhaseRef.current = 'cache_only';
        } else if (!wasAllowed && phase === 'done') {
            // 닫혀 있던 동안의 캐시 전용 조회가 이미 HIT — 같은 분석을 다시 받지 않는다.
            return;
        }
        // seed가 화면에 있으면 조용히 보낸다. 닫혔던 게이트가 열린 뒤의 제출도 같다 — 보고 있는 지난 분석을 비우고
        // 진행 화면을 띄울 이유가 없다.
        const background =
            hasCachedSeedAtMount && autoRunAllowed && phase !== 'done';
        // 초기 실패 재시도는 이미 reset/cancel 없이 진행 — 진행 중인 작업이 없는 상태에서만
        // 도달한다(게이트가 열린 뒤의 일반 제출은 앞선 캐시 전용 스트림을 mutationFn이 끊는다).
        mutate({
            symbol: latestRef.current.symbol,
            companyName: latestRef.current.companyName,
            force: false,
            fmpSymbol: latestRef.current.fmpSymbol,
            modelId: latestModelIdRef.current,
            reasoning: latestReasoningRef.current,
            ...(autoRunAllowed ? {} : { cacheOnly: true }),
            ...(background ? { background: true } : {}),
        });
    }, [
        mutate,
        isModelHydrated,
        isReasoningHydrated,
        isTierHydrated,
        isHoldingResolved,
        initialAnalysisFailedAtMount,
        hasCachedSeedAtMount,
        autoRunAllowed,
    ]);

    // 타임프레임 변경 시 이전 mutation 상태를 초기화한 뒤 새 분석을 자동 실행한다.
    useEffect(() => {
        if (timeframeChangeCount === prevTimeframeChangeCountRef.current) {
            return;
        }
        if (isTierHydrated === false) return;
        prevTimeframeChangeCountRef.current = timeframeChangeCount;
        restartAnalysis();
    }, [timeframeChangeCount, isTierHydrated, restartAnalysis]);

    useEffect(() => {
        // localStorage에서 저장된 모델을 처음 읽는 시점(hydration)은 사용자 변경이 아니므로
        // prevModelIdRef를 동기화만 하고 재분석은 트리거하지 않는다.
        if (!hasHandledModelHydrationRef.current && isModelHydrated !== false) {
            hasHandledModelHydrationRef.current = true;
            prevModelIdRef.current = modelId;
            return;
        }

        if (modelId === prevModelIdRef.current) return;
        if (isTierHydrated === false) return;
        prevModelIdRef.current = modelId;
        // tier 확정 직후의 첫 제출은 아래 tier effect가 소유한다 — 그 전의 변화는 기준값만 맞춘다.
        if (!hasHandledTierHydrationRef.current) return;

        // 모델 변경은 새 modelId를 명시 전달 — latestModelIdRef가 렌더 직후 갱신되지 않은
        // 경우에도 useLayoutEffect 전에 이 effect가 실행될 수 있으므로 값을 직접 주입한다.
        restartAnalysis(modelId);
    }, [modelId, isModelHydrated, isTierHydrated, restartAnalysis]);

    // 토글 변경 시 재분석(다른 캐시 키) — modelId 변경 effect와 완전히 동일한 패턴.
    // localStorage hydration으로 인한 reasoning 변경(마운트 직후 false → 저장값)은
    // 사용자 의도 변경이 아니므로 재분석을 트리거하지 않는다.
    useEffect(() => {
        if (
            !hasHandledReasoningHydrationRef.current &&
            isReasoningHydrated !== false
        ) {
            hasHandledReasoningHydrationRef.current = true;
            prevReasoningRef.current = reasoning;
            return;
        }

        if (reasoning === prevReasoningRef.current) return;
        if (isTierHydrated === false) return;
        prevReasoningRef.current = reasoning;
        // tier가 도착한 commit에서 `canUseReasoning`이 풀리며 reasoning이 false→true로
        // 뒤집힌다. 사용자 토글이 아니고, 같은 commit의 tier effect가 최신 reasoning으로
        // 첫 제출을 한다 — 여기서도 쏘면 곧바로 abort되는 중복 스트림이 하나 더 나간다.
        if (!hasHandledTierHydrationRef.current) return;

        // 회원의 명시적 토글 변경은 새 reasoning 값을 직접 주입한다 — modelId 변경과
        // 동일 이유(latestReasoningRef가 이 effect보다 늦게 갱신될 수 있음).
        restartAnalysis(undefined, reasoning);
    }, [reasoning, isReasoningHydrated, isTierHydrated, restartAnalysis]);

    // 회원의 보유 평단이 하이드레이션 이후 실제로 변경되면 재분석(다른 캐시 키) —
    // reasoning 변경 effect와 완전히 동일한 패턴. 홀딩 쿼리의 hydration/loading으로 인한 초기 값 세팅(마운트 직후
    // null → 실제 홀딩, 또는 그 반대)은 사용자 의도 변경이 아니므로 재분석을 트리거하지
    // 않는다 — 초기 마운트 분석은 이미 서버가 자체적으로 홀딩을 읽어 개인화했다. force를
    // 주지 않는다 — 같은 버킷의 다른 회원과 캐시를 공유하고 싶기 때문.
    //
    // SYMBOL 가드: `holdingAvgPrice`는 위 `useSymbolHolding` 주석대로 심볼별로
    // 격리된 값이 아니라, 공유 쿼리에서 현재 symbol로 `.find()`한 파생값이다.
    // 클라이언트 사이드 nav로 symbol이 바뀌면 avg 값도 함께 바뀌지만 이는 "이
    // 심볼의 평단이 바뀐 것"이 아니라 "보고 있는 심볼이 바뀐 것"이므로, model/
    // reasoning effect와 달리 avg 비교만으로는 의도를 구분할 수 없다. symbol
    // 변경을 감지하면 마운트 시와 동일하게 ref들을 새 심볼 기준으로 재동기화만
    // 하고 restartAnalysis는 호출하지 않는다 — 새 심볼의 초기 분석도 이미
    // 서버가 자체적으로 홀딩을 읽어 개인화했다. 같은 심볼을 보는 중에 avg가
    // 바뀌는 경우(홀딩 칩으로 직접 set/edit)만 진짜 사용자 의도 변경이다.
    useEffect(() => {
        if (!isHoldingResolved) return;

        // symbol ref는 resolved일 때만 전진시킨다 — 그렇지 않으면 symbol이
        // unresolved 구간(isLoading=true) 도중에 바뀐 뒤 다음 resolved 렌더에서
        // 이미 "처리된" symbol처럼 보여 resync 없이 avg 비교로 새 버전이 흘러가
        // 스푸리어스 restart가 나갈 수 있다.
        const symbolChanged = symbol !== prevHoldingSymbolRef.current;

        if (!hasHandledHoldingHydrationRef.current || symbolChanged) {
            // On a soft symbol nav (the hook persists across nav — ChartContent is
            // keyed only by timeframe, not symbol) the previous symbol's personalized
            // flag must not leak onto the new symbol's no-bucket SSR seed, so reset it.
            // Guard on symbolChanged ONLY: the first-hydration case needs no reset
            // (isPersonalized already initializes false), and resetting there would
            // race the tier-hydration mount re-submit — a warm personalized 'cached'
            // result can land BEFORE the holdings query resolves, and an unconditional
            // reset here would then wrongly clear the correct badge with no re-submit
            // to restore it.
            // 티어/보유 평단 전환을 ref로 구분해 분석을 재시작하는 부작용 effect다. setState가 restartAnalysis(외부 SSE 시작)와 한 묶음이라 렌더 중 조정으로 옮길 수 없다.
            // react-doctor-disable-next-line react-doctor/no-adjust-state-on-prop-change
            if (symbolChanged) setIsPersonalized(false);
            hasHandledHoldingHydrationRef.current = true;
            prevHoldingSymbolRef.current = symbol;
            prevHoldingAvgPriceRef.current = holdingAvgPrice;
            return;
        }

        if (holdingAvgPrice === prevHoldingAvgPriceRef.current) return;
        if (isTierHydrated === false) return;
        prevHoldingAvgPriceRef.current = holdingAvgPrice;

        restartAnalysis();
    }, [
        symbol,
        holdingAvgPrice,
        isHoldingResolved,
        isTierHydrated,
        restartAnalysis,
    ]);

    useEffect(() => {
        if (isTierHydrated === false) return;

        if (!hasHandledTierHydrationRef.current) {
            // 저장된 모델·reasoning은 tier 확정 *후에* 읽힌다(useSelectedModel). 그 전에
            // 제출하면 DEFAULT_MODEL로 분석이 나가고, 뒤이은 모델 hydration은 기준값
            // 동기화만 하므로 회원이 고른 모델이 조용히 무시된다.
            if (isModelHydrated === false || isReasoningHydrated === false) {
                return;
            }
            hasHandledTierHydrationRef.current = true;
            prevTierRef.current = tier;
            if (tier !== 'free' && !initialAnalysisFailedAtMount) {
                restartAnalysis();
            }
            return;
        }

        if (tier === prevTierRef.current) return;
        prevTierRef.current = tier;
        // 위와 같다 — 티어 전환 시 결과를 비우고 같은 effect 안에서 분석을 재시작한다. 렌더 중 조정으로 옮기면 SSE 재시작이 렌더 단계에서 일어난다.
        // react-doctor-disable-next-line react-doctor/no-adjust-state-on-prop-change
        setAnalysisResult(null);
        setLockedInfoDepth(tier === 'free' ? initialLockedInfoDepth : []);
        restartAnalysis();
    }, [
        tier,
        isTierHydrated,
        isModelHydrated,
        isReasoningHydrated,
        initialAnalysisFailedAtMount,
        initialLockedInfoDepth,
        restartAnalysis,
    ]);

    // Abort the in-flight SSE stream on unmount so the ALB connection is
    // released and the browser does not process stale events for an
    // unmounted component.
    useEffect(() => {
        return () => {
            streamAbortRef.current?.abort();
        };
    }, []);

    return {
        analysis,
        analysisResult,
        lockedInfoDepth,
        isAnalyzing,
        analysisError,
        handleReanalyze,
        reanalyzeCooldownUntil,
        cooldownNotice,
        isPersonalized,
        meter,
        plain,
        isAwaitingInteraction,
        isInstantResponse,
        isSeedRefreshing,
        isSeedRequestInFlight,
        seedReplacedAt,
        syncReanalyzeCooldown,
    };
}
