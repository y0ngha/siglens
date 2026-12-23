import 'server-only';
import { getExpectationsOutlookStatic } from '@/entities/market-expectations/api/expectationsOutlookCache';
import { MARKET_EXPECTATIONS_PATH } from '@/entities/market-expectations/lib/expectationsPath';
import type { ExpectationsOutlook } from '@/entities/market-expectations/lib/expectationsToolView';
import type { ToolRuntime } from '@/features/agent-tools/model';
import { logToolDegrade } from '@/shared/lib/logToolDegrade';
import { SITE_URL } from '@/shared/lib/seo';

/** `outlook`: 시장·경제 도구 결과에 싣는 "다음 큰 일정" 요약. 모델이 시장 질문에 답할 때 자연히 보게 한다. */
export interface OutlookField extends ExpectationsOutlook {
    readonly pageUrl: string;
}

/**
 * 다음 큰 일정(금리 결정·주요 지표)의 가장 높은 결과. 읽지 못했거나 보여 줄 것이 없으면 `null`이고, 호출한 도구의 나머지
 * 결과는 막지 않는다(실패는 기록만 한다). 확률은 5%p 단위이고 `sourceKind`가 말할 수 있는 범위를 정한다.
 */
export async function readOutlookField(
    tool: string,
    runtime: ToolRuntime
): Promise<OutlookField | null> {
    // 공개 API가 전체 출시되면 제3자에게 재배포하는 길이라 예측시장·선물 값을 싣지 않는다(`publicApiTools.ts`의 `get_market_expectations`).
    if (runtime.allowUnofficialSources === false) return null;
    try {
        const outlook = await getExpectationsOutlookStatic();
        return outlook === null
            ? null
            : { ...outlook, pageUrl: `${SITE_URL}${MARKET_EXPECTATIONS_PATH}` };
    } catch (error) {
        logToolDegrade(tool, 'expectations outlook', error);
        return null;
    }
}
