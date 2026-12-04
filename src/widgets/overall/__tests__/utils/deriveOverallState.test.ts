import type { OverallAnalysisResponse } from '@y0ngha/siglens-core';
import { AwaitingInteractionError } from '@/shared/lib/AwaitingInteractionError';
import { AnalysisRateLimitedError } from '@/shared/lib/sse/analysisRateLimit';
import { deriveOverallState } from '@/widgets/overall/utils/deriveOverallState';
import {
    OverallAnalysisError,
    OverallCooldownError,
    OverallLimitError,
} from '@/widgets/overall/utils/overallErrors';

const RESULT: OverallAnalysisResponse = {
    headlineKo: '헤드라인',
    technicalBulletsKo: [],
    fundamentalBulletsKo: [],
    newsBulletsKo: [],
    optionsBulletsKo: [],
    financialsBulletsKo: [],
    integratedConclusionKo: '결론',
    scenarios: [],
    riskFactorsKo: [],
};

const DATA = { data: RESULT, plain: '쉬운 설명' };
const FALLBACK = '폴백 문구';

const IDLE_INPUT = {
    data: undefined,
    error: null,
    isFetching: false,
    isGenerationAuthorized: false,
    isChecking: false,
    fallbackMessage: FALLBACK,
};

const RATE_LIMIT_PAYLOAD = {
    audience: 'guest',
    reason: 'quota',
    retryAt: 0,
} as const;

