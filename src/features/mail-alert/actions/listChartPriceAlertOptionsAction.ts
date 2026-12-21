'use server';

import type { ChartAlertOptionsResult } from '@/entities/mail-alert/lib/chartPriceAlert';
import {
    isPriceAlertLaunched,
    PRICE_ALERT_RATE_LIMIT,
} from '@/entities/mail-alert/lib/priceAlertConstants';
import { listChartPriceAlertOptions } from '@/entities/mail-alert/server/createChartPriceAlertFlow';
import { guardMailAlertAction } from '@/entities/mail-alert/server/guardMailAlertAction';
import { isAdmissibleSymbolShape } from '@/shared/config/ticker';
import { chartPriceAlertDeps } from '../server/chartPriceAlertDeps';

/** 심볼 길이 상한 — 형식 검사 전에 길이부터 본다(SERVER.md#SA-7). */
const SYMBOL_MAX_LENGTH = 16;
const NONE: ChartAlertOptionsResult = { status: 'ready', options: [] };
const TAG = '[listChartPriceAlertOptionsAction] failed:';

/**
 * 분석 카드의 "이 가격대 알림 받기" 패널이 보여 줄 옵션 — 종류와 서버가 고른 가격. 만들기(`createChartPriceAlertAction`)가
 * 같은 점검(`evaluateChartAlert`)으로 같은 가격을 쓰므로, 여기서 보인 가격은 눌렀을 때 저장되는 가격과 같다. 아무것도 쓰지
 * 않고, 한도에 걸리면 `rate_limited`, 못 읽거나 실패하면 빈 목록이다(던지지 않는다).
 */
export async function listChartPriceAlertOptionsAction(
    symbol: unknown
): Promise<ChartAlertOptionsResult> {
    if (typeof symbol !== 'string' || symbol.length > SYMBOL_MAX_LENGTH)
        return NONE;
    const upper = symbol.toUpperCase();
    if (!isAdmissibleSymbolShape(upper) || !isPriceAlertLaunched()) return NONE;
    return guardMailAlertAction(TAG, NONE, async () =>
        listChartPriceAlertOptions(
            await chartPriceAlertDeps(
                'listChartPriceAlertOptionsAction',
                'price-alert:chart-options:ip:',
                PRICE_ALERT_RATE_LIMIT.optionsPerIp
            ),
            upper
        )
    );
}
