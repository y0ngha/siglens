import 'server-only';
import type {
    LlmsInputs,
    LlmsIssueEntry,
    LlmsMarketArticleEntry,
} from '@/app/api/llms/_lib/model';
import backtestData from '@/entities/backtest-case/data/data.json';
import { validateBacktestRunData } from '@/entities/backtest-case/lib/validate';
import { getPublishedBenchmarkRelease } from '@/entities/benchmark/release';
import { isPublicApiEnabled } from '@/shared/api/publicApiEnabled';
import { AI_SITE_URL } from '@/shared/config/aiHost';
import { SITE_URL } from '@/shared/lib/seo';

// 모듈 로드 시 한 번 검증한다(sitemap `childEntries.ts`와 같다). 형식이 틀리면 빌드가 먼저 실패한다.
const BACKTEST_RUN_ID = validateBacktestRunData(backtestData as unknown).run
    .runId;

/** 시장 콘텐츠 입력. 호출부가 읽어 넘기고 기본은 없다(ai 호스트 본문에는 쓰이지 않는다). */
export interface LlmsMarketInputs {
    readonly activeIssues?: readonly LlmsIssueEntry[];
    readonly latestCloseArticles?: readonly LlmsMarketArticleEntry[];
    readonly macroGuideIndexable?: boolean;
}

/** 본문 빌더의 입력. 게이트는 요청마다 읽는다(서버 env). 시장 콘텐츠(활성 이슈, 최근 마감 글, 시장 용어 해설)는 호출부가 읽어 넘긴다. */
export function llmsInputs({
    activeIssues = [],
    latestCloseArticles = [],
    macroGuideIndexable = false,
}: LlmsMarketInputs = {}): LlmsInputs {
    return {
        siteUrl: SITE_URL,
        aiSiteUrl: AI_SITE_URL,
        benchmark: getPublishedBenchmarkRelease(),
        backtestRunId: BACKTEST_RUN_ID,
        publicApiEnabled: isPublicApiEnabled(),
        activeIssues,
        latestCloseArticles,
        macroGuideIndexable,
    };
}
