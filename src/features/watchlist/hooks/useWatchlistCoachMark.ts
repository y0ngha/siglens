'use client';

import { useCallback, useEffect, useState } from 'react';
import {
    hasNudgeShownThisSession,
    markNudgeShownThisSession,
} from '@/shared/lib/nudgeSession';
import { subscribeSymbolAnalyzed } from '@/shared/lib/symbolAnalyzedSignal';
import { isVocPromptDue } from '@/shared/lib/vocPromptStorage';
import {
    hasSeenWatchlistCoachMark,
    markWatchlistCoachMarkSeen,
} from '../lib/coachMarkStorage';

interface UseWatchlistCoachMarkOptions {
    /** 회원이고, 하이드레이션 후 관심종목이 0개이며, 호출부가 코치 마크를 원할 때만 true. */
    enabled: boolean;
}

/** 코치 마크 표시 여부와 닫기. 호출부가 말풍선과 ☆의 `aria-describedby`를 이 값으로 그린다. */
export interface UseWatchlistCoachMarkResult {
    visible: boolean;
    /** 본 것이 확실한 닫기(☆ 토글, 말풍선 누름, 충분히 보인 뒤의 자동 닫힘). 영구 플래그를 적어 다시 뜨지 않게 한다. */
    dismiss: () => void;
    /**
     * 본 것이 확실하지 않은 닫기(뜨자마자 스크롤·Esc). 이번에만 숨기고 플래그는 적지 않아 다음 기회에 다시 뜬다.
     */
    hide: () => void;
}

/**
 * 종목 헤더 ☆ 아래 1회 말풍선. 차트 탭이 분석을 그린 뒤(`publishSymbolAnalyzed`) 뜨고,
 * 넛지 모달과 같은 탭 세션에 겹치지 않도록 `nudgeSession` 플래그를 **공유**한다 — 모달이
 * 먼저 떴으면 코치 마크는 다음 세션이고, 코치 마크가 먼저 떴으면 모달이 다음 세션이다.
 * **VOC 별점 모달에 양보한다.** 이 신호로 VOC가 물어볼 때가 되면(`isVocPromptDue`) 신호를
 * 무시한다 - VOC 호스트가 같은 신호에 세션 플래그를 선점하므로, 구독 순서와 무관하게 그 세션의
 * 슬롯은 VOC가 갖고 코치 마크는 다음 세션으로 간다(`useAnonAnalysisNudge`와 같은 규칙).
 * 구독 콜백 안의 `setState`는 EF-1이 허용하는 경로다.
 */
export function useWatchlistCoachMark({
    enabled,
}: UseWatchlistCoachMarkOptions): UseWatchlistCoachMarkResult {
    const [visible, setVisible] = useState(false);

    const dismiss = useCallback((): void => {
        markWatchlistCoachMarkSeen();
        setVisible(false);
    }, []);
    const hide = useCallback((): void => setVisible(false), []);

    useEffect(() => {
        if (!enabled) return;
        return subscribeSymbolAnalyzed(symbol => {
            if (
                hasSeenWatchlistCoachMark() ||
                hasNudgeShownThisSession() ||
                isVocPromptDue('analysis', symbol)
            )
                return;
            markNudgeShownThisSession();
            setVisible(true);
        });
    }, [enabled]);

    return { visible: enabled && visible, dismiss, hide };
}
