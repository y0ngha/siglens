import { runFeedbackDigest } from '@/app/api/cron/feedback-digest/runFeedbackDigest';
import type { FeedbackDigestRow } from '@/entities/feedback/lib/types';
import { MS_PER_DAY } from '@/shared/config/time';

const NOW = new Date('2026-11-09T00:05:00Z');
const DAY = MS_PER_DAY;

const row: FeedbackDigestRow = {
    surface: 'siglens',
    vote: 'down',
    reasons: ['inaccurate'],
    comment: 'c',
    targetType: 'technical',
    symbol: 'AAPL',
    createdAt: new Date('2026-11-08T10:00:00Z'),
};

function makeDeps(rows: FeedbackDigestRow[] = [row]) {
    const listAiFeedbackSince = vi.fn().mockResolvedValue(rows);
    const deleteOlderThan = vi.fn().mockResolvedValue(3);
    const notifier = vi.fn().mockResolvedValue(true);
    return {
        deps: {
            repository: { listAiFeedbackSince, deleteOlderThan },
            notifier,
        },
        listAiFeedbackSince,
        deleteOlderThan,
        notifier,
    };
}

describe('runFeedbackDigest', () => {
    beforeEach(() => {
        vi.spyOn(console, 'log').mockImplementation(() => {});
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    it('지난 24시간 행을 조회해 요약 메일을 보낸다', async () => {
        const { deps, listAiFeedbackSince, notifier } = makeDeps();

        await runFeedbackDigest(NOW, deps);

        expect(listAiFeedbackSince).toHaveBeenCalledWith(
            new Date(NOW.getTime() - DAY)
        );
        expect(notifier).toHaveBeenCalledWith(
            expect.objectContaining({
                subject: expect.stringContaining('AI 응답 피드백 요약'),
            })
        );
    });

    it('행이 0건이면 메일을 보내지 않는다', async () => {
        const { deps, notifier } = makeDeps([]);

        await runFeedbackDigest(NOW, deps);

        expect(notifier).not.toHaveBeenCalled();
    });

    it('요약 뒤 365일이 지난 행을 삭제하고 로그를 남긴다', async () => {
        const { deps, deleteOlderThan } = makeDeps();

        await runFeedbackDigest(NOW, deps);

        expect(deleteOlderThan).toHaveBeenCalledWith(
            new Date(NOW.getTime() - 365 * DAY)
        );
        expect(console.log).toHaveBeenCalledWith(
            '[feedback-digest] purged 3 rows past retention'
        );
    });

    it('행이 0건이어도 파기는 실행한다', async () => {
        const { deps, deleteOlderThan } = makeDeps([]);

        await runFeedbackDigest(NOW, deps);

        expect(deleteOlderThan).toHaveBeenCalledTimes(1);
    });

    it('메일 단계가 실패해도 파기를 계속한다', async () => {
        const { deps, deleteOlderThan, notifier } = makeDeps();
        notifier.mockRejectedValue(new Error('resend down'));

        await runFeedbackDigest(NOW, deps);

        expect(console.error).toHaveBeenCalledWith(
            '[feedback-digest] digest failed:',
            expect.any(Error)
        );
        expect(deleteOlderThan).toHaveBeenCalledTimes(1);
    });

    it('파기가 실패하면 로그만 남기고 던지지 않는다', async () => {
        const { deps, deleteOlderThan } = makeDeps();
        deleteOlderThan.mockRejectedValue(new Error('db lost'));

        await expect(runFeedbackDigest(NOW, deps)).resolves.toBeUndefined();
        expect(console.error).toHaveBeenCalledWith(
            '[feedback-digest] purge failed:',
            expect.any(Error)
        );
    });
});

describe('runFeedbackDigest 주간 발행 목록 구역', () => {
    const MONDAY_KST = NOW; // 2026-11-09 09:05 KST, 월요일
    const TUESDAY_KST = new Date('2026-11-10T00:05:00Z');
    const SECRET = 'digest-secret-digest-secret-digest-1';
    const ITEM = {
        slug: 'cpi',
        title: '소비자물가지수(CPI)란',
        generatedAt: new Date('2026-11-06T04:40:00Z'),
    };

    beforeEach(() => {
        vi.spyOn(console, 'log').mockImplementation(() => {});
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    function withExplainers(
        items = [ITEM],
        overrides: { secret?: string | null } = {}
    ) {
        const base = makeDeps();
        const listPublishedSince = vi.fn().mockResolvedValue(items);
        return {
            ...base,
            listPublishedSince,
            deps: {
                ...base.deps,
                explainers: {
                    repository: { listPublishedSince },
                    secret:
                        overrides.secret === undefined
                            ? SECRET
                            : overrides.secret,
                    siteUrl: 'https://siglens.io',
                },
            },
        };
    }

    it('KST 월요일이면 지난 7일의 발행 목록을 읽어 피드백 메일 아래에 붙인다', async () => {
        const { deps, listPublishedSince, notifier } = withExplainers();

        await runFeedbackDigest(MONDAY_KST, deps);

        expect(listPublishedSince).toHaveBeenCalledWith(
            new Date(MONDAY_KST.getTime() - 7 * DAY)
        );
        const mail = notifier.mock.lastCall?.[0];
        expect(mail.subject).toContain('AI 응답 피드백 요약');
        expect(mail.text).toContain('[이번 주 발행 목록 (생성 해설)]');
        expect(mail.text).toContain('소비자물가지수(CPI)란');
        expect(mail.text).toContain('/api/explainer/unpublish?slug=cpi');
        expect(mail.html).toContain('<hr>');
    });

    it('UTC로는 일요일이어도 KST로 월요일이면 붙인다', async () => {
        const { deps, listPublishedSince } = withExplainers();

        await runFeedbackDigest(new Date('2026-11-08T23:30:00Z'), deps);

        expect(listPublishedSince).toHaveBeenCalledTimes(1);
    });

    it('월요일이 아니면 읽지도 붙이지도 않는다', async () => {
        const { deps, listPublishedSince, notifier } = withExplainers();

        await runFeedbackDigest(TUESDAY_KST, deps);

        expect(listPublishedSince).not.toHaveBeenCalled();
        expect(notifier.mock.lastCall?.[0].text).not.toContain('발행 목록');
    });

    it('그날 피드백이 0건이어도 월요일에는 구역만 단독으로 보낸다(제목은 발행 목록)', async () => {
        const base = withExplainers();
        base.deps.repository.listAiFeedbackSince = vi
            .fn()
            .mockResolvedValue([]);

        await runFeedbackDigest(MONDAY_KST, base.deps);

        expect(base.notifier).toHaveBeenCalledTimes(1);
        const mail = base.notifier.mock.lastCall?.[0];
        expect(mail.subject).toBe('[SIGLENS] 이번 주 발행 목록 2026-11-09');
        expect(mail.text).toContain('소비자물가지수(CPI)란');
    });

    it('이번 주 발행이 없으면 구역을 만들지 않는다', async () => {
        const { deps, notifier } = withExplainers([]);

        await runFeedbackDigest(MONDAY_KST, deps);

        expect(notifier.mock.lastCall?.[0].text).not.toContain('발행 목록');
    });

    it('서명 비밀값이 없으면 내리기 링크 없이 목록만 싣는다', async () => {
        const { deps, notifier } = withExplainers([ITEM], { secret: null });

        await runFeedbackDigest(MONDAY_KST, deps);

        const text = notifier.mock.lastCall?.[0].text as string;
        expect(text).toContain('소비자물가지수(CPI)란');
        expect(text).not.toContain('/api/explainer/unpublish');
    });

    it('목록 조회가 실패해도 일일 피드백 요약은 보낸다', async () => {
        const { deps, listPublishedSince, notifier } = withExplainers();
        listPublishedSince.mockRejectedValue(new Error('db down'));

        await runFeedbackDigest(MONDAY_KST, deps);

        expect(notifier).toHaveBeenCalledTimes(1);
        expect(notifier.mock.lastCall?.[0].text).not.toContain('발행 목록');
    });

    it('explainers 의존성이 없으면(기존 호출) 아무것도 바뀌지 않는다', async () => {
        const { deps, notifier } = makeDeps();

        await runFeedbackDigest(MONDAY_KST, deps);

        expect(notifier.mock.lastCall?.[0].text).not.toContain('발행 목록');
    });
});

describe('runFeedbackDigest 주간 SEO 발행 현황 구역', () => {
    const MONDAY_KST = NOW;
    const TUESDAY_KST = new Date('2026-11-10T00:05:00Z');

    beforeEach(() => {
        vi.spyOn(console, 'log').mockImplementation(() => {});
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    function withSeo() {
        const base = makeDeps();
        const listWeeklyRows = vi.fn().mockResolvedValue([]);
        const listWeeklyActivity = vi
            .fn()
            .mockResolvedValue({ published: [], retiredCount: 0 });
        const listPublishedSince = vi.fn().mockResolvedValue([]);
        const listHeldBackSince = vi.fn().mockResolvedValue([]);
        const listNoindexSince = vi.fn().mockResolvedValue([]);
        const subscriptionStats = vi.fn().mockResolvedValue({
            subscribers: 5,
            addedSince: 2,
            unsubscribedSince: 1,
        });
        return {
            ...base,
            listWeeklyRows,
            listWeeklyActivity,
            listHeldBackSince,
            listNoindexSince,
            subscriptionStats,
            deps: {
                ...base.deps,
                seo: {
                    articles: { listWeeklyRows },
                    issues: { listWeeklyActivity },
                    guides: {
                        listPublishedSince,
                        listHeldBackSince,
                        listNoindexSince,
                    },
                    marketWrap: { subscriptionStats },
                },
            },
        };
    }

    it('KST 월요일이면 지난 7일을 읽어 피드백 메일 아래에 붙인다', async () => {
        const { deps, listWeeklyRows, listWeeklyActivity, notifier } =
            withSeo();

        await runFeedbackDigest(MONDAY_KST, deps);

        expect(listWeeklyRows).toHaveBeenCalledWith('2026-11-02');
        // 두 시장을 각각 명시해 읽고 합친다.
        expect(listWeeklyActivity).toHaveBeenCalledWith(
            'us',
            new Date(MONDAY_KST.getTime() - 7 * DAY)
        );
        expect(listWeeklyActivity).toHaveBeenCalledWith(
            'kr',
            new Date(MONDAY_KST.getTime() - 7 * DAY)
        );
        const mail = notifier.mock.lastCall?.[0];
        expect(mail.subject).toContain('AI 응답 피드백 요약');
        expect(mail.text).toContain('[이번 주 SEO 발행 현황]');
        expect(mail.text).toContain(
            '구독자 5명, 이번 주 새 구독 2명, 이번 주 수신 거부 1건'
        );
    });

    it('내려간 이슈 수는 두 시장의 합이다', async () => {
        const { deps, listWeeklyActivity, notifier } = withSeo();
        listWeeklyActivity.mockImplementation(async (market: string) => ({
            published: [],
            retiredCount: market === 'us' ? 2 : 3,
        }));

        await runFeedbackDigest(MONDAY_KST, deps);

        expect(notifier.mock.lastCall?.[0].text).toContain('내려간 이슈 5건');
    });

    it('월요일이 아니면 읽지도 붙이지도 않는다', async () => {
        const { deps, listWeeklyRows, notifier } = withSeo();

        await runFeedbackDigest(TUESDAY_KST, deps);

        expect(listWeeklyRows).not.toHaveBeenCalled();
        expect(notifier.mock.lastCall?.[0].text).not.toContain('SEO 발행 현황');
    });

    it('그날 피드백이 0건이어도 월요일에는 구역만 단독으로 보낸다', async () => {
        const base = withSeo();
        base.listWeeklyRows.mockResolvedValue([]);
        const { deps, notifier } = {
            ...base,
            deps: {
                ...base.deps,
                repository: {
                    ...base.deps.repository,
                    listAiFeedbackSince: vi.fn().mockResolvedValue([]),
                },
            },
        };

        await runFeedbackDigest(MONDAY_KST, deps);

        expect(notifier.mock.lastCall?.[0].subject).toBe(
            '[SIGLENS] 이번 주 SEO 발행 현황 2026-11-09 (SEO 발행 0건, 색인 0건)'
        );
    });

    it('제목에 이번 주 발행·색인 건수와 점검에 걸린 글 수를 붙인다', async () => {
        const base = withSeo();
        const held = (title: string) => ({ title, generation: null });
        base.deps.seo.guides.listPublishedSince = vi
            .fn()
            .mockResolvedValue([{}, {}, {}]);
        base.listNoindexSince.mockResolvedValue([held('가')]);
        base.listHeldBackSince.mockResolvedValue([held('나')]);

        await runFeedbackDigest(MONDAY_KST, base.deps);

        // 공개 3편 중 noindex 1편이라 색인 2편, 걸린 글은 noindex 1편과 비공개 1편이다.
        expect(base.notifier.mock.lastCall?.[0].subject).toMatch(
            /AI 응답 피드백 요약.* \(SEO 발행 3건, 색인 2건, 점검 걸림 2건\)$/
        );
    });

    it('집계가 실패해도 일일 피드백 요약은 보낸다', async () => {
        const { deps, listHeldBackSince, notifier } = withSeo();
        listHeldBackSince.mockRejectedValue(new Error('db down'));

        await runFeedbackDigest(MONDAY_KST, deps);

        const mail = notifier.mock.lastCall?.[0];
        expect(mail.subject).toContain('AI 응답 피드백 요약');
        expect(mail.text).not.toContain('SEO 발행 현황');
    });

    it('seo 의존성이 없으면(기존 호출) 아무것도 바뀌지 않는다', async () => {
        const { deps, notifier } = makeDeps();

        await runFeedbackDigest(MONDAY_KST, deps);

        expect(notifier.mock.lastCall?.[0].text).not.toContain('SEO 발행 현황');
    });

    it('개인정보 규칙: 메일에 대화 문장이 들어가지 않는다(집계와 제목뿐)', async () => {
        const { deps, notifier } = withSeo();

        await runFeedbackDigest(MONDAY_KST, deps);

        const text = notifier.mock.lastCall?.[0].text as string;
        expect(text.split('[이번 주 SEO 발행 현황]')[1]).not.toMatch(
            /대화|질문|답변/
        );
    });
});
