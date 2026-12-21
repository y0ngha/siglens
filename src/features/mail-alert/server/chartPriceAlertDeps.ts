import 'server-only';
import { DrizzleAnalysisHistoryRepository } from '@/entities/analysis/analysisHistoryRepository';
import { resolveCallerTier } from '@/entities/auth/server/resolveCallerTier';
import { readEmailReportSecret } from '@/entities/email-report/emailReportSecret';
import { PRICE_ALERT_RATE_LIMIT } from '@/entities/mail-alert/lib/priceAlertConstants';
import { type ChartPriceAlertDeps } from '@/entities/mail-alert/server/createChartPriceAlertFlow';
import { createPriceAlertDeps } from '@/entities/mail-alert/server/createPriceAlertDeps';
import {
    createPriceAlertFlow,
    getPriceAlertProposalState,
} from '@/entities/mail-alert/server/priceAlertFlows';
import { marketProfileForAssetInfo } from '@/entities/ticker/lib/resolveMarketProfile';
import { resolveAssetInfoOrNull } from '@/entities/ticker/server/resolveAssetInfo';
import { mintGuestIdOnResponse, readGuestId } from '@/shared/api/guestId';
import { getDatabaseClient } from '@/shared/db/client';
import { guestSubject } from '@/shared/lib/guestSubject';

/** 옵션 읽기와 만들기가 같은 의존성으로 같은 점검을 하도록 한 곳에서 묶는다. 한도 키와 한도 값만 다르다. */
export async function chartPriceAlertDeps(
    caller: string,
    rateLimitKey: string,
    limit: {
        readonly limit: number;
        readonly windowSeconds: number;
    } = PRICE_ALERT_RATE_LIMIT.createPerIp
): Promise<ChartPriceAlertDeps> {
    const flowDeps = await createPriceAlertDeps();
    return {
        secret: readEmailReportSecret(),
        now: () => new Date(),
        tier: () => resolveCallerTier(caller),
        memberId: async () => (await flowDeps.currentUser())?.id ?? null,
        readGuestId,
        mintGuestId: mintGuestIdOnResponse,
        guestSubject,
        resolveAsset: target => resolveAssetInfoOrNull(target, caller),
        profileOf: marketProfileForAssetInfo,
        latestAnalysis: async (target, notBefore) => {
            const rows = await new DrizzleAnalysisHistoryRepository(
                getDatabaseClient().db
            ).findLatestShareable({
                symbols: [target],
                timeframe: '1Day',
                tab: 'technical',
                notBefore,
            });
            return rows.get(target) ?? null;
        },
        withinRateLimit: async () =>
            flowDeps.rateLimit({
                key: `${rateLimitKey}${await flowDeps.ipHash()}`,
                ...limit,
            }),
        create: token => createPriceAlertFlow(flowDeps, token),
        stateOf: token => getPriceAlertProposalState(flowDeps, token),
    };
}
