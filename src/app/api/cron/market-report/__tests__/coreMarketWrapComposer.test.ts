const mocks = vi.hoisted(() => ({
    runMarketWrap: vi.fn(),
}));

vi.mock('@y0ngha/siglens-core', async importOriginal => ({
    ...(await importOriginal<typeof import('@y0ngha/siglens-core')>()),
    runMarketWrap: mocks.runMarketWrap,
}));

import type { MockInstance } from 'vitest';
import { buildUsCloseSnapshot } from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import { buildUsPreopenSnapshot } from '@/entities/market-article/__tests__/fixtures/usPreopenSnapshot';
import { coreMarketWrapComposer } from '../coreMarketWrapComposer';
import { toMarketPreopenInput } from '../toMarketPreopenInput';
import { toMarketWrapInput } from '../toMarketWrapInput';

const INPUT = toMarketWrapInput(buildUsCloseSnapshot());

const PUBLISHED_RESULT = {
    status: 'published',
    narrative: {
        summary: '대형주는 보합이었어요.\n소형주는 강했어요.',
        paragraphs: [
            {
                topic: 'drivers',
                body: '근원 물가가 나왔어요.\n지수는 크게 움직이지 않았어요.',
                sourceIds: ['a1', 'a2'],
            },
            {
                topic: 'expectations',
                body: '선물은 동결을 가리켜요.',
                sourceIds: [],
            },
        ],
    },
    verification: {
        attempts: [
            {
                narrative: null,
                check: {
                    ok: false,
                    issues: [
                        {
                            where: 1,
                            kind: 'writing',
                            excerpt: '많이 올랐어요',
                            reason: '문장이 너무 길어요',
                        },
                    ],
                },
                review: {
                    verdict: 'fail',
                    issues: [
                        {
                            where: 'summary',
                            kind: 'writing',
                            excerpt: '대형주는',
                            reason: '줄바꿈이 없어요',
                        },
                    ],
                },
            },
            {
                narrative: null,
                check: { ok: true, issues: [] },
                review: { verdict: 'pass', issues: [] },
            },
        ],
    },
    model: 'deepseek-v4.1-pro',
    promptVersions: { write: '2026-12-11.5', review: '2026-12-11.6' },
};

