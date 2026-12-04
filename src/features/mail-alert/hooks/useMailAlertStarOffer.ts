'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useCallback } from 'react';
import { useAuthHint } from '@/entities/auth/hooks/useAuthHint';
import { getEmailReportSettingsAction } from '@/entities/email-report/actions/getEmailReportSettingsAction';
import { isMailAlertLaunched } from '@/entities/mail-alert/lib/mailAlertConstants';
import { QUERY_KEYS } from '@/shared/config/queryConfig';
import type { ToastAction } from '@/shared/ui/Toast';
import { shouldOfferMailAlert } from '../lib/mailAlertStarOffer';
import { requestSymbolAlertPanel } from '../lib/symbolAlertPanelRequests';
import { fetchSymbolAlertState } from './useSymbolAlertState';

/**
 * ☆로 이 종목을 담은 직후 토스트에 둘 동작을 정한다. 메일을 하나도 받지 않는 회원이면 "메일로 받기"(헤더 알림
 * 버튼이 여는 그 패널을 연다), 아니면 `null`이라 호출부가 평소 동작("관심종목 보기")을 둔다. 비회원은 늘 `null`이다.
 *
 * 화면이 이미 들고 있는 값을 먼저 쓴다: 이 종목의 알림 상태는 회원이면 헤더 알림 버튼이 같은 키로 읽어 두고
 * (`useSymbolAlertState`), 정기 리포트 설정은 다른 화면이 읽었으면 캐시에 있다(`ensureQueryData`). 없을 때만 그
 * 쿼리를 한 번 부르고, 같은 페이지의 다음 ☆부터는 캐시를 쓴다. 조회가 실패하면 평소 동작으로 물러난다.
 */
export function useMailAlertStarOffer(
    symbol: string
): () => Promise<ToastAction | null> {
    const t = useTranslations('features.mail-alert');
    const hasSession = useAuthHint();
    const queryClient = useQueryClient();
    return useCallback(async () => {
        if (!hasSession || !isMailAlertLaunched()) return null;
        try {
            const [report, alert] = await Promise.all([
                queryClient.ensureQueryData({
                    queryKey: QUERY_KEYS.emailReportSettings(),
                    queryFn: () => getEmailReportSettingsAction(),
                }),
                queryClient.ensureQueryData({
                    queryKey: QUERY_KEYS.mailAlertSymbolState(symbol, 'member'),
                    queryFn: () => fetchSymbolAlertState(symbol),
                }),
            ]);
            if (!shouldOfferMailAlert(report, alert)) return null;
            return {
                label: t('starToastAction'),
                onAction: () => requestSymbolAlertPanel(symbol),
            };
        } catch {
            return null;
        }
    }, [hasSession, queryClient, symbol, t]);
}