describe('deriveOverallState', () => {
    describe('결과가 없을 때', () => {
        it('생성 요청도 엿보기도 없으면 받기 버튼(idle)이다 — 서버 HTML도 이 상태다', () => {
            expect(deriveOverallState(IDLE_INPUT)).toEqual({ status: 'idle' });
        });

        it('마운트 엿보기가 답을 기다리면 checking이다', () => {
            expect(
                deriveOverallState({ ...IDLE_INPUT, isChecking: true })
            ).toEqual({ status: 'checking' });
        });

        it('생성을 요청했으면 엿보기 중이어도 submitting이다', () => {
            expect(
                deriveOverallState({
                    ...IDLE_INPUT,
                    isChecking: true,
                    isGenerationAuthorized: true,
                })
            ).toEqual({ status: 'submitting' });
        });

        it('캐시 미스 대기(AwaitingInteractionError)는 idle이다', () => {
            expect(
                deriveOverallState({
                    ...IDLE_INPUT,
                    error: new AwaitingInteractionError(),
                })
            ).toEqual({ status: 'idle' });
        });

        it('오류 뒤 생성 요청이 도는 동안은 submitting이다', () => {
            expect(
                deriveOverallState({
                    ...IDLE_INPUT,
                    isGenerationAuthorized: true,
                    isFetching: true,
                    error: new AwaitingInteractionError(),
                })
            ).toEqual({ status: 'submitting' });
        });

        it('분류된 오류는 메시지·axis와 failed 종류를 담은 error다', () => {
            expect(
                deriveOverallState({
                    ...IDLE_INPUT,
                    isGenerationAuthorized: true,
                    error: new OverallAnalysisError('실패', 'news'),
                })
            ).toEqual({
                status: 'error',
                error: '실패',
                axis: 'news',
                reason: { kind: 'failed' },
            });
        });

        it('Error가 아닌 값은 폴백 문구를 쓴다', () => {
            expect(
                deriveOverallState({
                    ...IDLE_INPUT,
                    isGenerationAuthorized: true,
                    error: 'boom',
                })
            ).toEqual({
                status: 'error',
                error: FALLBACK,
                axis: undefined,
                reason: { kind: 'failed' },
            });
        });

        it('비회원이 하루 몫을 쓴 한도 거절은 가입을 권하는 rateLimited다', () => {
            expect(
                deriveOverallState({
                    ...IDLE_INPUT,
                    isGenerationAuthorized: true,
                    error: new AnalysisRateLimitedError(
                        '한도',
                        RATE_LIMIT_PAYLOAD
                    ),
                })
            ).toMatchObject({
                status: 'error',
                error: '한도',
                reason: { kind: 'rateLimited', offerSignup: true },
            });
        });

        it('일일 사용량 초과(limit_error)는 다시 시도 없는 rateLimited다', () => {
            expect(
                deriveOverallState({
                    ...IDLE_INPUT,
                    isGenerationAuthorized: true,
                    error: new OverallLimitError('오늘 한도'),
                })
            ).toMatchObject({
                status: 'error',
                error: '오늘 한도',
                reason: { kind: 'rateLimited', offerSignup: false },
            });
        });

        it.each([
            ['회원 한도', { ...RATE_LIMIT_PAYLOAD, audience: 'member' }],
            [
                '한도 저장소 장애',
                { ...RATE_LIMIT_PAYLOAD, reason: 'unavailable' },
            ],
        ] as const)('%s는 가입을 권하지 않는다', (_label, payload) => {
            expect(
                deriveOverallState({
                    ...IDLE_INPUT,
                    isGenerationAuthorized: true,
                    error: new AnalysisRateLimitedError('한도', payload),
                })
            ).toMatchObject({
                reason: { kind: 'rateLimited', offerSignup: false },
            });
        });

        it('오류 뒤 재시도가 도는 동안은 error 카드 대신 submitting이다', () => {
            expect(
                deriveOverallState({
                    ...IDLE_INPUT,
                    isGenerationAuthorized: true,
                    isFetching: true,
                    error: new OverallAnalysisError('실패'),
                })
            ).toEqual({ status: 'submitting' });
        });
    });

    describe('결과가 있을 때', () => {
        const DONE_INPUT = {
            ...IDLE_INPUT,
            data: DATA,
            isGenerationAuthorized: true,
        };

        it('안내 없이 done이다', () => {
            expect(deriveOverallState(DONE_INPUT)).toEqual({
                status: 'done',
                result: RESULT,
                plain: '쉬운 설명',
                reanalyzing: false,
                notice: null,
            });
        });

        it('재요청이 도는 동안 reanalyzing=true다', () => {
            expect(
                deriveOverallState({ ...DONE_INPUT, isFetching: true })
            ).toMatchObject({ status: 'done', reanalyzing: true });
        });

        it('쿨다운 거절은 결과를 지키고 cooldown 안내를 단다', () => {
            expect(
                deriveOverallState({
                    ...DONE_INPUT,
                    error: new OverallCooldownError('120초 뒤'),
                })
            ).toEqual({
                status: 'done',
                result: RESULT,
                plain: '쉬운 설명',
                reanalyzing: false,
                notice: { kind: 'cooldown', message: '120초 뒤' },
            });
        });

        it('일반 실패는 결과를 지키고 failed 안내를 단다', () => {
            expect(
                deriveOverallState({
                    ...DONE_INPUT,
                    error: new OverallAnalysisError('실패'),
                })
            ).toMatchObject({
                status: 'done',
                notice: { kind: 'failed', message: '실패' },
            });
        });

        it('Error가 아닌 실패는 폴백 문구를 안내로 쓴다', () => {
            expect(
                deriveOverallState({ ...DONE_INPUT, error: 'boom' })
            ).toMatchObject({
                notice: { kind: 'failed', message: FALLBACK },
            });
        });

        it('캐시 미스 대기 오류는 안내로 쓰지 않는다', () => {
            expect(
                deriveOverallState({
                    ...DONE_INPUT,
                    error: new AwaitingInteractionError(),
                })
            ).toMatchObject({ notice: null });
        });

        it('새 요청이 도는 동안에는 직전 실패 안내를 거둔다', () => {
            expect(
                deriveOverallState({
                    ...DONE_INPUT,
                    isFetching: true,
                    error: new OverallCooldownError('120초 뒤'),
                })
            ).toMatchObject({ reanalyzing: true, notice: null });
        });
    });
});
