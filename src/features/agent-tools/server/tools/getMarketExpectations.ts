import 'server-only';
import { loadToolExpectations } from '@/entities/market-expectations/api/loadToolExpectations';
import { MARKET_EXPECTATIONS_PATH } from '@/entities/market-expectations/lib/expectationsPath';
import { isExpectationTopic } from '@/entities/market-expectations/lib/expectationsToolView';
import type { ToolExecutor } from '@/features/agent-tools/model';
import { CRYPTO_DERIVS_ENABLED } from '@/shared/config/marketExpectations';
import { logToolDegrade } from '@/shared/lib/logToolDegrade';
import { SITE_URL } from '@/shared/lib/seo';

const TOOL = 'get_market_expectations';
const SUBJECT_MAX_CHARS = 40;

/**
 * 시장 기대: 화면(`/market/expectations`)과 같은 읽기·행 조립(`entities/market-expectations`)을 쓰고, 이 도구는 인자를
 * 검증해 결과에 페이지 주소를 붙일 뿐이다. 읽기가 실패하면 빈 값이 아니라 `available: false`로 돌려 "기대가 없다"로 읽히지
 * 않게 한다(SERVER.md#SA-18).
 */
export const getMarketExpectationsTool: ToolExecutor = async args => {
    const { topic, subject } = args;
    if (
        !isExpectationTopic(topic) ||
        (subject !== undefined &&
            (typeof subject !== 'string' ||
                subject.trim() === '' ||
                subject.length > SUBJECT_MAX_CHARS))
    )
        return { error: 'invalid_args' };
    // 코인 파생(DVOL·펀딩비)은 약관상 게시할 수 없어 꺼 둔다. 스키마에서도 빠졌지만 직접 부르면 빈 값이 아니라 불가로 답한다.
    if (topic === 'crypto' && !CRYPTO_DERIVS_ENABLED)
        return { available: false, reason: 'crypto_derivs_unavailable' };
    try {
        const view = await loadToolExpectations({ topic, subject });
        return {
            asOf: view.asOf,
            pageUrl: `${SITE_URL}${MARKET_EXPECTATIONS_PATH}`,
            ...(view.summary === null ? {} : { summary: view.summary }),
            items: view.items,
            missing: view.missing,
        };
    } catch (error) {
        logToolDegrade(TOOL, 'market expectations read', error);
        return { available: false, reason: 'expectations_unavailable' };
    }
};
