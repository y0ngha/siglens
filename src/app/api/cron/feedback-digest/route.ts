import { constants } from 'node:http2';
import { DrizzleChatQualityRepository } from '@/entities/chat-quality/api';
import { readEmailReportSecret } from '@/entities/email-report/emailReportSecret';
import { DrizzleFeedbackRepository } from '@/entities/feedback/api';
import { DrizzleGeneratedGuideRepository } from '@/entities/macro-explainer/api/generatedGuideRepository';
import { DrizzleMarketWrapStatsRepository } from '@/entities/mail-alert/server/marketWrapStats';
import { DrizzleMarketArticleRepository } from '@/entities/market-article/api/marketArticleRepository';
import { DrizzleMarketIssueRepository } from '@/entities/market-issue/api/marketIssueRepository';
import { isChatQualityDigestEnabled } from '@/shared/api/chatQualityDigestEnabled';
import { isExplainerEnabled } from '@/shared/api/explainerEnabled';
import { getDatabaseClient } from '@/shared/db/client';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { notifyOperator } from '@/shared/email/operatorNotifier';
import { afterWithDrain } from '@/shared/lib/afterWithDrain';
import { isAuthorizedCronRequest } from '@/shared/lib/auth/isAuthorizedCronRequest';
import { runAsBatchWork } from '@/shared/lib/renderBudget';
import { SITE_URL } from '@/shared/lib/seo';
import { runFeedbackDigest } from './runFeedbackDigest';

const { HTTP_STATUS_UNAUTHORIZED, HTTP_STATUS_ACCEPTED } = constants;

/**
 * AI 응답 피드백 일일 요약(월요일 KST에는 주간 대화 품질 구역, "이번 주 발행 목록" 구역, "이번 주 SEO 발행 현황" 구역을 함께 붙인다) + 보관 기간 파기 cron — EventBridge가 매일 00:05 UTC
 * (09:05 KST)에 부른다.
 *
 * 202를 먼저 돌려주고 `after()`로 돈다(API Destination 타임아웃 ~5s). 락이 없는
 * 이유: 요약은 읽기, 파기는 조건 삭제라 겹쳐 돌아도 결과가 같다. 겹침의 비용은
 * 요약 메일이 두 통 나갈 수 있다는 정도다.
 */
export async function PATCH(request: Request): Promise<Response> {
    if (!isAuthorizedCronRequest(request)) {
        return new Response(null, { status: HTTP_STATUS_UNAUTHORIZED });
    }

    const now = new Date();
    afterWithDrain(() =>
        runAsBatchWork(async () => {
            try {
                const { db } = getDatabaseClient();
                await runFeedbackDigest(now, {
                    repository: new DrizzleFeedbackRepository(db),
                    notifier: notifyOperator,
                    chatQuality: {
                        enabled: isChatQualityDigestEnabled(),
                        repository: new DrizzleChatQualityRepository(db),
                        random: Math.random,
                    },
                    seo: {
                        articles: new DrizzleMarketArticleRepository(db),
                        issues: new DrizzleMarketIssueRepository(db),
                        guides: new DrizzleGeneratedGuideRepository(db),
                        marketWrap: new DrizzleMarketWrapStatsRepository(db),
                    },
                    explainers: {
                        enabled: isExplainerEnabled(),
                        repository: new DrizzleGeneratedGuideRepository(db),
                        secret: readEmailReportSecret(),
                        siteUrl: SITE_URL,
                    },
                });
            } catch (error) {
                console.error(
                    '[feedback-digest] run failed:',
                    redactDbErrorForLog(error)
                );
            }
        })
    );

    return new Response(null, { status: HTTP_STATUS_ACCEPTED });
}
