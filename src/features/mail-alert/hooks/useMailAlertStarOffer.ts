'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useCallback } from 'react';
import { useAuthHint } from '@/entities/auth/hooks/useAuthHint';
import { getEmailReportSettingsAction } from '@/entities/email-report/actions/getEmailReportSettingsAction';
import { isMailAlertLaunched } from '@/entities/mail-alert/lib/mailAlertConstants';
import { QUERY_KEYS, QUERY_STALE_TIME_MS } from '@/shared/config/queryConfig';
import type { ToastAction } from '@/shared/ui/Toast';
import { shouldOfferMailAlert } from '../lib/mailAlertStarOffer';
import { requestSymbolAlertPanel } from '../lib/symbolAlertPanelRequests';
import { fetchSymbolAlertState } from './useSymbolAlertState';

/**
 * ☆로 이 종목을 담은 직후 토스트에 둘 동작을 정한다. 메일을 하나도 받지 않는 회원이면 "메일로 받기"(헤더 알림
 * 버튼이 여는 그 패널을 연다), 아니면 `null`이라 호출부가 평소 동작("관심종목 보기")을 둔다. 비회원은 늘 `null`이다.
 *
 * 화면이 이미 들고 있는 값을 먼저 쓴다: 이 종목의 알림 상태는 회원이면 헤더 알림 버튼이 같은 키로 읽어 두고
 * (`ensureQueryData`로 그대로 쓴다), 정기 리포트 설정은 1분 안에 읽은 값이면 캐시를 쓰고 그보다 오래되면 다시
 * 묻는다(`fetchQuery` + `QUERY_STALE_TIME_MS`). 조회가 실패하면 평소 동작으로 물러난다.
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
                // 리포트 설정은 다른 탭이나 수신거부 링크로도 바뀌므로 오래된 캐시는 다시 묻는다. 같은 탭의 메일
                // 설정 화면에서 저장하면 저장 훅이 이 키를 새 값으로 바꿔 둔다(`useEmailReportSettings`).
                queryClient.fetchQuery({
                    queryKey: QUERY_KEYS.emailReportSettings(),
                    queryFn: () => getEmailReportSettingsAction(),
                    staleTime: QUERY_STALE_TIME_MS,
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
