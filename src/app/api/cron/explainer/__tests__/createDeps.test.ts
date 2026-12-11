const mocks = vi.hoisted(() => ({
    db: { marker: 'db' },
    listInRange: vi.fn(),
    countSince: vi.fn(),
    revalidateTag: vi.fn(),
    fetchOfficialSource: vi.fn(),
    createExplainerAudit: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({
    revalidateTag: mocks.revalidateTag,
    unstable_cache: vi.fn(),
}));
vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: vi.fn(() => ({ db: mocks.db })),
}));
vi.mock('@/shared/email/operatorNotifier', () => ({ notifyOperator: vi.fn() }));
vi.mock('@/entities/economy/api/economicCalendarRepository', () => ({
    DrizzleEconomicCalendarRepository: vi.fn().mockImplementation(function () {
        return { listInRange: mocks.listInRange };
    }),
}));
vi.mock('@/entities/guide-topic-demand/api/guideTopicDemandRepository', () => ({
    DrizzleGuideTopicDemandRepository: vi.fn().mockImplementation(function () {
        return { countSince: mocks.countSince };
    }),
}));
vi.mock('@/entities/macro-explainer/api/fetchOfficialSource', () => ({
    fetchOfficialSource: mocks.fetchOfficialSource,
}));
vi.mock('@/entities/macro-explainer/api/deepseekExplainerAudit', () => ({
    EXPLAINER_AUDIT_MODEL: 'deepseek-v4.1-flash',
    createExplainerAudit: mocks.createExplainerAudit,
}));
vi.mock('@/entities/market-issue/api/marketIssueRepository', () => ({
    DrizzleMarketIssueRepository: vi.fn().mockImplementation(function (
        db: unknown
    ) {
        return { marker: 'issue-repo', db };
    }),
}));
vi.mock('@/entities/macro-explainer/api/generatedGuideRepository', () => ({
    DrizzleGeneratedGuideRepository: vi.fn().mockImplementation(function (
        db: unknown
    ) {
        return { marker: 'repo', db };
    }),
}));

import { runMacroExplainer } from '@y0ngha/siglens-core';
import {
    createExplainerDeps,
    createIssueExplainerDeps,
} from '@/app/api/cron/explainer/createDeps';
import { GUIDE_CACHE_TAG } from '@/entities/guide/api';
import { EXPLAINER_TOPICS } from '@/entities/macro-explainer/lib/explainerTopics';
import { marketIssueCacheTag } from '@/entities/market-issue/lib/issueCacheTags';
import { notifyOperator } from '@/shared/email/operatorNotifier';
import { defined } from '@/shared/test-utils/defined';

describe('createExplainerDeps', () => {
    afterEach(() => {
        vi.unstubAllEnvs();
        vi.clearAllMocks();
    });

    it('같은 db의 저장소와 사람이 고른 주제 목록, 코어 실행기, 운영자 알림을 엮는다', () => {
        const deps = createExplainerDeps();

        expect(deps.repository).toEqual({ marker: 'repo', db: mocks.db });
        expect(deps.topics).toBe(EXPLAINER_TOPICS);
        expect(deps.runExplainer).toBe(runMacroExplainer);
        expect(deps.notify).toBe(notifyOperator);
    });

    it('감사 키가 있으면 감사 모델 이름을, 없으면 null을 알린다', () => {
        vi.stubEnv('DEEPSEEK_API_KEY', 'k');
        expect(createExplainerDeps().auditModel).toBe('deepseek-v4.1-flash');
        vi.stubEnv('DEEPSEEK_API_KEY', '');
        expect(createExplainerDeps().auditModel).toBeNull();
    });

    it('감사 훅은 받은 근거로 만든다', () => {
        const sources = [{ id: 's1' }] as never;

        createExplainerDeps().createAudit(sources);

        expect(mocks.createExplainerAudit).toHaveBeenCalledWith(sources);
    });

    it('근거 문서는 공식 발행처 fetcher로 받는다', async () => {
        mocks.fetchOfficialSource.mockResolvedValue({
            ok: false,
            reason: 'http',
        });

        await createExplainerDeps().fetchSource('https://www.bls.gov/cpi/');

        expect(mocks.fetchOfficialSource).toHaveBeenCalledWith(
            'https://www.bls.gov/cpi/'
        );
    });

    it('캐시 무효화는 가이드 태그를 즉시(max) 비운다', () => {
        createExplainerDeps().revalidate();

        expect(mocks.revalidateTag).toHaveBeenCalledWith(
            GUIDE_CACHE_TAG,
            'max'
        );
    });

    it('다가오는 캘린더는 오늘(ET)부터 US 이벤트를 읽어 기본형 이름만 중복 없이 돌려준다', async () => {
        mocks.listInRange.mockResolvedValue([
            { event: 'CPI MoM (Nov)' },
            { event: 'CPI MoM (Dec)' },
            { event: 'Fed Interest Rate Decision' },
        ]);

        const bases = await createExplainerDeps().loadCalendarBases(
            new Date('2026-12-14T04:30:00Z')
        );

        expect(bases).toEqual(['CPI MoM', 'Fed Interest Rate Decision']);
        const [from, to, country] = defined(
            mocks.listInRange.mock.lastCall
        ) as [string, string, string];
        expect(from).toBe('2026-12-13');
        expect(country).toBe('US');
        expect(to > from).toBe(true);
    });

    it('가이드 용어 수요는 지금부터 30일 전 이후의 것을 읽는다', async () => {
        mocks.countSince.mockResolvedValue([{ topicKey: 'cpi', count: 4 }]);

        const demand = await createExplainerDeps().loadTopicDemand(
            new Date('2026-12-14T04:30:00Z')
        );

        expect(demand).toEqual([{ topicKey: 'cpi', count: 4 }]);
        expect(mocks.countSince).toHaveBeenCalledWith(
            new Date('2026-11-14T04:30:00Z')
        );
    });
});

describe('createIssueExplainerDeps', () => {
    afterEach(() => {
        vi.clearAllMocks();
    });

    it('같은 db의 이슈 저장소와 코어 실행기, 운영자 알림을 엮는다', () => {
        const deps = createIssueExplainerDeps();

        expect(deps.repository).toEqual({ marker: 'issue-repo', db: mocks.db });
        expect(deps.runExplainer).toBe(runMacroExplainer);
        expect(deps.notify).toBe(notifyOperator);
    });

    it('근거는 공식 발행처 fetcher로, 감사 훅은 받은 근거로 만든다', async () => {
        mocks.fetchOfficialSource.mockResolvedValue({
            ok: false,
            reason: 'http',
        });
        const deps = createIssueExplainerDeps();
        const sources = [{ id: 's1' }] as never;

        await deps.fetchSource('https://www.sec.gov/a');
        deps.createAudit(sources);

        expect(mocks.fetchOfficialSource).toHaveBeenCalledWith(
            'https://www.sec.gov/a'
        );
        expect(mocks.createExplainerAudit).toHaveBeenCalledWith(sources);
    });

    it('캐시 무효화는 그 이슈 페이지 태그를 즉시(max) 비운다', () => {
        createIssueExplainerDeps().revalidateIssue('nyse-hours-20261210');

        expect(mocks.revalidateTag).toHaveBeenCalledWith(
            marketIssueCacheTag('nyse-hours-20261210'),
            'max'
        );
    });
});
