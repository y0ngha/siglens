'use client';

import { useCallback } from 'react';
import { useCurrentUser } from '@/entities/auth/hooks/useCurrentUser';
// Read-only: takes only the first-visit date visitor-ping already stores; no new storage key or
// transmission (privacy policy v15 section 7). visitor-ping must not import this slice (cycle).
import { readIsReturnVisitDay } from '@/features/visitor-ping/lib/visitHistoryStorage';
import {
    ANON_DISTINCT_SYMBOL_NUDGE_THRESHOLD,
    recordAnonSymbolAnalysis,
    hasNudgeShownToday,
    markNudgeShownToday,
    claimNextAnonNudgeVariant,
    type SignupNudgeVariant,
} from '@/shared/lib/anonAnalysisCount';
import { kstDateKey } from '@/shared/lib/etTimeUtils';
import {
    hasNudgeShownThisSession,
    markNudgeShownThisSession,
} from '@/shared/lib/nudgeSession';
import { isVocPromptDue } from '@/shared/lib/vocPromptStorage';

/** Return value of {@link useAnonAnalysisNudge}. */
export interface UseAnonAnalysisNudgeResult {
    /**
     * True once `useCurrentUser` has settled (data !== undefined) — i.e. we
     * definitively know whether the visitor is a member or anonymous.
     * Callers that gate a "consume once" ref (e.g. ChartContent's
     * notifiedSymbolRef) on `onSymbolAnalyzed` MUST also gate on this flag
     * and include it in their effect's dependency array. Otherwise a call
     * that lands before login resolves gets silently absorbed by the
     * no-op branch below, the ref is marked "done" anyway, and the
     * effective (anonymous) call that would fire once resolution flips
     * true never happens — dropping that symbol from the distinct-symbol
     * count.
     */
    isLoginResolved: boolean;
    /**
     * Call when a symbol analysis completes/renders. No-op for members and
     * while the login state is still resolving (do not count before
     * membership is known — a member's first paint must never be
     * miscounted as anonymous activity, and an anonymous visitor's first
     * paint must not be dropped either way, so the safest boundary is to
     * wait for the definitive answer before counting at all).
     */
    onSymbolAnalyzed: (symbol: string) => void;
}

/**
 * Anonymous signup nudge (the threshold is
 * `ANON_DISTINCT_SYMBOL_NUDGE_THRESHOLD`, i.e. the third distinct symbol of the day). Tracks
 * distinct symbols an anonymous visitor has analyzed today via
 * `recordAnonSymbolAnalysis`, and opens a soft nudge modal the first time the
 * count is at or above the threshold — once per day (`hasNudgeShownToday`/
 * `markNudgeShownToday`). Members are always a no-op: the counter and modal
 * exist purely to solicit signup, so a logged-in user has nothing to gain
 * from either.
 *
 * **Yields to the VOC rating modal.** When this analysis is the one that makes
 * the VOC prompt due (`isVocPromptDue` - the visitor has used the service
 * enough to be asked for a rating, see `shared/lib/vocPromptStorage.ts`) the
 * hook returns before counting, marking anything shown or opening: that
 * session's single modal slot belongs to the VOC prompt (`features/voc-prompt`),
 * and two modals back to back would be worse than either alone. Because
 * the yield can happen on the very call that would have crossed the threshold,
 * the decision uses `distinctCount >= threshold` rather than the one-shot
 * `crossedThreshold`: a later analysis (after the VOC prompt has been shown)
 * must still be able to open the nudge that was deferred. The once-per-day and
 * once-per-session caps below keep that from nagging.
 *
 * The modal's open-state and the single modal instance are NOT owned here.
 * They live in `SymbolModelProvider` so the auto-nudge (this hook) and the
 * locked-toggle nudge (`SymbolLayoutHeader`) share ONE modal instance — two
 * co-mounted `fixed inset-0 z-50` modals would fight over focus-trap/Escape.
 * The caller passes `openNudge` (the provider's shared opener); crossing the
 * threshold invokes it instead of a local `setState`.
 *
 * The auto-nudge opens only on a return visit day (`readIsReturnVisitDay`, a
 * read-only look at the stored first-visit date): the first visit day never
 * auto-opens, and nothing is marked shown then. Each copy is shown at most
 * once per browser (`claimNextAnonNudgeVariant`: email report, then reasoning,
 * then never again). Blocked storage never auto-opens, since the cap cannot be
 * kept. It is also capped to one nudge modal per tab session (`nudgeSession`)
 * so it never stacks with another nudge. Modals the visitor opens by clicking
 * a locked control are unrelated and unchanged.
 *
 * @param openNudge Shared opener from `useSymbolModel().openSignupNudgeAs`. Must
 *   be a stable reference (the provider memoizes it with `useCallback`) so
 *   `onSymbolAnalyzed`'s identity only changes with login resolution — callers
 *   dedup on that identity.
 */
export function useAnonAnalysisNudge(
    openNudge: (variant: SignupNudgeVariant) => void
): UseAnonAnalysisNudgeResult {
    const currentUserQuery = useCurrentUser();
    // undefined until the query settles — before that we don't know whether
    // the visitor is a member, so we must not count (see onSymbolAnalyzed doc).
    const isLoginResolved = currentUserQuery.data !== undefined;
    const isAnonymous = isLoginResolved && currentUserQuery.data === null;

    const onSymbolAnalyzed = useCallback(
        (symbol: string): void => {
            if (!isAnonymous) return;
            if (isVocPromptDue('analysis', symbol)) return;

            const { distinctCount } = recordAnonSymbolAnalysis(symbol);
            if (distinctCount < ANON_DISTINCT_SYMBOL_NUDGE_THRESHOLD) return;
            // 이벤트 시점에 읽는다(렌더 상태가 아니다). 첫 방문일에는 띄우지 않고, 이때는 "오늘 보여 줬다"
            // 표시도 하지 않는다.
            if (!readIsReturnVisitDay(kstDateKey(new Date()))) return;
            if (hasNudgeShownToday()) return;
            if (hasNudgeShownThisSession()) return;

            const variant = claimNextAnonNudgeVariant();
            if (variant === null) return;

            markNudgeShownToday();
            markNudgeShownThisSession();
            openNudge(variant);
        },
        [isAnonymous, openNudge]
    );

    return { isLoginResolved, onSymbolAnalyzed };
}
