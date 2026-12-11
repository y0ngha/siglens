import { runFeedbackDigest } from '@/app/api/cron/feedback-digest/runFeedbackDigest';
import type { FeedbackDigestRow } from '@/entities/feedback/lib/types';
import { MS_PER_DAY } from '@/shared/config/time';
import { defined } from '@/shared/test-utils/defined';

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

    describe('주간 대화 품질 구역', () => {
        /** 2026-12-21은 KST 월요일, 12-22는 화요일이다. 12-14(월요일)는 비회원 대화 저장 시행일(12-17) 전이다. */
        const MONDAY = new Date('2026-12-21T00:05:00Z');
        const TUESDAY = new Date('2026-12-22T00:05:00Z');
        const SUNDAY_UTC_MONDAY_KST = new Date('2026-12-20T15:30:00Z');
        const MONDAY_BEFORE_EFFECTIVE = new Date('2026-12-14T00:05:00Z');

        const emptyWindow = {
            rows: [],
            truncated: false,
            dislikes: 0,
        };

        function sentMail(notifier: ReturnType<typeof makeDeps>['notifier']) {
            return defined(notifier.mock.lastCall?.[0]);
        }

        function makeQuality(enabled = true) {
            const loadWindow = vi.fn().mockResolvedValue({
                ...emptyWindow,
                dislikes: 2,
            });
            return {
                loadWindow,
                chatQuality: {
                    enabled,
                    repository: { loadWindow },
                    random: () => 0,
                },
            };
        }

        it('KST 월요일이면 이번 주와 지난주를 읽어 피드백 메일 아래에 붙인다', async () => {
            const { deps, notifier } = makeDeps();
            const { loadWindow, chatQuality } = makeQuality();

            await runFeedbackDigest(MONDAY, { ...deps, chatQuality });

            const start = new Date(MONDAY.getTime() - 7 * DAY);
            const prevStart = new Date(start.getTime() - 7 * DAY);
            expect(loadWindow).toHaveBeenCalledWith(start, MONDAY);
            expect(loadWindow).toHaveBeenCalledWith(prevStart, start);
            const mail = sentMail(notifier);
            expect(mail.subject).toContain('AI 응답 피드백 요약');
            expect(mail.text).toContain('[주간 대화 품질');
            expect(mail.html).toContain('주간 대화 품질');
            expect(mail.text.indexOf('피드백')).toBeLessThan(
                mail.text.indexOf('[주간 대화 품질')
            );
        });

        it('UTC로는 일요일이어도 KST로 월요일이면 붙인다', async () => {
            const { deps, notifier } = makeDeps();
            const { chatQuality } = makeQuality();

            await runFeedbackDigest(SUNDAY_UTC_MONDAY_KST, {
                ...deps,
                chatQuality,
            });

            expect(sentMail(notifier).text).toContain('[주간 대화 품질');
        });

        it('월요일이 아니면 읽지도 붙이지도 않는다', async () => {
            const { deps, notifier } = makeDeps();
            const { loadWindow, chatQuality } = makeQuality();

            await runFeedbackDigest(TUESDAY, { ...deps, chatQuality });

            expect(loadWindow).not.toHaveBeenCalled();
            expect(sentMail(notifier).text).not.toContain('주간 대화 품질');
        });

        it('비회원 대화 저장 시행일(2026-12-17) 전 월요일에는 읽지도 붙이지도 않는다', async () => {
            const { deps, notifier } = makeDeps();
            const { loadWindow, chatQuality } = makeQuality();

            await runFeedbackDigest(MONDAY_BEFORE_EFFECTIVE, {
                ...deps,
                chatQuality,
            });

            expect(loadWindow).not.toHaveBeenCalled();
            expect(sentMail(notifier).text).not.toContain('주간 대화 품질');
        });

        it('이번 주 대화가 없으면 한 줄로 알린다', async () => {
            const { deps, notifier } = makeDeps();
            const { chatQuality } = makeQuality();

            await runFeedbackDigest(MONDAY, { ...deps, chatQuality });

            expect(sentMail(notifier).text).toContain(
                '이번 주 비회원 대화가 없어요'
            );
        });

        it('월요일 구역이 붙은 메일 발송이 던져도 파기는 실행한다', async () => {
            const { deps, notifier, deleteOlderThan } = makeDeps();
            const { chatQuality } = makeQuality();
            notifier.mockRejectedValue(new Error('resend down'));

            await runFeedbackDigest(MONDAY, { ...deps, chatQuality });

            expect(notifier).toHaveBeenCalledTimes(1);
            expect(console.error).toHaveBeenCalledWith(
                '[feedback-digest] digest failed:',
                expect.any(Error)
            );
            expect(deleteOlderThan).toHaveBeenCalledTimes(1);
            expect(deleteOlderThan).toHaveBeenCalledWith(
                new Date(MONDAY.getTime() - 365 * DAY)
            );
        });

        it('스위치가 꺼져 있으면 월요일에도 읽지 않는다', async () => {
            const { deps, notifier } = makeDeps();
            const { loadWindow, chatQuality } = makeQuality(false);

            await runFeedbackDigest(MONDAY, { ...deps, chatQuality });

            expect(loadWindow).not.toHaveBeenCalled();
            expect(sentMail(notifier).text).not.toContain('주간 대화 품질');
        });

        it('그날 피드백이 0건이어도 월요일에는 구역만 단독으로 보낸다', async () => {
            const { deps, notifier } = makeDeps([]);
            const { chatQuality } = makeQuality();

            await runFeedbackDigest(MONDAY, { ...deps, chatQuality });

            const mail = sentMail(notifier);
            expect(mail.subject).toBe('[SIGLENS] 주간 대화 품질 2026-12-21');
            expect(mail.text).toContain('[주간 대화 품질');
        });

        it('품질 집계가 실패해도 일일 피드백 요약은 보낸다', async () => {
            const { deps, notifier } = makeDeps();
            const { loadWindow, chatQuality } = makeQuality();
            loadWindow.mockRejectedValue(new Error('db lost'));

            await runFeedbackDigest(MONDAY, { ...deps, chatQuality });

            expect(console.error).toHaveBeenCalledWith(
                '[feedback-digest] chat quality failed:',
                expect.any(Error)
            );
            const mail = sentMail(notifier);
            expect(mail.subject).toContain('AI 응답 피드백 요약');
            expect(mail.text).not.toContain('주간 대화 품질');
        });

        it('품질 집계가 실패하고 피드백도 없으면 아무것도 보내지 않지만 파기는 한다', async () => {
            const { deps, notifier, deleteOlderThan } = makeDeps([]);
            const { loadWindow, chatQuality } = makeQuality();
            loadWindow.mockRejectedValue(new Error('db lost'));

            await runFeedbackDigest(MONDAY, { ...deps, chatQuality });

            expect(notifier).not.toHaveBeenCalled();
            expect(deleteOlderThan).toHaveBeenCalledTimes(1);
        });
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
        overrides: { enabled?: boolean; secret?: string | null } = {}
    ) {
        const base = makeDeps();
        const listPublishedSince = vi.fn().mockResolvedValue(items);
        return {
            ...base,
            listPublishedSince,
            deps: {
                ...base.deps,
                explainers: {
                    enabled: overrides.enabled ?? true,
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

    it('해설 크론이 꺼져 있고 지난주에도 발행이 없으면 구역을 만들지 않는다', async () => {
        const { deps, notifier } = withExplainers([], { enabled: false });

        await runFeedbackDigest(MONDAY_KST, deps);

        expect(notifier.mock.lastCall?.[0].text).not.toContain('발행 목록');
    });

    it('해설 크론이 꺼져 있어도 지난주에 발행한 글이 있으면 목록을 보낸다', async () => {
        const { deps, notifier } = withExplainers([ITEM], { enabled: false });

        await runFeedbackDigest(MONDAY_KST, deps);

        expect(notifier.mock.lastCall?.[0].text).toContain(
            '소비자물가지수(CPI)란'
        );
    });

    it('켜져 있는데 이번 주 발행이 없으면 없다는 한 줄을 싣는다', async () => {
        const { deps, notifier } = withExplainers([]);

        await runFeedbackDigest(MONDAY_KST, deps);

        expect(notifier.mock.lastCall?.[0].text).toContain(
            '이번 주에 새로 발행한 해설이 없어요'
        );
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

    it('품질 구역과 발행 목록이 함께 붙을 때 순서는 품질, 발행 목록이다', async () => {
        const { deps, notifier } = withExplainers();
        const quality = {
            enabled: true,
            repository: {
                loadWindow: vi.fn().mockResolvedValue({
                    rows: [],
                    truncated: false,
                    dislikes: 2,
                }),
            },
            random: () => 0.5,
        };

        await runFeedbackDigest(new Date('2026-12-21T00:05:00Z'), {
            ...deps,
            chatQuality: quality as never,
        });

        const text = notifier.mock.lastCall?.[0].text as string;
        expect(text.indexOf('주간 대화 품질')).toBeGreaterThan(-1);
        expect(text.indexOf('이번 주 발행 목록')).toBeGreaterThan(
            text.indexOf('주간 대화 품질')
        );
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
        expect(listWeeklyActivity).toHaveBeenCalledWith(
            new Date(MONDAY_KST.getTime() - 7 * DAY)
        );
        const mail = notifier.mock.lastCall?.[0];
        expect(mail.subject).toContain('AI 응답 피드백 요약');
        expect(mail.text).toContain('[이번 주 SEO 발행 현황]');
        expect(mail.text).toContain(
            '구독자 5명, 이번 주 새 구독 2명, 이번 주 수신 거부 1건'
        );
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
            '[SIGLENS] 이번 주 SEO 발행 현황 2026-11-09'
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
