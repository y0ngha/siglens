import { assembleTurns } from '../lib/assembleTurns';
import { computeStats, percentile90 } from '../lib/computeStats';
import type { QualityToolCall } from '../model';
import { okTool, turnRows } from './fixtures';

const emptyTool = (name: string): QualityToolCall => ({
    name,
    outcome: 'empty',
    substitute: false,
});
const errorTool = (name: string): QualityToolCall => ({
    name,
    outcome: 'error',
    substitute: false,
});
const extras = { dislikes: 4, truncated: false };

describe('percentile90', () => {
    it('nearest-rank 방식이다: 10개면 9번째 값', () => {
        const values = [10, 20, 30, 40, 50, 60, 70, 80, 90, 1000];
        expect(percentile90(values)).toBe(90);
    });

    it('입력 순서와 무관하고 입력을 바꾸지 않는다', () => {
        const values = [3, 1, 2];
        expect(percentile90(values)).toBe(3);
        expect(values).toEqual([3, 1, 2]);
    });

    it('값이 없으면 null이다', () => {
        expect(percentile90([])).toBeNull();
    });
});

describe('computeStats', () => {
    it('도구 호출·오류·빈 결과·대체 분석을 센다', () => {
        const turns = assembleTurns([
            ...turnRows({
                ref: 'a',
                question: '하나',
                tools: [
                    okTool('get_quote'),
                    errorTool('get_news'),
                    emptyTool('get_news'),
                    { ...okTool('get_cached_analysis'), substitute: true },
                ],
            }),
            ...turnRows({
                ref: 'b',
                question: '둘',
                tools: [emptyTool('get_quote'), emptyTool('get_news')],
            }),
        ]);

        const stats = computeStats(turns, extras);

        expect(stats).toMatchObject({
            turns: 2,
            conversations: 2,
            toolCalls: 6,
            toolErrors: 1,
            emptyTotal: 3,
            substituteCount: 1,
        });
        expect(stats.emptyByTool).toEqual([
            { name: 'get_news', count: 2 },
            { name: 'get_quote', count: 1 },
        ]);
    });

    it('빈 결과 도구 목록은 5개까지만 싣는다', () => {
        const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
        const turns = assembleTurns(
            turnRows({
                ref: 'a',
                question: 'q',
                tools: names.map(emptyTool),
            })
        );

        const stats = computeStats(turns, extras);

        expect(stats.emptyByTool).toHaveLength(5);
        expect(stats.emptyTotal).toBe(7);
    });

    it('한도 오류 코드만 쿼터 차단으로 센다', () => {
        const turns = assembleTurns([
            ...turnRows({
                ref: 'a',
                question: 'q1',
                status: 'error',
                usage: { error: 'turn_limit' },
            }),
            ...turnRows({
                ref: 'b',
                question: 'q2',
                status: 'error',
                usage: { error: 'rate_limited' },
            }),
            ...turnRows({
                ref: 'c',
                question: 'q3',
                status: 'error',
                usage: { error: 'provider_failed' },
            }),
        ]);

        expect(computeStats(turns, extras).quotaBlocked).toBe(2);
    });

    it('응답 시간 p90은 완료한 답만 본다', () => {
        const turns = assembleTurns(
            [1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000, 9000, 10000]
                .flatMap((ms, i) =>
                    turnRows({
                        ref: `c${i}`,
                        question: `q${i}`,
                        usage: { ms },
                    })
                )
                .concat(
                    turnRows({
                        ref: 'failed',
                        question: 'q',
                        status: 'error',
                        usage: { ms: 999_999 },
                    })
                )
        );

        expect(computeStats(turns, extras).p90Ms).toBe(9000);
    });

    it('같은 대화 안의 같은 질문만 반복으로 센다', () => {
        const turns = assembleTurns([
            ...turnRows({ ref: 'a', question: '삼성전자 전망?' }),
            ...turnRows({ ref: 'a', question: '삼성전자 전망', startSeq: 5 }),
            ...turnRows({
                ref: 'a',
                question: '삼성전자 전망!!',
                startSeq: 10,
            }),
            ...turnRows({ ref: 'b', question: '삼성전자 전망' }),
        ]);

        expect(computeStats(turns, extras).repeatedQuestions).toBe(2);
    });

    it('욕설과 불만 질문을 따로 센다', () => {
        const turns = assembleTurns([
            ...turnRows({ ref: 'a', question: '씨발 왜 이래' }),
            ...turnRows({ ref: 'b', question: '답이 틀렸어' }),
            ...turnRows({ ref: 'c', question: '삼성전자 전망' }),
        ]);

        expect(computeStats(turns, extras)).toMatchObject({
            profanityTurns: 1,
            complaintTurns: 1,
        });
    });

    it('싫어요 수와 절단 표시는 입력을 그대로 싣는다', () => {
        const stats = computeStats([], { dislikes: 7, truncated: true });

        expect(stats).toMatchObject({
            dislikes: 7,
            truncated: true,
            turns: 0,
            p90Ms: null,
        });
    });
});
