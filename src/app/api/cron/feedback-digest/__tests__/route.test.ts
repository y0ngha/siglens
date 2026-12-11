const { afterTasks } = vi.hoisted(() => ({
    afterTasks: [] as Array<() => Promise<void>>,
}));

vi.mock('@/shared/lib/auth/isAuthorizedCronRequest', () => ({
    isAuthorizedCronRequest: vi.fn(),
}));
vi.mock('@/shared/lib/afterWithDrain', () => ({
    afterWithDrain: (task: () => Promise<void>) => afterTasks.push(task),
}));
vi.mock('@/shared/lib/renderBudget', () => ({
    runAsBatchWork: <T>(fn: () => Promise<T>) => fn(),
}));
vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: vi.fn(() => ({ db: { marker: 'db' } })),
}));
vi.mock('@/entities/feedback/api', () => ({
    DrizzleFeedbackRepository: function (db: unknown) {
        return { marker: 'repo', db };
    },
}));
vi.mock('@/entities/chat-quality/api', () => ({
    DrizzleChatQualityRepository: function (db: unknown) {
        return { marker: 'quality-repo', db };
    },
}));
vi.mock('@/entities/macro-explainer/api/generatedGuideRepository', () => ({
    DrizzleGeneratedGuideRepository: function (db: unknown) {
        return { marker: 'explainer-repo', db };
    },
}));
vi.mock('@/entities/market-article/api/marketArticleRepository', () => ({
    DrizzleMarketArticleRepository: function (db: unknown) {
        return { marker: 'article-repo', db };
    },
}));
vi.mock('@/entities/market-issue/api/marketIssueRepository', () => ({
    DrizzleMarketIssueRepository: function (db: unknown) {
        return { marker: 'issue-repo', db };
    },
}));
vi.mock('@/entities/mail-alert/server/marketWrapStats', () => ({
    DrizzleMarketWrapStatsRepository: function (db: unknown) {
        return { marker: 'market-wrap-repo', db };
    },
}));
vi.mock('@/entities/email-report/emailReportSecret', () => ({
    readEmailReportSecret: vi.fn(
        () => 'route-secret-route-secret-route-secret'
    ),
}));
vi.mock('@/shared/email/operatorNotifier', () => ({
    notifyOperator: vi.fn(),
}));
vi.mock('@/app/api/cron/feedback-digest/runFeedbackDigest', () => ({
    runFeedbackDigest: vi.fn(),
}));

import { PATCH } from '@/app/api/cron/feedback-digest/route';
import { runFeedbackDigest } from '@/app/api/cron/feedback-digest/runFeedbackDigest';
import { notifyOperator } from '@/shared/email/operatorNotifier';
import { isAuthorizedCronRequest } from '@/shared/lib/auth/isAuthorizedCronRequest';
import { defined } from '@/shared/test-utils/defined';

const request = () =>
    new Request('https://siglens.io/api/cron/feedback-digest', {
        method: 'PATCH',
    });

describe('PATCH /api/cron/feedback-digest', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        afterTasks.length = 0;
        vi.mocked(isAuthorizedCronRequest).mockReturnValue(true);
        vi.mocked(runFeedbackDigest).mockResolvedValue(undefined);
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    it('인증이 없으면 401이고 작업을 예약하지 않는다', async () => {
        vi.mocked(isAuthorizedCronRequest).mockReturnValue(false);

        const res = await PATCH(request());

        expect(res.status).toBe(401);
        expect(afterTasks).toHaveLength(0);
    });

    it('202를 먼저 돌려주고 after 작업에서 요약을 실행한다', async () => {
        const res = await PATCH(request());

        expect(res.status).toBe(202);
        expect(runFeedbackDigest).not.toHaveBeenCalled();
        await afterTasks[0]!();
        expect(runFeedbackDigest).toHaveBeenCalledWith(
            expect.any(Date),
            expect.objectContaining({
                repository: expect.objectContaining({ marker: 'repo' }),
                notifier: notifyOperator,
            })
        );
    });

    it('주간 품질 구역에 같은 db의 저장소와 스위치 값을 넘긴다', async () => {
        vi.stubEnv('CHAT_QUALITY_DIGEST_ENABLED', 'off');

        await PATCH(request());
        await defined(afterTasks[0])();

        expect(runFeedbackDigest).toHaveBeenCalledWith(
            expect.any(Date),
            expect.objectContaining({
                chatQuality: expect.objectContaining({
                    enabled: false,
                    repository: {
                        marker: 'quality-repo',
                        db: { marker: 'db' },
                    },
                    random: Math.random,
                }),
            })
        );
        vi.unstubAllEnvs();
    });

    it('스위치가 비어 있으면 주간 구역이 켜진 채로 넘어간다', async () => {
        vi.stubEnv('CHAT_QUALITY_DIGEST_ENABLED', undefined);

        await PATCH(request());
        await defined(afterTasks[0])();

        expect(runFeedbackDigest).toHaveBeenCalledWith(
            expect.any(Date),
            expect.objectContaining({
                chatQuality: expect.objectContaining({ enabled: true }),
            })
        );
        vi.unstubAllEnvs();
    });

    it('주간 발행 목록 구역에 같은 db의 저장소·서명 비밀값·사이트 주소·스위치 값(기본 꺼짐)을 넘긴다', async () => {
        vi.stubEnv('EXPLAINER_ENABLED', undefined);

        await PATCH(request());
        await defined(afterTasks[0])();

        expect(runFeedbackDigest).toHaveBeenCalledWith(
            expect.any(Date),
            expect.objectContaining({
                explainers: {
                    enabled: false,
                    repository: {
                        marker: 'explainer-repo',
                        db: { marker: 'db' },
                    },
                    secret: 'route-secret-route-secret-route-secret',
                    siteUrl: 'https://siglens.io',
                },
            })
        );
        vi.unstubAllEnvs();
    });

    it('주간 SEO 발행 현황 구역에 같은 db의 저장소 네 개와 해설 저장소를 넘긴다', async () => {
        await PATCH(request());
        await defined(afterTasks[0])();

        const db = { marker: 'db' };
        expect(runFeedbackDigest).toHaveBeenCalledWith(
            expect.any(Date),
            expect.objectContaining({
                seo: {
                    articles: { marker: 'article-repo', db },
                    issues: { marker: 'issue-repo', db },
                    guides: { marker: 'explainer-repo', db },
                    marketWrap: { marker: 'market-wrap-repo', db },
                },
            })
        );
    });

    it('EXPLAINER_ENABLED=true면 발행 목록 구역이 켜진 채로 넘어간다', async () => {
        vi.stubEnv('EXPLAINER_ENABLED', 'true');

        await PATCH(request());
        await defined(afterTasks[0])();

        expect(runFeedbackDigest).toHaveBeenCalledWith(
            expect.any(Date),
            expect.objectContaining({
                explainers: expect.objectContaining({ enabled: true }),
            })
        );
        vi.unstubAllEnvs();
    });

    it('요약이 던져도 after 작업은 삼키고 로그를 남긴다', async () => {
        vi.mocked(runFeedbackDigest).mockRejectedValue(new Error('boom'));

        await PATCH(request());

        await expect(afterTasks[0]!()).resolves.toBeUndefined();
        expect(console.error).toHaveBeenCalledWith(
            '[feedback-digest] run failed:',
            expect.any(Error)
        );
    });
});
