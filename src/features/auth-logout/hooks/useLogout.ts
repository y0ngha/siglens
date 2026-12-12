'use client';

/**
 * Client-side logout: clears the signed-in member's React Query cache, then
 * runs the logout Server Action (which redirects).
 */

import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useTransition } from 'react';
import { QUERY_KEYS } from '@/shared/config/queryConfig';
import { isNextRedirectError } from '@/shared/lib/isNextRedirectError';
import { useOptionalToast } from '@/shared/ui/ToastProvider';
import { logoutAction } from '../actions/logoutAction';

/** What `LogoutButton` needs: a trigger and a flag to disable itself while logging out. */
export interface UseLogoutResult {
    /** True from the click until the redirect lands. */
    pending: boolean;
    /** Clears member-scoped caches, then runs `logoutAction` (which redirects). */
    logout: () => void;
}

/**
 * Queries whose data belongs to the signed-in member. The post-logout redirect
 * is a soft navigation, so the cache survives it: a stale entry would let the
 * next member who signs in on the same tab see the prior member's data (or,
 * for registered providers, skip the BYOK gate on the prior member's keys)
 * until the entry goes stale and refetches.
 */
const MEMBER_SCOPED_QUERY_KEYS = [
    QUERY_KEYS.portfolioHoldings(),
    QUERY_KEYS.watchlist(),
    QUERY_KEYS.emailReportSettings(),
    QUERY_KEYS.mailAlertSymbolStates(),
    QUERY_KEYS.mailAlertFearGreedStates(),
    QUERY_KEYS.registeredProviders(),
] as const;

/** Logout trigger for the user menu; `pending` stays true until the redirect. */
export function useLogout(): UseLogoutResult {
    const t = useTranslations('features.auth-logout');
    const [pending, startTransition] = useTransition();
    const queryClient = useQueryClient();
    const toast = useOptionalToast();
    const logout = () =>
        startTransition(async () => {
            const previousUser = queryClient.getQueryData(
                QUERY_KEYS.currentUser()
            );
            // Flip the header to the guest state immediately, before the action round-trip.
            queryClient.setQueryData(QUERY_KEYS.currentUser(), null);
            MEMBER_SCOPED_QUERY_KEYS.forEach(queryKey =>
                queryClient.removeQueries({ queryKey })
            );
            // Shown before the action, not after: an action that redirects never
            // resolves its promise on the client (measured: the toast after
            // `await` never appeared). The main host's redirect is a soft
            // navigation and the toast host (`SiteChrome`) survives it, so the
            // toast is read on the page the member lands on; the ai host's
            // cross-host redirect drops it. A failure below replaces it (one
            // toast at a time).
            toast?.showToast({ message: t('LogoutButton.done') });
            try {
                await logoutAction();
            } catch (error) {
                // The redirect is how the action ends; let Next handle it.
                if (isNextRedirectError(error)) throw error;
                // The request never reached the action (network): the member is
                // still signed in, so put the header back and say so.
                queryClient.setQueryData(
                    QUERY_KEYS.currentUser(),
                    previousUser
                );
                MEMBER_SCOPED_QUERY_KEYS.forEach(
                    queryKey => void queryClient.invalidateQueries({ queryKey })
                );
                toast?.showToast({ message: t('LogoutButton.failed') });
            }
        });
    return { pending, logout };
}
