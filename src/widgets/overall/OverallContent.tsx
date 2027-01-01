'use client';

import { type OverallAnalysisResponse } from '@y0ngha/siglens-core';
import { useNewsAnalysisTrigger } from '@/entities/news-article/hooks/useNewsAnalysisTrigger';
import { useWaitForNewsCards } from '@/entities/news-article/hooks/useWaitForNewsCards';
import type { InstrumentKind } from '@/entities/ticker/lib/fundKind';
import { AnalysisFeedback } from '@/features/ai-feedback/ui/AnalysisFeedback';
import { mapAnalysisStatus } from '@/features/share/lib/mapAnalysisStatus';
import { useRegisterShareable } from '@/features/share/model/ShareableAnalysisContext';
import { useAiAutoRunAllowed } from '@/features/symbol-model/hooks/useAiAutoRunAllowed';
import { useAnalysisSettingsHydrated } from '@/features/symbol-model/hooks/useAnalysisSettingsHydrated';
import { useDefaultModelId } from '@/features/symbol-model/hooks/useDefaultModelId';
import { useDefaultReasoning } from '@/features/symbol-model/hooks/useDefaultReasoning';
import { useSymbolModel } from '@/features/symbol-model/model/SymbolModelContext';
import { getDescriptor } from '@/shared/config/marketProfile/registry';
import type {
    AssetClass,
    MarketProfileId,
} from '@/shared/config/marketProfile/types';
import type { WithPlain } from '@/shared/lib/plainEnvelope';
import { useOverallAnalysis } from './hooks/useOverallAnalysis';
import { useRequestedOverallStart } from './hooks/useRequestedOverallStart';
import { useTimeframeFromUrl } from './hooks/useTimeframeFromUrl';
import { OverallPlainSwitch } from './OverallPlainSwitch';
import { OverallView } from './OverallView';
import { OverallNoticeBanner } from './ui/notice/OverallNoticeBanner';
import { ReanalyzeButton } from './ui/reanalyze/ReanalyzeButton';
import { OverallErrorCard } from './ui/state-cards/OverallErrorCard';
import { OverallLoadingCard } from './ui/state-cards/OverallLoadingCard';
import { OverallSummaryCard } from './ui/summary/OverallSummaryCard';
import { OverallStartCard } from './ui/trigger-cta/OverallStartCard';
import { shouldHighlightReanalyze } from './utils/optionsSection';

interface OverallContentProps {
    symbol: string;
    companyName: string;
    /**
     * 서버에서 peek로 미리 읽은 저장된 종합 분석과 그 쉬운 글(SSR seed). 주어지면 마운트 즉시
     * done 상태로 렌더한다(LLM 비용 0). 생성을 허락하지는 않는다.
     */
    initialAnalysis?: WithPlain<OverallAnalysisResponse>;
    /**
     * SSR snapshot에서 enriched news card가 1개라도 있는지. `true`면 useWaitForNewsCards가
     * 폴링 없이 즉시 ready로 결정한다. `/news`와 동일 게이트 — 종합 분석 input과
     * /news submitNewsAnalysis 호출의 input이 동기화돼야 axis cache가 공유된다.
     */
    hasEnrichedNews: boolean;
    /** 분석 대상 자산군. 크립토는 옵션·펀더멘털·재무 섹션과 해당 부제 항목이 빠진다. */
    assetClass?: AssetClass;
    /**
     * 옵션 탭이 실제로 존재하는지. `assetClass`만으로는 옵션 탭이 없는 한국 개별주식을
     * 구분하지 못해 페이지가 `getDescriptor(marketProfile).tabs.includes('options')`로
     * 판정해 넘긴다. 옵션 섹션·재분석 강조·CTA 부제가 모두 이 값을 따른다. 기본값이
     * 있으면 호출부가 빼먹어도 조용히 "옵션 있음"으로 흡수되므로 필수로 둔다.
     */
    hasOptions: boolean;
    /**
     * 시장 프로필 — `?tf=`가 이 프로필이 허용하지 않는 프레임(한국 종목의 4시간 등)이면 기본 프레임으로
     * 떨어뜨린다. 기본값이 있으면 호출부가 빼먹어도 조용히 미국 주식으로 흡수되므로 필수로 둔다.
     */
    marketProfile: MarketProfileId;
    /** 페이지가 정한 상품 종류(`loadPageInstrumentProfile`). 쉬운 글의 주제 제목이 따른다. 모르면 `undefined`. */
    instrumentKind: InstrumentKind | undefined;
}

/**
 * 종합 분석 탭의 오케스트레이터. 뉴스 카드 보강 게이트·timeframe·모델 설정을 모아
 * `useOverallAnalysis`에 넘기고, 반환된 상태 유니온을 카드 하나로 옮긴다.
 *
 * 사용자가 기대하는 것은 결론이다. 그래서 마운트하면 저장된 분석부터 캐시로 찾고(`checking`),
 * 있으면 요약 카드와 함께 바로 보여 준다(다시 분석하기는 테두리 버튼). 없을 때만 다른 탭과 같은 시작 카드의 채움
 * 버튼 "AI 분석 시작"이 나온다. 분석 생성은 사용자가 눌러야만 시작된다 — 이 화면의 CTA(`trigger`)와 재분석(`reanalyze`),
 * 그리고 차트 탭의 "종합 분석 보기"다(`useRequestedOverallStart`: 그 버튼을 눌러 왔으면 한 번 더 누르게 하지 않는다).
 */
