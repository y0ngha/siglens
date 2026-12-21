'use server';

import { isChartPriceAlertKind } from '@/entities/mail-alert/lib/chartPriceAlert';
import { isPriceAlertLaunched } from '@/entities/mail-alert/lib/priceAlertConstants';
import type { ChartPriceAlertOutcome } from '@/entities/mail-alert/model';
import { createChartPriceAlertFlow } from '@/entities/mail-alert/server/createChartPriceAlertFlow';
import { guardMailAlertAction } from '@/entities/mail-alert/server/guardMailAlertAction';
import { isAdmissibleSymbolShape } from '@/shared/config/ticker';
import { chartPriceAlertDeps } from '../server/chartPriceAlertDeps';

const UNAVAILABLE: ChartPriceAlertOutcome = {
    result: { status: 'unavailable' },
    token: null,
    accountEmail: null,
};

/** 심볼 길이 상한 — 형식 검사 전에 길이부터 본다(SERVER.md#SA-7). */
const SYMBOL_MAX_LENGTH = 16;
const TAG = '[createChartPriceAlertAction] failed:';

/**
 * 분석 카드의 "이 가격대 알림 받기" 버튼. 받는 것은 종목과 고른 종류(저항선·지지선·흐름이 깨지는 가격)뿐이다 — 가격은
 * 서버가 최신 분석에서 다시 읽는다. 제안 만들기와 만들기는 AI 대화와 같은 규칙·같은 흐름이다
 * (`createChartPriceAlertFlow`). 클릭으로만 호출되고 에이전트에는 이 경로가 없다. 던지지 않는다.
 */
export async function createChartPriceAlertAction(
    symbol: unknown,
    kind: unknown,
    shownPrice: unknown
): Promise<ChartPriceAlertOutcome> {
    if (typeof symbol !== 'string' || symbol.length > SYMBOL_MAX_LENGTH)
        return UNAVAILABLE;
    const upper = symbol.toUpperCase();
    if (!isAdmissibleSymbolShape(upper) || !isChartPriceAlertKind(kind))
        return UNAVAILABLE;
    if (
        typeof shownPrice !== 'number' ||
        !Number.isFinite(shownPrice) ||
        shownPrice <= 0
    )
        return UNAVAILABLE;
    if (!isPriceAlertLaunched()) return UNAVAILABLE;
    return guardMailAlertAction(TAG, UNAVAILABLE, async () =>
        createChartPriceAlertFlow(
            await chartPriceAlertDeps(
                'createChartPriceAlertAction',
                'price-alert:chart:ip:'
            ),
            upper,
            kind,
            shownPrice
        )
    );
}