describe('coreMarketWrapComposer', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('published 결과를 글 모델로 옮기고 줄바꿈을 그대로 둔다', async () => {
        mocks.runMarketWrap.mockResolvedValue(PUBLISHED_RESULT);

        const result = await coreMarketWrapComposer(INPUT);

        expect({
            status: result.status,
            narrative: result.narrative,
            model: result.model,
        }).toEqual({
            status: 'published',
            narrative: {
                summary: '대형주는 보합이었어요.\n소형주는 강했어요.',
                paragraphs: [
                    {
                        topic: 'drivers',
                        body: '근원 물가가 나왔어요.\n지수는 크게 움직이지 않았어요.',
                        sourceIds: ['a1', 'a2'],
                    },
                    {
                        topic: 'expectations',
                        body: '선물은 동결을 가리켜요.',
                        sourceIds: [],
                    },
                ],
            },
            model: 'deepseek-v4.1-pro',
        });
    });

    it('프롬프트 버전은 열에는 이어서, 검증 기록에는 따로 남긴다', async () => {
        mocks.runMarketWrap.mockResolvedValue(PUBLISHED_RESULT);

        const result = await coreMarketWrapComposer(INPUT);

        expect({
            promptVersion: result.promptVersion,
            promptVersions: result.verification.promptVersions,
        }).toEqual({
            promptVersion: '2026-12-11.5/2026-12-11.6',
            promptVersions: { write: '2026-12-11.5', review: '2026-12-11.6' },
        });
    });

    it('시도마다 검사·검토 결과를 싣고 writing 결함도 지우지 않는다', async () => {
        mocks.runMarketWrap.mockResolvedValue(PUBLISHED_RESULT);

        const result = await coreMarketWrapComposer(INPUT);

        expect(result.verification.attempts).toEqual([
            {
                check: {
                    ok: false,
                    problems: [
                        {
                            kind: 'writing',
                            detail: '2번째 단락: 많이 올랐어요 (문장이 너무 길어요)',
                        },
                    ],
                },
                review: {
                    verdict: 'fail',
                    issues: [
                        {
                            where: 'summary',
                            kind: 'writing',
                            excerpt: '대형주는',
                            reason: '줄바꿈이 없어요',
                        },
                    ],
                },
            },
            {
                check: { ok: true, problems: [] },
                review: { verdict: 'pass', issues: [] },
            },
        ]);
    });

    it('요약 결함의 위치는 요약으로 적는다', async () => {
        mocks.runMarketWrap.mockResolvedValue({
            ...PUBLISHED_RESULT,
            verification: {
                attempts: [
                    {
                        narrative: null,
                        check: {
                            ok: false,
                            issues: [
                                {
                                    where: 'summary',
                                    kind: 'number',
                                    excerpt: '1.2%',
                                    reason: '입력에 없는 숫자예요',
                                },
                            ],
                        },
                        review: null,
                    },
                ],
            },
        });

        const result = await coreMarketWrapComposer(INPUT);

        expect(result.verification.attempts[0]?.check?.problems).toEqual([
            {
                kind: 'number',
                detail: '요약: 1.2% (입력에 없는 숫자예요)',
            },
        ]);
    });

    it('data_only는 서술 없이 시도 기록과 모델을 남긴다', async () => {
        mocks.runMarketWrap.mockResolvedValue({
            status: 'data_only',
            narrative: null,
            verification: {
                attempts: [{ narrative: null, check: null, review: null }],
            },
            model: 'deepseek-v4.1-pro',
            promptVersions: { write: 'w', review: 'r' },
        });

        const result = await coreMarketWrapComposer(INPUT);

        expect(result).toEqual({
            status: 'data_only',
            narrative: null,
            verification: {
                attempts: [{ check: null, review: null }],
                promptVersions: { write: 'w', review: 'r' },
            },
            model: 'deepseek-v4.1-pro',
            promptVersion: 'w/r',
        });
    });

    describe('검증 로그', () => {
        let spy: MockInstance<typeof console.log>;

        beforeEach(() => {
            spy = vi.spyOn(console, 'log');
            spy.mockImplementation(() => undefined);
        });

        afterEach(() => {
            spy.mockRestore();
        });

        function loggedVerification() {
            const call = spy.mock.calls.find(
                ([tag]) => tag === '[market-wrap] verification'
            );
            return call === undefined ? undefined : JSON.parse(String(call[1]));
        }

        it('시도마다 검사·검토 이슈를 종류@위치: 사유 «발췌»로 한 줄에 남긴다', async () => {
            mocks.runMarketWrap.mockResolvedValue({
                ...PUBLISHED_RESULT,
                status: 'data_only',
                narrative: null,
                market: 'kr',
                session: 'close',
                model: 'deepseek-v4.1-flash',
                verification: {
                    attempts: [
                        PUBLISHED_RESULT.verification.attempts[0],
                        { narrative: null, check: null, review: null },
                    ],
                },
            });

            await coreMarketWrapComposer(INPUT);

            expect(loggedVerification()).toEqual({
                market: 'kr',
                session: 'close',
                status: 'data_only',
                model: 'deepseek-v4.1-flash',
                attempts: [
                    {
                        attempt: 1,
                        draft: false,
                        check: [
                            'writing@p2: 문장이 너무 길어요 «많이 올랐어요»',
                        ],
                        review: {
                            verdict: 'fail',
                            issues: [
                                'writing@summary: 줄바꿈이 없어요 «대형주는»',
                            ],
                        },
                    },
                    { attempt: 2, draft: false, check: null, review: null },
                ],
            });
        });

        it('문장을 빼고 낸 글은 몇 번째 시도에서 무엇을 뺐는지 남긴다', async () => {
            const sentence = '가'.repeat(100);
            mocks.runMarketWrap.mockResolvedValue({
                ...PUBLISHED_RESULT,
                verification: {
                    ...PUBLISHED_RESULT.verification,
                    trimmed: { attempt: 1, removed: [sentence] },
                },
            });

            const result = await coreMarketWrapComposer(INPUT);

            expect(result.verification.trimmed).toEqual({
                attempt: 1,
                removed: [sentence],
            });
            expect(loggedVerification().trimmed).toEqual({
                attempt: 2,
                removed: ['가'.repeat(60)],
            });
        });

        it('그대로 통과한 글에는 뺀 문장 기록이 없다', async () => {
            mocks.runMarketWrap.mockResolvedValue(PUBLISHED_RESULT);

            const result = await coreMarketWrapComposer(INPUT);

            expect(result.verification).not.toHaveProperty('trimmed');
            expect(loggedVerification()).not.toHaveProperty('trimmed');
        });

        it('긴 발췌와 사유는 잘라서 싣는다', async () => {
            mocks.runMarketWrap.mockResolvedValue({
                ...PUBLISHED_RESULT,
                verification: {
                    attempts: [
                        {
                            narrative: null,
                            check: { ok: true, issues: [] },
                            review: {
                                verdict: 'fail',
                                issues: [
                                    {
                                        where: 0,
                                        kind: 'number',
                                        excerpt: '가'.repeat(100),
                                        reason: '나'.repeat(300),
                                    },
                                ],
                            },
                        },
                    ],
                },
            });

            await coreMarketWrapComposer(INPUT);

            const { issues } = loggedVerification().attempts[0].review;
            expect(issues).toEqual([
                `number@p1: ${'나'.repeat(200)} «${'가'.repeat(60)}»`,
            ]);
        });
    });

    it('입력과 중단 신호를 core에 그대로 넘긴다', async () => {
        mocks.runMarketWrap.mockResolvedValue(PUBLISHED_RESULT);
        const signal = new AbortController().signal;

        await coreMarketWrapComposer(INPUT, { signal });

        expect(mocks.runMarketWrap).toHaveBeenCalledWith(INPUT, { signal });
    });

    it('신호가 없으면 옵션 없이 부른다', async () => {
        mocks.runMarketWrap.mockResolvedValue(PUBLISHED_RESULT);

        await coreMarketWrapComposer(INPUT);

        expect(mocks.runMarketWrap).toHaveBeenCalledWith(INPUT, undefined);
    });

    it('공급자 오류는 삼키지 않고 그대로 던진다', async () => {
        const error = new Error('deepseek 503');
        mocks.runMarketWrap.mockRejectedValue(error);

        await expect(coreMarketWrapComposer(INPUT)).rejects.toBe(error);
    });
});