export function OverallContent({
    symbol,
    companyName,
    initialAnalysis,
    hasEnrichedNews,
    assetClass = 'equity',
    hasOptions,
    marketProfile,
    instrumentKind,
}: OverallContentProps) {
    // /news와 동일 패턴: 마운트 시 개별 카드 분석 fire-and-forget trigger + cards ready 폴링.
    // 새 뉴스 fetch+분석을 사용자 클릭 전에 시작해두면 trigger 시점엔 분석 완료 row만
    // input으로 들어가 submitNewsAnalysis cache key가 /news와 일치한다(axis hit).
    // 종합 분석 자체는 CTA 클릭으로만 시작하지만, 카드 보강은 마운트에 돈다 — 큐레이션
    // 밖 종목은 첫 신뢰 입력까지 미룬다(`useAiAutoRunAllowed`). CTA 클릭이 곧 입력이라
    // 사용자가 누르는 시점엔 보강이 이미 시작돼 있다.
    const { allowed: autoRunAllowed } = useAiAutoRunAllowed(symbol);
    useNewsAnalysisTrigger(symbol, autoRunAllowed);
    const {
        isReady: isCardsReady,
        hasEnded: hasCardWaitEnded,
        pollError,
    } = useWaitForNewsCards(symbol, hasEnrichedNews, autoRunAllowed);

    // tf는 서버가 아니라 client가 URL에서 읽어 [symbol] ISR(정적 렌더)을 유지한다.
    const { tier, isTierHydrated } = useSymbolModel();
    const timeframe = useTimeframeFromUrl(
        symbol,
        isTierHydrated && tier === 'free',
        isTierHydrated,
        getDescriptor(marketProfile).allowedTimeframes
    );
    const modelId = useDefaultModelId();
    const reasoning = useDefaultReasoning();
    const isSettingsHydrated = useAnalysisSettingsHydrated();
    const { state, trigger, reanalyze } = useOverallAnalysis(
        symbol,
        companyName,
        timeframe,
        modelId,
        initialAnalysis,
        reasoning,
        isSettingsHydrated,
        // 크롤러·비색인 페이지는 저장된 분석을 엿보지도 않는다(받기 버튼만).
        autoRunAllowed,
        tier
    );

    // 카드가 준비됐거나, 더 기다려도 준비되지 않는다(뉴스가 없거나 시간 초과). 뒤쪽에서 버튼을 계속 꺼 두면 나갈 길이 없다.
    const isCardWaitOver = isCardsReady || hasCardWaitEnded;
    const isStartRequested = useRequestedOverallStart({
        symbol,
        status: state.status,
        // 설정이 확정되기 전에는 저장된 분석을 아직 찾지 않았다 — 그때 시작하면 찾기와 만들기가 함께 돈다.
        canStart: isSettingsHydrated && isCardWaitOver && pollError === null,
        trigger,
    });

    useRegisterShareable({
        kind: 'overall',
        status: mapAnalysisStatus(state.status),
        result: state.status === 'done' ? state.result : null,
        context: {
            symbol,
            displayName: companyName,
            assetClass,
            // 옛 캐시 항목은 analyzedAt이 없다(undefined). resolveAsOf가 그때 createdAt으로 대체한다.
            analyzedAt:
                state.status === 'done' ? state.result.analyzedAt : undefined,
        },
        // 공유 스냅샷에 쉽게보기 산문을 함께 싣는다 — 링크를 받은 사람은
        // SSE 라우트를 타지 않아 평이화를 다시 만들 수 없다.
        plain: state.status === 'done' ? state.plain : null,
        trigger,
    });

    // 뉴스 카드 준비 실패는 시작 CTA만 막는다. 이미 보이는 분석(seed·done)이나
    // 진행 중인 요청은 그 실패와 무관하므로 가리지 않는다.
    if (state.status === 'idle') {
        return (
            <OverallStartCard
                hasPollError={pollError !== null}
                isStartRequested={isStartRequested}
                isCardWaitOver={isCardWaitOver}
                onTrigger={trigger}
            />
        );
    }

    if (state.status === 'checking')
        return <OverallLoadingCard variant="checking" />;

    if (state.status === 'submitting')
        return <OverallLoadingCard variant="generating" />;

    if (state.status === 'error') {
        return (
            <OverallErrorCard
                message={state.error}
                axis={state.axis}
                reason={state.reason}
                onRetry={trigger}
            />
        );
    }

    return (
        <div className="space-y-6">
            {/* 결론부터 — 헤드라인 한 문장과 분석 시각. 쉽게보기·원본 어느 쪽이든 맨 위에 두고, 원본의
                헤드라인 카드는 이 카드가 대신한다. */}
            <OverallSummaryCard result={state.result} />
            <OverallPlainSwitch
                result={state.result}
                plain={state.plain}
                instrumentKind={instrumentKind}
            >
                <OverallView
                    result={state.result}
                    assetClass={assetClass}
                    hasOptions={hasOptions}
                    showHeadline={false}
                />
            </OverallPlainSwitch>
            {state.notice !== null && (
                <OverallNoticeBanner notice={state.notice} />
            )}
            {/* 새 분석이 도착하면 결과가 바뀌어 평가가 초기화된다. 재분석 중엔 옛 결과라 숨긴다. */}
            {!state.reanalyzing && (
                <AnalysisFeedback
                    context={{
                        analysisType: 'overall',
                        symbol,
                        timeframe,
                        modelId,
                        reasoning,
                    }}
                    snapshot={state.result}
                    plain={state.plain}
                />
            )}
            <ReanalyzeButton
                onClick={reanalyze}
                reanalyzing={state.reanalyzing}
                highlighted={shouldHighlightReanalyze(
                    state.result,
                    assetClass,
                    hasOptions
                )}
            />
        </div>
    );
}
