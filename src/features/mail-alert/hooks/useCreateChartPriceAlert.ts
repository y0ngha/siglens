'use client';

import { useMutation } from '@tanstack/react-query';
import type { ChartPriceAlertKind } from '@/entities/mail-alert/lib/chartPriceAlert';
import { createChartPriceAlertAction } from '@/features/mail-alert/actions/createChartPriceAlertAction';

interface CreateChartPriceAlertVariables {
    readonly symbol: string;
    readonly kind: ChartPriceAlertKind;
    /** 패널이 보인 가격 — 서버가 다시 점검해 다르면 만들지 않는다. */
    readonly shownPrice: number;
}

/**
 * 분석 카드의 "이 가격대 알림 받기". 종목과 고른 종류만 서버로 간다 — 가격은 서버가 최신 분석에서 다시 읽는다.
 * 사용자의 클릭으로만 부른다. 결과는 호출자가 읽는다(`data`).
 */
export function useCreateChartPriceAlert() {
    return useMutation({
        mutationFn: ({
            symbol,
            kind,
            shownPrice,
        }: CreateChartPriceAlertVariables) =>
            createChartPriceAlertAction(symbol, kind, shownPrice),
    });
}