describe('coreMarketWrapComposer: 장 시작 전 입력', () => {
    const PREOPEN_RESULT = {
        status: 'published',
        narrative: {
            summary: '선물은 전 거래일 종가보다 높아요.',
            paragraphs: [
                {
                    topic: 'overnight_futures',
                    body: 'S&P 500 선물은 0.30% 높아요.',
                    sourceIds: ['news-1'],
                },
                {
                    topic: 'today_schedule',
                    body: '밤 10시 30분에 실업수당 청구 건수가 나와요.',
                    sourceIds: [],
                },
            ],
        },
        verification: {
            attempts: [
                {
                    narrative: null,
                    check: { ok: true, issues: [] },
                    review: { verdict: 'pass', issues: [] },
                },
            ],
        },
        model: 'deepseek-v4.1-pro',
        promptVersions: { write: '2026-12-11.1', review: '2026-12-11.1' },
    };

    it('장 시작 전 입력을 core에 그대로 넘기고 장 시작 전 단락 주제를 글 모델로 옮긴다', async () => {
        const input = toMarketPreopenInput(buildUsPreopenSnapshot());
        mocks.runMarketWrap.mockResolvedValue(PREOPEN_RESULT);

        const result = await coreMarketWrapComposer(input);

        expect(mocks.runMarketWrap).toHaveBeenCalledWith(input, undefined);
        expect(result.narrative?.paragraphs.map(p => p.topic)).toEqual([
            'overnight_futures',
            'today_schedule',
        ]);
        expect(result.promptVersion).toBe('2026-12-11.1/2026-12-11.1');
        expect(result.status).toBe('published');
    });
});
