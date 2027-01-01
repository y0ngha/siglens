import { createHash } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProviderCallTimeoutError } from '@/entities/llm-provider/api/callDeadline';

const callAiProviderRouter = vi.fn();
const repoFind = vi.fn();
const repoInsert = vi.fn();
const tryGetDatabaseClient = vi.fn();
const tryReadPlainModelConfig = vi.fn();
const isE2E = vi.fn();
const isOfflineBuild = vi.fn();
const hasFailedRecently = vi.fn();
const markFailed = vi.fn();
const tryAcquireLock = vi.fn();
const releaseLock = vi.fn();
/** 실제로 잡은 락 — `release`는 소유자만 부른다(`releasePlainGenerationLock`에 그대로 넘어간다). */
const ACQUIRED = { status: 'acquired', release: () => Promise.resolve() };
const HELD = { status: 'held' };

vi.mock('server-only', () => ({}));
vi.mock('@/entities/llm-provider/api/router', () => ({
    callAiProviderRouter: (...args: unknown[]) => callAiProviderRouter(...args),
}));
vi.mock('@/entities/llm-provider/lib/parseJsonResponse', () => ({
    stripMarkdownCodeBlock: (raw: string) =>
        raw.replace(/^```[a-z]*\s*|```\s*$/g, ''),
}));
vi.mock('@y0ngha/siglens-core', () => ({
    isClaudeAdaptiveModelSpec: (s: { thinkingApi?: string }) =>
        s.thinkingApi === 'adaptive',
    isClaudeBudgetModelSpec: (s: { thinkingApi?: string }) =>
        s.thinkingApi === 'budget',
    isReasoningToggleable: () => true,
    getModelAccess: (m: string) =>
        m === 'claude-opus-5-5' || m === 'gpt-6.2-astra' ? 'byok' : 'free',
    supportsHardOff: () => true,
    resolveReasoningConfig: (
        modes: { off: unknown; on: unknown; default: string },
        r?: boolean
    ) => ((r ?? modes.default === 'on') ? modes.on : modes.off),
}));
vi.mock('@/shared/api/e2eEnv', () => ({ isE2E: () => isE2E() }));
vi.mock('@/shared/api/offlineBuild', () => ({
    isOfflineBuild: () => isOfflineBuild(),
}));
vi.mock('@/shared/db/client', () => ({
    tryGetDatabaseClient: () => tryGetDatabaseClient(),
}));
vi.mock('../plainTextRepository', () => ({
    DrizzlePlainTextRepository: class {
        find = (...args: unknown[]) => repoFind(...args);
        insert = (...args: unknown[]) => repoInsert(...args);
    },
}));
vi.mock('../plainGenerationCoordination', () => ({
    PLAIN_CALL_TIMEOUT_MS: 90_000,
    PLAIN_MAX_OUTPUT_TOKENS: 4_000,
    hasPlainGenerationFailedRecently: (...args: unknown[]) =>
        hasFailedRecently(...args),
    markPlainGenerationFailed: (...args: unknown[]) => markFailed(...args),
    tryAcquirePlainGenerationLock: (...args: unknown[]) =>
        tryAcquireLock(...args),
    releasePlainGenerationLock: (...args: unknown[]) => releaseLock(...args),
}));
vi.mock('../server/plainModel', () => ({
    tryReadPlainModelConfig: () => tryReadPlainModelConfig(),
}));

const { rewriteToPlainLanguage } = await import('../api');
const { PLAIN_STORE_READ_TIMEOUT_MS } = await import('../server/plainStore');
const { __resetPlainFlightsForTests } = await import('../server/plainFlights');
const { PLAIN_PROMPT_VERSION } = await import('../lib/buildPlainPrompt');
const {
    __pendingBackgroundTaskCount,
    __resetBackgroundTasksForTests,
    drainBackgroundTasks,
} = await import('@/shared/lib/backgroundTask');

/**
 * 산문 두 조각. 재작성에 길이 하한은 없다 — 쉽게보기는 항상 원본보기 토글과
 * 함께 노출되므로, 짧아도 숫자·문자 가드만 통과하면 그대로 쓴다.
 */
const ANALYSIS = {
    summary: '요약'.repeat(60),
    keyLevels: { support: [{ price: 183.6, reason: '지지 근거'.repeat(20) }] },
};
const GOOD = `${'좋은 문장입니다. '.repeat(30)}\n\n지지선은 183.60달러입니다.`;
/**
 * 근거 없는 숫자 문장이 원문의 25%를 넘게 차지하는 꼬리 — 재시도 전 도려내기
 * (`SALVAGE_BEFORE_RETRY_MAX_LOSS`)로는 너무 많이 잃어 재생성 경로를 타게 한다.
 */
const LARGE_BAD_TAIL = `\n\n${'목표가는 999.99달러입니다. '.repeat(8)}`;

/**
 * 호출 기록은 인덱스가 아니라 판별 인자로 찾는다 — 앞선 비동기 호출이 먼저
 * 도착해 `calls[0]`을 차지해도 단언이 흔들리지 않게.
 */
const findCallFor = (locale: string) =>
    repoFind.mock.calls.find(call => call[1] === locale);
const insertCallFor = (text: string) =>
    repoInsert.mock.calls.find(call => call[3] === text);

/**
 * `vi.spyOn(console, ...)`는 테스트 본문 끝에서 `mockRestore()`하면 앞선 `expect`가 실패했을 때
 * 복원되지 않고 다음 테스트로 새어 나간다. 여기서 한 번에 복원한다(`vi.fn()` 목은 건드리지 않는다).
 */
afterEach(() => {
    vi.restoreAllMocks();
});

beforeEach(() => {
    vi.clearAllMocks();
    // 마감 테스트는 끝나지 않은 생성을 남긴다 — 다음 테스트가 같은 키로 그 생성에 붙지 않게 비운다.
    __resetPlainFlightsForTests();
    __resetBackgroundTasksForTests();
    hasFailedRecently.mockResolvedValue(false);
    markFailed.mockResolvedValue(undefined);
    tryAcquireLock.mockResolvedValue(ACQUIRED);
    releaseLock.mockResolvedValue(undefined);
    isE2E.mockReturnValue(false);
    isOfflineBuild.mockReturnValue(false);
    tryReadPlainModelConfig.mockReturnValue({
        serverApiKey: 'k',
        model: 'deepseek-v4.1-flash',
    });
    repoFind.mockResolvedValue(null);
    repoInsert.mockResolvedValue(undefined);
    tryGetDatabaseClient.mockReturnValue({ db: {} });
    callAiProviderRouter.mockResolvedValue(GOOD);
});

describe('rewriteToPlainLanguage', () => {
    /**
     * 회귀(감사 M5): `try`가 준비 문장 뒤에서 시작하던 시절, 여기서 던지면 거절이
     * 호출자의 `Promise.all`로 전파돼 **성공한 분석이 통째로 실패**했다.
     * `tryReadPlainModelConfig`는 미처리 provider에 대해 의도적으로 throw한다.
     */
    it('준비 단계에서 던져도 reject하지 않고 null로 떨어진다', async () => {
        tryReadPlainModelConfig.mockImplementation(() => {
            throw new Error('unhandled provider');
        });
        await expect(
            rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko')
        ).resolves.toBeNull();
    });

    /**
     * 회귀(감사 M2): `dropSupersededPaths` 호출부가 테스트로 고정돼 있지 않았다.
     * 이 경로가 빠지면 보정 전/후 매매 가격 두 벌이 함께 프롬프트에 실려,
     * "다른 분석에서는 목표가를…" 같은 모순 출력이 돌아온다.
     */
    it('대체된 경로를 프롬프트에서 실제로 뺀다', async () => {
        const withReconciled = {
            summary: '요약'.repeat(60),
            actionRecommendation: {
                entry: '진입 문구'.repeat(10),
                exit: '원본 청산 196.53달러',
                riskReward: '원본 손익비 3.2',
                reconciledLevels: {
                    exit: '보정 청산 190달러',
                    riskReward: '보정 손익비 2.1',
                    reason: '보정 사유 문구',
                },
            },
        };
        await rewriteToPlainLanguage(withReconciled, 'AAPL', 'ko');

        const prompt = callAiProviderRouter.mock.calls[0][0].contents;
        expect(prompt).toContain('보정 청산 190달러');
        expect(prompt).not.toContain('원본 청산 196.53달러');
        expect(prompt).not.toContain('원본 손익비 3.2');
        expect(prompt).not.toContain('보정 사유 문구');
    });

    /** 회귀(감사): ja 로케일에서 `319.70달러` 같은 혼합 표기가 나가던 자리. */
    it('통화 표기가 출력 언어를 따른다', async () => {
        await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ja', 'USD');
        expect(callAiProviderRouter.mock.calls[0][0].contents).toContain(
            'ドル'
        );

        vi.clearAllMocks();
        isE2E.mockReturnValue(false);
        repoFind.mockResolvedValue(null);
        repoInsert.mockResolvedValue(undefined);
        tryGetDatabaseClient.mockReturnValue({ db: {} });
        tryReadPlainModelConfig.mockReturnValue({
            serverApiKey: 'k',
            model: 'deepseek-v4.1-flash',
        });
        callAiProviderRouter.mockResolvedValue(GOOD);

        await rewriteToPlainLanguage(ANALYSIS, '005930.KS', 'ko', 'KRW');
        expect(callAiProviderRouter.mock.calls[0][0].contents).toContain('원');
    });

    it('E2E에서는 LLM을 태우지 않는다', async () => {
        isE2E.mockReturnValue(true);
        expect(await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko')).toBeNull();
        expect(callAiProviderRouter).not.toHaveBeenCalled();
    });

    it('산문이 없으면 호출하지 않고 null', async () => {
        expect(await rewriteToPlainLanguage({}, 'AAPL', 'ko')).toBeNull();
        expect(callAiProviderRouter).not.toHaveBeenCalled();
    });

    it('모델 설정이 없으면 호출하지 않고 null', async () => {
        tryReadPlainModelConfig.mockReturnValue(null);
        expect(await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko')).toBeNull();
        expect(callAiProviderRouter).not.toHaveBeenCalled();
    });

    it('저장된 행이 있으면 LLM을 부르지 않고 그 텍스트를 돌려준다', async () => {
        repoFind.mockResolvedValue(GOOD);
        expect(await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko')).toBe(GOOD);
        expect(callAiProviderRouter).not.toHaveBeenCalled();
        expect(repoInsert).not.toHaveBeenCalled();
    });

    it('조회 키는 (버전, 로케일, 프롬프트 sha256)이다', async () => {
        await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko');

        const prompt = callAiProviderRouter.mock.calls.find(
            ([arg]) => arg.jobId === 'analysis-plain'
        )?.[0].contents as string;
        const [version, locale, digest] = findCallFor('ko') ?? [];
        expect(version).toBe(PLAIN_PROMPT_VERSION);
        expect(locale).toBe('ko');
        expect(digest).toBe(createHash('sha256').update(prompt).digest('hex'));
    });

    it('미스면 LLM을 한 번 부르고 같은 키로 한 번 저장한다', async () => {
        expect(await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko')).toBe(
            GOOD.trim()
        );
        expect(callAiProviderRouter).toHaveBeenCalledOnce();
        expect(repoInsert).toHaveBeenCalledOnce();
        // 조회 키와 저장 키가 어긋나면 영영 히트하지 않는다.
        expect(insertCallFor(GOOD.trim())).toEqual([
            ...(findCallFor('ko') ?? []),
            GOOD.trim(),
        ]);
    });

    it('저장이 거절돼도 평이화 결과는 그대로 돌려준다', async () => {
        repoInsert.mockRejectedValue(new Error('db down'));
        expect(await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko')).toBe(
            GOOD.trim()
        );
        expect(repoInsert).toHaveBeenCalledOnce();
    });

    it('조회가 거절되면 미스로 취급해 생성한다', async () => {
        repoFind.mockRejectedValue(new Error('db down'));
        expect(await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko')).toBe(
            GOOD.trim()
        );
        expect(callAiProviderRouter).toHaveBeenCalledOnce();
    });

    it('빈 문자열 행은 히트로 치지 않는다', async () => {
        repoFind.mockResolvedValue('');
        expect(await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko')).toBe(
            GOOD.trim()
        );
        expect(callAiProviderRouter).toHaveBeenCalledOnce();
    });

    it('근거 없는 숫자를 도려내면 25%를 넘게 잃을 때는 지적을 덧붙여 한 번만 재시도한다', async () => {
        callAiProviderRouter
            .mockResolvedValueOnce(`${GOOD}${LARGE_BAD_TAIL}`)
            .mockResolvedValueOnce(GOOD);

        expect(await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko')).toBe(
            GOOD.trim()
        );
        expect(callAiProviderRouter).toHaveBeenCalledTimes(2);
        const retryPrompt = callAiProviderRouter.mock.calls[1][0].contents;
        expect(retryPrompt).toContain('999.99');
    });

    /**
     * 재시도까지 실패해도 어긋난 **문장만** 도려내 살린다. 전체 폐기는 최후 수단이다 —
     * 위반은 대개 문장 한두 개에 몰려 있고, 문단 일부를 잃는 것이 쉽게보기가 통째로
     * 사라지는 것보다 낫다.
     */
    it('재시도도 실패하면 어긋난 문장을 도려내고 살린다', async () => {
        callAiProviderRouter.mockResolvedValue(`${GOOD}${LARGE_BAD_TAIL}`);

        const result = await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko');

        expect(result).not.toBeNull();
        expect(result).not.toContain('999.99');
        expect(result).toContain('좋은 문장입니다');
        expect(callAiProviderRouter).toHaveBeenCalledTimes(2);
        // 살려낸 결과도 저장한다 — 다음 조회가 같은 왕복을 반복하지 않는다.
        expect(repoInsert).toHaveBeenCalledOnce();
        expect(insertCallFor(result as string)).toBeDefined();
    });

    /**
     * 위반이 짧으면(원문의 25% 이하) 재생성하지 않고 그 문장만 도려낸다 — 첫 시도 거부의
     * 73%가 근거 없는 숫자였고 대개 문장 한두 개라, LLM을 한 번 더 부를 이유가 없다.
     */
    it('근거 없는 숫자가 짧게 끼면 재시도 없이 도려내 저장한다', async () => {
        const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
        callAiProviderRouter.mockResolvedValueOnce(
            `${GOOD}\n\n목표가 999.99달러입니다.`
        );

        const result = await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko');

        expect(result).not.toBeNull();
        expect(result).not.toContain('999.99');
        expect(result).toContain('지지선은 183.60달러입니다');
        expect(callAiProviderRouter).toHaveBeenCalledOnce();
        expect(insertCallFor(result as string)).toBeDefined();
        expect(infoSpy).toHaveBeenCalledWith(
            '[analysisPlain] salvaged without retry',
            expect.objectContaining({
                symbol: 'AAPL',
                kind: 'unsupported_numbers',
            })
        );
        // 상한 판정에 쓴 값과 같은 비율이 로그에 남는다 — 0 초과, 상한 이하.
        const logged = infoSpy.mock.calls.find(
            call => call[0] === '[analysisPlain] salvaged without retry'
        )?.[1] as {
            lossRatio: number;
            originalChars: number;
            removedChars: number;
        };
        expect(logged.lossRatio).toBeGreaterThan(0);
        expect(logged.lossRatio).toBeLessThanOrEqual(0.25);
        expect(logged.lossRatio).toBeCloseTo(
            logged.removedChars / logged.originalChars,
            3
        );
    });

    /** 숫자는 같고 단위만 바뀐 금액. 숫자 검사만으로는 통과하므로 단위 검사의 배선이 빠지면 여기서 걸린다. */
    describe('단위만 바뀐 금액(2,855억을 2,855조로)', () => {
        const SOURCE = {
            summary: `${'요약'.repeat(60)} 총부채는 2,855억 달러`,
        };
        const RIGHT = `${'좋은 문장입니다. '.repeat(30)}갚을 돈은 2,855억 달러입니다.`;
        const WRONG = '갚을 돈은 2,855조 달러입니다.';
        const rewrite = () => rewriteToPlainLanguage(SOURCE, 'AAPL', 'ko');
        const storedTexts = () => repoInsert.mock.calls.map(call => call[3]);

        beforeEach(() => {
            vi.spyOn(console, 'info').mockImplementation(() => {});
            vi.spyOn(console, 'warn').mockImplementation(() => {});
        });

        it('맞는 금액은 한 번에 통과한다', async () => {
            callAiProviderRouter.mockResolvedValue(RIGHT);
            expect(await rewrite()).toBe(RIGHT);
            expect(callAiProviderRouter).toHaveBeenCalledOnce();
        });

        it('짧게 끼면 재시도 없이 그 문장만 도려내 저장한다', async () => {
            callAiProviderRouter.mockResolvedValue(`${RIGHT} ${WRONG}`);
            expect(await rewrite()).toBe(RIGHT);
            expect(callAiProviderRouter).toHaveBeenCalledOnce();
            expect(storedTexts()).toEqual([RIGHT]);
        });

        it('많이 끼면 지적하고 다시 쓰게 하며, 재시도에도 남으면 도려낸다', async () => {
            callAiProviderRouter.mockResolvedValue(
                `${RIGHT} ${`${WRONG} `.repeat(20)}`
            );
            expect(await rewrite()).toBe(RIGHT);
            expect(callAiProviderRouter).toHaveBeenCalledTimes(2);
            expect(callAiProviderRouter).toHaveBeenCalledWith(
                expect.objectContaining({
                    contents: expect.stringContaining('2,855조'),
                })
            );
            expect(storedTexts()).toEqual([RIGHT]);
        });

        it('모든 문장이 틀리면 저장하지도 돌려주지도 않는다', async () => {
            callAiProviderRouter.mockResolvedValue(WRONG);
            expect(await rewrite()).toBeNull();
            expect(storedTexts()).toEqual([]);
        });
    });

    /**
     * 조언 문구도 짧으면 재시도 없이 그 문장만 뺀다 — 숫자 위반과 같이 문장 한두 개라
     * 도려내면 끝난다(2026-10-04: 조언 가드 도입).
     */
    it('조언 문구가 짧게 끼면 재시도 없이 도려내 저장한다', async () => {
        callAiProviderRouter.mockResolvedValueOnce(
            `${GOOD}\n\n그래서 지금 새로 사기에는 불리한 위치입니다.`
        );

        const result = await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko');

        expect(result).not.toBeNull();
        expect(result).not.toContain('사기에는');
        expect(result).toContain('좋은 문장입니다');
        expect(callAiProviderRouter).toHaveBeenCalledOnce();
        expect(insertCallFor(result as string)).toBeDefined();
    });

    /**
     * 조언 문구가 길게 섞여 재시도까지 실패해도 그 문장만 빼고 살린다. 버리면 그 종목의
     * 쉽게보기가 통째로 사라진다.
     */
    it('재시도도 조언 문구로 실패하면 그 문장만 도려내고 살린다', async () => {
        // 원문의 25%를 넘게 차지하게 반복한다 — 그래야 재시도 전 도려내기를 건너뛰고
        // 재생성 경로를 탄다(`SALVAGE_BEFORE_RETRY_MAX_LOSS`).
        const ADVICE =
            '그래서 지금 새로 사기에는 불리한 위치입니다. 나눠서 사는 편이 낫습니다. 확인한 뒤에 움직이는 것이 합리적입니다. '.repeat(
                4
            );
        callAiProviderRouter.mockResolvedValue(`${GOOD}\n\n${ADVICE}`);

        const result = await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko');

        expect(result).not.toBeNull();
        expect(result).not.toContain('사기에는');
        expect(result).toContain('좋은 문장입니다');
        expect(callAiProviderRouter).toHaveBeenCalledTimes(2);
        expect(insertCallFor(result as string)).toBeDefined();
    });

    /** 크기 접미사는 도려내서 고쳐지지 않으므로(10배 금액 오류) 짧아도 재시도한다. */
    it('가린 가격 표시를 옮긴 문장은 되묻지 않고 빼서 저장한다', async () => {
        callAiProviderRouter.mockResolvedValue(
            '흐름은 약합니다. 지지선은 •••달러입니다.\n\n거래량은 적습니다.'
        );

        const text = await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko');

        const expected = '흐름은 약합니다.\n\n거래량은 적습니다.';
        expect(text).toBe(expected);
        expect(callAiProviderRouter).toHaveBeenCalledTimes(1);
        expect(insertCallFor(expected)).toBeDefined();
    });

    it('크기 접미사 위반은 짧아도 재시도한다', async () => {
        callAiProviderRouter
            .mockResolvedValueOnce(`${GOOD}\n\n시가총액은 1,573.1B달러입니다.`)
            .mockResolvedValueOnce(GOOD);

        expect(await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko')).toBe(
            GOOD.trim()
        );
        expect(callAiProviderRouter).toHaveBeenCalledTimes(2);
    });

    /** 모든 문장이 어긋난 숫자를 품고 있으면 도려낸 뒤 남는 것이 없어 버린다. */
    it('도려낸 결과가 비면 null', async () => {
        callAiProviderRouter.mockResolvedValue('목표가 999.99달러입니다.');
        expect(await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko')).toBeNull();
        expect(repoInsert).not.toHaveBeenCalled();
    });

    /**
     * 길이 하한이 없다 — 입력 산문보다 훨씬 짧아도 가드를 통과하면 쓴다.
     * 예전에는 200자·입력 20% 미만을 `too_short`로 거부해, 긴 멤버·추론 분석의
     * 쉽게보기 토글이 통째로 사라졌다.
     */
    it('짧은 재작성도 가드를 통과하면 한 번에 쓴다', async () => {
        const SHORT = '지지선은 183.60달러입니다.';
        callAiProviderRouter.mockResolvedValue(SHORT);

        expect(await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko')).toBe(
            SHORT
        );
        expect(callAiProviderRouter).toHaveBeenCalledTimes(1);
        expect(repoInsert).toHaveBeenCalledOnce();
    });

    /** 크기 접미사는 자릿수가 틀린 금액이라 문장 제거로 고쳐지지 않는다. */
    it('크기 접미사 실패는 살리지 않는다', async () => {
        callAiProviderRouter.mockResolvedValue(
            `${GOOD}\n\n총부채는 3,475.2B 원입니다.`
        );
        expect(await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko')).toBeNull();
        expect(repoInsert).not.toHaveBeenCalled();
    });

    it('LLM이 던져도 예외를 전파하지 않는다 — 분석 전체가 실패하면 안 된다', async () => {
        callAiProviderRouter.mockRejectedValue(new Error('provider down'));
        expect(await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko')).toBeNull();
    });

    it('첫 호출이 마감(timeout)으로 던지면 재시도하지 않고 null로 끝낸다', async () => {
        const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        callAiProviderRouter.mockRejectedValue(
            new ProviderCallTimeoutError(90_000)
        );

        expect(await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko')).toBeNull();

        expect(callAiProviderRouter).toHaveBeenCalledOnce();
        errSpy.mockRestore();
    });

    it('DB 클라이언트 생성이 던져도 저장소 없이 생성한다', async () => {
        const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        tryGetDatabaseClient.mockImplementation(() => {
            throw new Error('bad config');
        });
        try {
            expect(await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko')).toBe(
                GOOD.trim()
            );
            expect(repoFind).not.toHaveBeenCalled();
            expect(repoInsert).not.toHaveBeenCalled();
        } finally {
            errSpy.mockRestore();
        }
    });

    it('DB 클라이언트가 없어도(로컬·오프라인 빌드) 생성하고 저장은 건너뛴다', async () => {
        tryGetDatabaseClient.mockReturnValue(null);
        expect(await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko')).toBe(
            GOOD.trim()
        );
        expect(callAiProviderRouter).toHaveBeenCalledOnce();
        expect(repoFind).not.toHaveBeenCalled();
        expect(repoInsert).not.toHaveBeenCalled();
    });

    it('텔레메트리 분리를 위해 jobId를 지정한다', async () => {
        await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko');
        expect(callAiProviderRouter.mock.calls[0][0].jobId).toBe(
            'analysis-plain'
        );
    });

    /**
     * 회귀(감사, 7일 `deadline exceeded` 146건): 레이스에서 진 `attempt()`는
     * 저장(당시엔 Redis 캐시) 쓰기가 승자 경로에만 있던 시절 결과를 통째로 버렸다.
     * 지금은 `attempt()` 자신이 DB 행을 쓰므로, 레이스가 끝난 뒤 프로바이더가 늦게
     * settle해도 다음 요청은 그 결과를 저장소에서 맞는다.
     */
    it('마감을 넘겨도 프로바이더가 나중에 끝나면 행을 저장한다', async () => {
        vi.useFakeTimers();
        try {
            let resolveProvider: (v: string) => void = () => {};
            callAiProviderRouter.mockReturnValue(
                new Promise<string>(resolve => {
                    resolveProvider = resolve;
                })
            );

            const promise = rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko');
            await vi.advanceTimersByTimeAsync(15_000);
            expect(await promise).toBeNull();
            expect(repoInsert).not.toHaveBeenCalled();

            resolveProvider(GOOD);
            await vi.advanceTimersByTimeAsync(0);
            expect(repoInsert).toHaveBeenCalledOnce();
            expect(insertCallFor(GOOD.trim())).toBeDefined();
        } finally {
            vi.useRealTimers();
        }
    });

    /**
     * 마감을 넘긴 뒤 늦게 도착한 텍스트라도 가드를 통과하지 못하면 여전히
     * 저장소에 쓰지 않는다 — 이번 수정이 "가드를 우회하는 경로"가 되면 안 된다.
     */
    it('마감을 넘긴 뒤 가드가 거부하면 여전히 저장하지 않는다', async () => {
        vi.useFakeTimers();
        try {
            let resolveProvider: (v: string) => void = () => {};
            callAiProviderRouter.mockReturnValue(
                new Promise<string>(resolve => {
                    resolveProvider = resolve;
                })
            );

            const promise = rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko');
            await vi.advanceTimersByTimeAsync(15_000);
            expect(await promise).toBeNull();

            // 허용 집합에 없는 숫자뿐인 문장 하나 — 도려내면 남는 것이 없어
            // salvage도 실패한다.
            resolveProvider('목표가 999.99달러입니다.');
            await vi.advanceTimersByTimeAsync(0);
            expect(repoInsert).not.toHaveBeenCalled();
        } finally {
            vi.useRealTimers();
        }
    });

    /** 프리웜처럼 기다리는 사람이 없는 호출자는 더 긴 마감을 넘길 수 있다. */
    it('호출자가 넘긴 마감을 그대로 쓴다', async () => {
        const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        vi.useFakeTimers();
        try {
            callAiProviderRouter.mockReturnValue(new Promise<string>(() => {}));

            const promise = rewriteToPlainLanguage(
                ANALYSIS,
                'AAPL',
                'ko',
                undefined,
                undefined,
                undefined,
                30_000
            );
            await vi.advanceTimersByTimeAsync(30_000);
            expect(await promise).toBeNull();
            expect(errSpy).toHaveBeenCalledWith(
                '[analysisPlain] deadline exceeded',
                { ms: 30_000 }
            );
        } finally {
            vi.useRealTimers();
            errSpy.mockRestore();
        }
    });

    /** 마감을 생략하면 사용자 경로 기본값인 15초를 그대로 쓴다. */
    it('마감을 생략하면 15초를 쓴다', async () => {
        const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
        vi.useFakeTimers();
        try {
            callAiProviderRouter.mockReturnValue(new Promise<string>(() => {}));

            const promise = rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko');
            await vi.advanceTimersByTimeAsync(15_000);
            expect(await promise).toBeNull();
            expect(errSpy).toHaveBeenCalledWith(
                '[analysisPlain] deadline exceeded',
                { ms: 15_000 }
            );
        } finally {
            vi.useRealTimers();
            errSpy.mockRestore();
        }
    });

    it('로케일이 저장 키를 가른다', async () => {
        await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko');
        const koKey = findCallFor('ko')?.slice(0, 3).join('|');
        vi.clearAllMocks();
        isE2E.mockReturnValue(false);
        repoFind.mockResolvedValue(null);
        repoInsert.mockResolvedValue(undefined);
        tryGetDatabaseClient.mockReturnValue({ db: {} });
        tryReadPlainModelConfig.mockReturnValue({
            serverApiKey: 'k',
            model: 'deepseek-v4.1-flash',
        });
        callAiProviderRouter.mockResolvedValue(GOOD);
        await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ja');
        const jaKey = findCallFor('ja')?.slice(0, 3).join('|');
        expect(koKey).toBeDefined();
        expect(jaKey).toBeDefined();
        expect(jaKey).not.toBe(koKey);
    });

    /**
     * DB 클라이언트에는 쿼리 단위 타임아웃이 없다. 조회가 매달리면 `withDeadline` 바깥의
     * 이 await가 그대로 사용자 대기가 되므로, 상한을 넘기면 미스로 보고 생성한다.
     */
    describe('저장소 조회 상한', () => {
        it('끝나지 않는 조회는 상한 뒤 미스로 취급해 생성으로 넘어간다', async () => {
            const warnSpy = vi
                .spyOn(console, 'warn')
                .mockImplementation(() => {});
            vi.useFakeTimers();
            try {
                repoFind.mockReturnValue(new Promise<string | null>(() => {}));

                const promise = rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko');
                await vi.advanceTimersByTimeAsync(
                    PLAIN_STORE_READ_TIMEOUT_MS - 1
                );
                expect(callAiProviderRouter).not.toHaveBeenCalled();

                await vi.advanceTimersByTimeAsync(1);
                expect(await promise).toBe(GOOD.trim());
                expect(callAiProviderRouter).toHaveBeenCalledOnce();
                expect(insertCallFor(GOOD.trim())).toBeDefined();
                expect(warnSpy).toHaveBeenCalledWith(
                    '[analysisPlain] store read timed out',
                    { ms: PLAIN_STORE_READ_TIMEOUT_MS }
                );
            } finally {
                vi.useRealTimers();
                warnSpy.mockRestore();
            }
        });

        it('상한 안에 끝난 조회는 타이머를 남기지 않고 히트로 쓴다', async () => {
            vi.useFakeTimers();
            try {
                repoFind.mockResolvedValue(GOOD);
                expect(
                    await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko')
                ).toBe(GOOD);
                expect(vi.getTimerCount()).toBe(0);
                expect(callAiProviderRouter).not.toHaveBeenCalled();
            } finally {
                vi.useRealTimers();
            }
        });

        it('상한 뒤에 늦게 끝난 조회는 결과를 바꾸지 못한다', async () => {
            const warnSpy = vi
                .spyOn(console, 'warn')
                .mockImplementation(() => {});
            vi.useFakeTimers();
            try {
                let resolveFind: (v: string) => void = () => {};
                repoFind.mockReturnValue(
                    new Promise<string>(resolve => {
                        resolveFind = resolve;
                    })
                );

                const promise = rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko');
                await vi.advanceTimersByTimeAsync(PLAIN_STORE_READ_TIMEOUT_MS);
                expect(await promise).toBe(GOOD.trim());

                resolveFind('늦게 온 다른 텍스트');
                await vi.advanceTimersByTimeAsync(0);
                expect(callAiProviderRouter).toHaveBeenCalledOnce();
            } finally {
                vi.useRealTimers();
                warnSpy.mockRestore();
            }
        });
    });

    /**
     * 저장소가 없으면 모든 요청이 LLM을 다시 부른다(비용). 막지는 않되 조용히
     * 넘어가지 않는다 — 프로세스당 한 번만 크게 남긴다. 모듈 수준 플래그라 테스트마다
     * 모듈을 새로 불러온다.
     */
    describe('DB 부재 경보', () => {
        const MESSAGE =
            '[analysis-plain] DB unavailable — plain texts will be regenerated on every request (LLM cost)';

        async function freshRewrite() {
            vi.resetModules();
            return (await import('../api')).rewriteToPlainLanguage;
        }

        const unavailableCalls = (spy: { mock: { calls: unknown[][] } }) =>
            spy.mock.calls.filter(call => call[0] === MESSAGE);

        it('DB가 없으면 프로세스당 한 번만 console.error를 남긴다', async () => {
            const errSpy = vi
                .spyOn(console, 'error')
                .mockImplementation(() => {});
            try {
                tryGetDatabaseClient.mockReturnValue(null);
                const rewrite = await freshRewrite();

                await rewrite(ANALYSIS, 'AAPL', 'ko');
                await rewrite(ANALYSIS, 'MSFT', 'ko');

                expect(unavailableCalls(errSpy)).toHaveLength(1);
                expect(callAiProviderRouter).toHaveBeenCalledTimes(2);
            } finally {
                errSpy.mockRestore();
            }
        });

        it('DB가 있으면 남기지 않는다', async () => {
            const errSpy = vi
                .spyOn(console, 'error')
                .mockImplementation(() => {});
            try {
                const rewrite = await freshRewrite();
                await rewrite(ANALYSIS, 'AAPL', 'ko');
                expect(unavailableCalls(errSpy)).toHaveLength(0);
            } finally {
                errSpy.mockRestore();
            }
        });

        it('오프라인 빌드에서는 남기지 않는다', async () => {
            const errSpy = vi
                .spyOn(console, 'error')
                .mockImplementation(() => {});
            try {
                tryGetDatabaseClient.mockReturnValue(null);
                isOfflineBuild.mockReturnValue(true);
                const rewrite = await freshRewrite();
                await rewrite(ANALYSIS, 'AAPL', 'ko');
                expect(unavailableCalls(errSpy)).toHaveLength(0);
            } finally {
                errSpy.mockRestore();
            }
        });

        it('E2E에서는 남기지 않는다', async () => {
            const errSpy = vi
                .spyOn(console, 'error')
                .mockImplementation(() => {});
            try {
                tryGetDatabaseClient.mockReturnValue(null);
                // 진입부의 E2E 단락을 지난 뒤에 E2E로 보이는 경우까지 가드가 막는지 본다.
                isE2E.mockReturnValueOnce(false).mockReturnValue(true);
                const rewrite = await freshRewrite();
                await rewrite(ANALYSIS, 'AAPL', 'ko');
                expect(unavailableCalls(errSpy)).toHaveLength(0);
            } finally {
                errSpy.mockRestore();
            }
        });
    });
});

describe('가격 기준 시점(asOf)과 stale_deixis 연성 가드', () => {
    const AS_OF = '9월 29일 종가';
    /** 숫자·조언·문자 가드는 통과하고 시점 표현만 거친 글. */
    const STALE = `${'좋은 문장입니다. '.repeat(30)}\n\n지금 주가는 183.60달러입니다.`;
    const clean = (): string =>
        `${'좋은 문장입니다. '.repeat(30)}\n\n9월 29일 종가 기준 주가는 183.60달러입니다.`;

    const promptOf = (callIndex: number): string =>
        callAiProviderRouter.mock.calls[callIndex][0].contents as string;

    it('asOf를 사실 블록에 실어 프롬프트에 넣는다', async () => {
        await rewriteToPlainLanguage(
            ANALYSIS,
            'AAPL',
            'ko',
            'USD',
            undefined,
            AS_OF
        );

        const facts = promptOf(0).split('facts:\n')[1];
        expect(JSON.parse(facts.split('\n')[0])).toMatchObject({
            asOf: AS_OF,
        });
    });

    /** 분석을 두 기준 시점으로 차례로 옮기고 각각의 저장 키(입력 다이제스트)를 돌려준다. */
    const digestsFor = async (
        analysis: unknown,
        labels: readonly [string, string]
    ): Promise<unknown[]> => {
        for (const label of labels) {
            await rewriteToPlainLanguage(
                analysis,
                'AAPL',
                'ko',
                'USD',
                undefined,
                label
            );
        }
        return repoFind.mock.calls.map(call => call[2]);
    };

    it('봉 시각이 없는 분석은 날짜가 바뀌어도 같은 키이고, 프롬프트에는 새 날짜가 실린다', async () => {
        const [first, second] = await digestsFor(ANALYSIS, [
            '9월 29일 종가',
            '9월 30일 장중',
        ]);

        expect(second).toBe(first);
        expect(promptOf(1)).toContain('9월 30일 장중');
    });

    it('봉 시각과 분석 시각을 스스로 밝힌 분석은 기준 시점이 다르면 키도 다르다', async () => {
        const [first, second] = await digestsFor(
            {
                ...ANALYSIS,
                dataAsOf: { barTime: 1_790_640_000 },
                analyzedAt: '2026-09-29T21:00:00.000Z',
            },
            ['9월 29일 장중', '9월 29일 종가']
        );

        expect(second).not.toBe(first);
    });

    it('날짜가 바뀐 뒤 다시 요청해도 저장된 글을 쓰고 모델을 다시 부르지 않는다', async () => {
        const rows = new Map<unknown, string>();
        repoFind.mockImplementation(
            async (_version, _locale, digest) => rows.get(digest) ?? null
        );
        repoInsert.mockImplementation(
            async (_version, _locale, digest, text) => {
                rows.set(digest, text);
            }
        );

        const rewriteOn = (label: string) =>
            rewriteToPlainLanguage(
                ANALYSIS,
                'AAPL',
                'ko',
                'USD',
                undefined,
                label
            );

        await expect(rewriteOn('9월 29일 종가')).resolves.toBe(GOOD);
        await expect(rewriteOn('9월 30일 장중')).resolves.toBe(GOOD);
        expect(callAiProviderRouter).toHaveBeenCalledTimes(1);
    });

    /**
     * 회귀(2026-10 비용 감사): 현재가는 숫자 없는 분석에만 붙는 실시간 시세다. 프롬프트째
     * 해시하던 때는 장중 시세가 움직일 때마다 같은 분석문이 새 키를 얻어 평이화를 다시 돌렸다.
     */
    it('현재가만 다르면 저장 키가 같고, 프롬프트에는 현재가가 그대로 실린다', async () => {
        await rewriteToPlainLanguage(
            ANALYSIS,
            'AAPL',
            'ko',
            'USD',
            101.5,
            AS_OF
        );
        const first = findCallFor('ko')?.[2];
        expect(promptOf(0)).toContain('101.5');
        vi.clearAllMocks();
        repoFind.mockResolvedValue(null);
        repoInsert.mockResolvedValue(undefined);
        tryReadPlainModelConfig.mockReturnValue({
            serverApiKey: 'k',
            model: 'deepseek-v4.1-flash',
        });
        tryGetDatabaseClient.mockReturnValue({ db: {} });
        callAiProviderRouter.mockResolvedValue(GOOD);
        await rewriteToPlainLanguage(
            ANALYSIS,
            'AAPL',
            'ko',
            'USD',
            102.25,
            AS_OF
        );
        expect(findCallFor('ko')?.[2]).toBe(first);
        expect(promptOf(0)).toContain('102.25');
    });

    it('현재가가 있어도 키는 현재가 없는 프롬프트의 해시와 같다(기존 행 키 보존)', async () => {
        await rewriteToPlainLanguage(
            ANALYSIS,
            'AAPL',
            'ko',
            'USD',
            undefined,
            AS_OF
        );
        const withoutPrice = findCallFor('ko')?.[2];
        vi.clearAllMocks();
        repoFind.mockResolvedValue(null);
        repoInsert.mockResolvedValue(undefined);
        tryReadPlainModelConfig.mockReturnValue({
            serverApiKey: 'k',
            model: 'deepseek-v4.1-flash',
        });
        tryGetDatabaseClient.mockReturnValue({ db: {} });
        callAiProviderRouter.mockResolvedValue(GOOD);
        await rewriteToPlainLanguage(
            ANALYSIS,
            'AAPL',
            'ko',
            'USD',
            101.5,
            AS_OF
        );
        expect(findCallFor('ko')?.[2]).toBe(withoutPrice);
    });

    /**
     * 실제 asOf 문구(`9월 29일`)의 숫자는 2자리라 가격형 토큰 검사에 걸리지 않는다. 그래서
     * 배선만 보려고 3자리 이상 숫자가 든 asOf를 일부러 쓴다 — `buildAllowedNumbers`에
     * `facts.asOf`를 넘기지 않으면 아래 글은 근거 없는 숫자로 재작성이 통째로 버려진다.
     */
    it('facts.asOf의 숫자도 허용 집합에 넣어 숫자 가드가 그 값을 환각으로 잡지 않는다', async () => {
        const dated = `${'좋은 문장입니다. '.repeat(30)}\n\n기준 777.70달러에서 지지선은 183.60달러입니다.`;
        callAiProviderRouter.mockResolvedValue(dated);

        expect(
            await rewriteToPlainLanguage(
                ANALYSIS,
                'AAPL',
                'ko',
                'USD',
                undefined,
                '기준 777.70 종가'
            )
        ).toBe(dated.trim());
        expect(callAiProviderRouter).toHaveBeenCalledOnce();
    });

    it('시점 표현이 걸리면 지적 문구와 함께 한 번 다시 쓰고, 고쳐지면 고친 글을 쓴다', async () => {
        callAiProviderRouter
            .mockResolvedValueOnce(STALE)
            .mockResolvedValueOnce(clean());
        const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

        const result = await rewriteToPlainLanguage(
            ANALYSIS,
            'AAPL',
            'ko',
            'USD',
            undefined,
            AS_OF
        );

        expect(result).toBe(clean().trim());
        expect(callAiProviderRouter).toHaveBeenCalledTimes(2);
        expect(promptOf(0)).not.toContain('이전 응답이 가격을 읽는 시점에');
        expect(promptOf(1)).toContain('이전 응답이 가격을 읽는 시점에');
        expect(promptOf(1)).toContain('지금 주가는');
        expect(warnSpy).toHaveBeenCalledWith(
            '[analysisPlain] guard rejected',
            expect.objectContaining({ kind: 'stale_deixis', retry: false })
        );
        expect(repoInsert).toHaveBeenCalledOnce();
        expect(insertCallFor(clean().trim())).toBeDefined();
    });

    it('다시 써도 시점 표현이 남으면 버리지 않고 그대로 받아들인다', async () => {
        callAiProviderRouter.mockResolvedValue(STALE);
        const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
        vi.spyOn(console, 'warn').mockImplementation(() => {});

        const result = await rewriteToPlainLanguage(
            ANALYSIS,
            'AAPL',
            'ko',
            'USD',
            undefined,
            AS_OF
        );

        expect(result).toBe(STALE.trim());
        // 한 번만 다시 쓴다 — 두 번째 시도에서 같은 위반이 나와도 더 부르지 않는다.
        expect(callAiProviderRouter).toHaveBeenCalledTimes(2);
        expect(insertCallFor(STALE.trim())).toBeDefined();
        expect(infoSpy).toHaveBeenCalledWith(
            '[analysisPlain] accepted with stale deixis',
            expect.objectContaining({ tokens: ['지금 주가는'] })
        );
    });

    /**
     * 첫 글은 숫자·조언·문자 가드를 모두 통과했고 시점 표현만 거칠다. 재시도가 그 글보다
     * 못한 결과(경성 위반, 오류, 마감 초과)로 끝나도 쉽게보기가 통째로 사라지면 안 된다.
     */
    describe('재시도가 실패해도 첫 글을 받아들인다', () => {
        it('재시도가 경성 위반이고 도려내기도 실패하면 첫 글을 쓰고 저장한다', async () => {
            const allBad = '목표가는 999.99달러입니다. '.repeat(8).trim();
            callAiProviderRouter
                .mockResolvedValueOnce(STALE)
                .mockResolvedValueOnce(allBad);
            vi.spyOn(console, 'warn').mockImplementation(() => {});
            const infoSpy = vi
                .spyOn(console, 'info')
                .mockImplementation(() => {});

            const result = await rewriteToPlainLanguage(
                ANALYSIS,
                'AAPL',
                'ko',
                'USD',
                undefined,
                AS_OF
            );

            expect(result).toBe(STALE.trim());
            expect(callAiProviderRouter).toHaveBeenCalledTimes(2);
            expect(repoInsert).toHaveBeenCalledOnce();
            expect(insertCallFor(STALE.trim())).toBeDefined();
            expect(infoSpy).toHaveBeenCalledWith(
                '[analysisPlain] accepted with stale deixis',
                expect.objectContaining({ tokens: ['지금 주가는'] })
            );
        });

        it('재시도가 던져도 첫 글을 쓴다', async () => {
            callAiProviderRouter
                .mockResolvedValueOnce(STALE)
                .mockRejectedValueOnce(new Error('provider down'));
            vi.spyOn(console, 'warn').mockImplementation(() => {});
            vi.spyOn(console, 'info').mockImplementation(() => {});

            const result = await rewriteToPlainLanguage(
                ANALYSIS,
                'AAPL',
                'ko',
                'USD',
                undefined,
                AS_OF
            );

            expect(result).toBe(STALE.trim());
            expect(insertCallFor(STALE.trim())).toBeDefined();
        });

        it('재시도가 마감을 넘기면 첫 글을 돌려주되 그 자리에서는 저장하지 않는다', async () => {
            vi.useFakeTimers();
            vi.spyOn(console, 'warn').mockImplementation(() => {});
            try {
                callAiProviderRouter
                    .mockResolvedValueOnce(STALE)
                    .mockReturnValueOnce(new Promise<string>(() => {}));

                const promise = rewriteToPlainLanguage(
                    ANALYSIS,
                    'AAPL',
                    'ko',
                    'USD',
                    undefined,
                    AS_OF
                );
                await vi.advanceTimersByTimeAsync(15_000);

                expect(await promise).toBe(STALE.trim());
                expect(callAiProviderRouter).toHaveBeenCalledTimes(2);
                // 늦게 끝나는 재시도가 더 나은 글을 저장할 수 있으므로 여기서 먼저 쓰지 않는다.
                expect(repoInsert).not.toHaveBeenCalled();
            } finally {
                vi.useRealTimers();
            }
        });

        it('마감을 넘긴 재시도가 늦게 경성 위반으로 끝나면 그제야 첫 글을 저장한다', async () => {
            vi.useFakeTimers();
            vi.spyOn(console, 'warn').mockImplementation(() => {});
            vi.spyOn(console, 'info').mockImplementation(() => {});
            try {
                let resolveRetry: (v: string) => void = () => {};
                callAiProviderRouter
                    .mockResolvedValueOnce(STALE)
                    .mockReturnValueOnce(
                        new Promise<string>(resolve => {
                            resolveRetry = resolve;
                        })
                    );

                const promise = rewriteToPlainLanguage(
                    ANALYSIS,
                    'AAPL',
                    'ko',
                    'USD',
                    undefined,
                    AS_OF
                );
                await vi.advanceTimersByTimeAsync(15_000);
                expect(await promise).toBe(STALE.trim());

                resolveRetry('목표가는 999.99달러입니다. '.repeat(8).trim());
                await vi.advanceTimersByTimeAsync(0);
                expect(insertCallFor(STALE.trim())).toBeDefined();
            } finally {
                vi.useRealTimers();
            }
        });

        it('첫 시도 자체가 마감을 넘기면 여전히 null이다 (붙들 첫 글이 없다)', async () => {
            vi.useFakeTimers();
            try {
                callAiProviderRouter.mockReturnValue(
                    new Promise<string>(() => {})
                );
                const promise = rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko');
                await vi.advanceTimersByTimeAsync(15_000);
                expect(await promise).toBeNull();
            } finally {
                vi.useRealTimers();
            }
        });
    });

    it('비-ko 출력에는 시점 검사를 걸지 않는다', async () => {
        const english = `${'A good sentence. '.repeat(30)}\n\nThe current price is 183.60 dollars.`;
        callAiProviderRouter.mockResolvedValue(english);

        expect(
            await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'en', 'USD')
        ).toBe(english.trim());
        expect(callAiProviderRouter).toHaveBeenCalledOnce();
    });
});

/**
 * 2026-10 비용 감사 M3: 저장소 미스 → 생성 사이에 프로세스 안·인스턴스 사이 조율이 없어
 * 같은 입력의 동시 요청이 각자 LLM을 불렀고, 실패한 입력은 조회마다 다시 과금됐다.
 */
describe('생성 조율 (single-flight · 락 · 음성 캐시 · 호출 상한)', () => {
    /** 프롬프트 버전 · 로케일 · digest 좌표. digest는 값이 아니라 형태만 본다. */
    const keyFor = (locale: string) =>
        expect.objectContaining({
            promptVersion: PLAIN_PROMPT_VERSION,
            locale,
            inputDigest: expect.stringMatching(/^[0-9a-f]{64}$/),
        });

    it('호출마다 출력 상한·timeout·재시도 0을 넘긴다', async () => {
        await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko');
        expect(callAiProviderRouter.mock.calls[0][0].limits).toEqual({
            maxOutputTokens: 4_000,
            timeoutMs: 90_000,
            maxRetries: 0,
        });
    });

    it('같은 입력의 동시 요청은 LLM을 한 번만 부르고 같은 글을 나눠 받는다', async () => {
        let release: (text: string) => void = () => {};
        callAiProviderRouter.mockReturnValue(
            new Promise<string>(resolve => {
                release = resolve;
            })
        );
        const a = rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko');
        const b = rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko');
        await vi.waitFor(() =>
            expect(callAiProviderRouter).toHaveBeenCalledOnce()
        );
        release(GOOD);
        expect(await a).toBe(GOOD.trim());
        expect(await b).toBe(GOOD.trim());
        expect(callAiProviderRouter).toHaveBeenCalledOnce();
        expect(tryAcquireLock).toHaveBeenCalledOnce();
    });

    it('생성이 끝나면 다음 요청은 새로 시작한다 (항목이 남지 않는다)', async () => {
        await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko');
        await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko');
        // 저장소 목이 계속 미스라 두 번째도 생성한다 — 끝난 생성에 붙어 옛 값을 받지 않는다.
        expect(callAiProviderRouter).toHaveBeenCalledTimes(2);
    });

    it('최근 실패 표시가 있으면 LLM을 부르지 않고 null이다', async () => {
        hasFailedRecently.mockResolvedValue(true);
        expect(await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko')).toBeNull();
        expect(callAiProviderRouter).not.toHaveBeenCalled();
        expect(tryAcquireLock).not.toHaveBeenCalled();
    });

    it('생성이 실패하면 실패를 표시하고 락을 푼다', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        callAiProviderRouter.mockRejectedValue(new Error('provider down'));
        expect(await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko')).toBeNull();
        await vi.waitFor(() => expect(releaseLock).toHaveBeenCalledOnce());
        expect(markFailed).toHaveBeenCalledWith(keyFor('ko'));
        expect(releaseLock).toHaveBeenCalledWith(ACQUIRED);
    });

    it('생성이 성공하면 실패 표시 없이 락만 푼다', async () => {
        await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko');
        await vi.waitFor(() => expect(releaseLock).toHaveBeenCalledOnce());
        expect(markFailed).not.toHaveBeenCalled();
    });

    it('소유한 생성은 SIGTERM 드레인에 등록되고, 드레인은 락이 풀릴 때까지 기다린다', async () => {
        let finish: (text: string) => void = () => {};
        callAiProviderRouter.mockReturnValue(
            new Promise<string>(resolve => {
                finish = resolve;
            })
        );
        const pending = rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko');
        await vi.waitFor(() => expect(__pendingBackgroundTaskCount()).toBe(1));
        expect(releaseLock).not.toHaveBeenCalled();

        const drained = drainBackgroundTasks(60_000);
        finish(GOOD);
        await drained;
        expect(releaseLock).toHaveBeenCalledWith(ACQUIRED);
        await pending;
        expect(__pendingBackgroundTaskCount()).toBe(0);
    });

    it('저장소가 없으면 락을 잡지 않고 바로 생성한다 (기다려도 읽을 곳이 없다)', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        tryGetDatabaseClient.mockReturnValue(null);
        expect(await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko')).toBe(
            GOOD.trim()
        );
        expect(tryAcquireLock).not.toHaveBeenCalled();
        expect(callAiProviderRouter).toHaveBeenCalledOnce();
        expect(releaseLock).not.toHaveBeenCalled();
    });

    it('Redis를 쓸 수 없으면(fail-open) 생성하되 잡은 것이 없으니 풀지 않는다', async () => {
        tryAcquireLock.mockResolvedValue({ status: 'unavailable' });
        expect(await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko')).toBe(
            GOOD.trim()
        );
        expect(callAiProviderRouter).toHaveBeenCalledOnce();
        // 정리 콜백이 돌 틈을 준 뒤에도 풀기는 없다(fake timer 진행이 매크로태스크를 한 번 넘겨 준다).
        vi.useFakeTimers();
        try {
            await vi.advanceTimersByTimeAsync(0);
        } finally {
            vi.useRealTimers();
        }
        expect(releaseLock).not.toHaveBeenCalled();
    });

    it('실패 표시가 던져도 락은 풀린다', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        callAiProviderRouter.mockRejectedValue(new Error('provider down'));
        markFailed.mockRejectedValue(new Error('redis down'));
        expect(await rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko')).toBeNull();
        await vi.waitFor(() =>
            expect(releaseLock).toHaveBeenCalledWith(ACQUIRED)
        );
    });

    describe('다른 인스턴스가 생성 중일 때 (락 획득 실패)', () => {
        beforeEach(() => {
            tryAcquireLock.mockResolvedValue(HELD);
        });

        it('LLM을 부르지 않고 저장소에 결과가 들어오기를 기다린다', async () => {
            vi.useFakeTimers();
            try {
                repoFind
                    .mockResolvedValueOnce(null) // 첫 조회(미스)
                    .mockResolvedValueOnce(null) // 대기 1회차
                    .mockResolvedValueOnce('다른 인스턴스가 쓴 글');
                const promise = rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko');
                await vi.advanceTimersByTimeAsync(2_000);
                expect(await promise).toBe('다른 인스턴스가 쓴 글');
                expect(callAiProviderRouter).not.toHaveBeenCalled();
                expect(releaseLock).not.toHaveBeenCalled();
            } finally {
                vi.useRealTimers();
            }
        });

        it('그쪽이 실패를 표시하면 곧바로 물러난다', async () => {
            vi.useFakeTimers();
            try {
                hasFailedRecently
                    .mockResolvedValueOnce(false) // 조율 진입 시
                    .mockResolvedValueOnce(true); // 대기 1회차
                const promise = rewriteToPlainLanguage(ANALYSIS, 'AAPL', 'ko');
                await vi.advanceTimersByTimeAsync(1_000);
                expect(await promise).toBeNull();
                expect(callAiProviderRouter).not.toHaveBeenCalled();
            } finally {
                vi.useRealTimers();
            }
        });

        it('끝내 들어오지 않고 락도 여전히 잡혀 있으면 직접 부르지 않고 null이다', async () => {
            vi.useFakeTimers();
            const warnSpy = vi
                .spyOn(console, 'warn')
                .mockImplementation(() => {});
            try {
                const promise = rewriteToPlainLanguage(
                    ANALYSIS,
                    'AAPL',
                    'ko',
                    undefined,
                    undefined,
                    undefined,
                    60_000
                );
                await vi.advanceTimersByTimeAsync(25_000);
                expect(await promise).toBeNull();
                expect(callAiProviderRouter).not.toHaveBeenCalled();
                expect(warnSpy).toHaveBeenCalledWith(
                    '[analysisPlain] gave up waiting for another instance',
                    expect.objectContaining({ locale: 'ko' })
                );
            } finally {
                vi.useRealTimers();
            }
        });

        it('기다림이 시간 초과로 끝난 뒤 락이 풀려 있으면 넘겨받아 직접 생성한다', async () => {
            vi.useFakeTimers();
            try {
                tryAcquireLock
                    .mockResolvedValueOnce(HELD) // 처음: 다른 인스턴스가 보유
                    .mockResolvedValueOnce(ACQUIRED); // 시간 초과 뒤 재시도
                const promise = rewriteToPlainLanguage(
                    ANALYSIS,
                    'AAPL',
                    'ko',
                    undefined,
                    undefined,
                    undefined,
                    60_000
                );
                await vi.advanceTimersByTimeAsync(25_000);
                expect(await promise).toBe(GOOD.trim());
                expect(tryAcquireLock).toHaveBeenCalledTimes(2);
                expect(callAiProviderRouter).toHaveBeenCalledOnce();
                await vi.waitFor(() =>
                    expect(releaseLock).toHaveBeenCalledWith(ACQUIRED)
                );
            } finally {
                vi.useRealTimers();
            }
        });

        it('기다리는 호출자의 마감이 지나면 폴링을 멈추고 넘겨받지도 않는다', async () => {
            vi.useFakeTimers();
            try {
                const promise = rewriteToPlainLanguage(
                    ANALYSIS,
                    'AAPL',
                    'ko',
                    undefined,
                    undefined,
                    undefined,
                    3_000
                );
                await vi.advanceTimersByTimeAsync(3_000);
                expect(await promise).toBeNull();
                const pollsAtDeadline = repoFind.mock.calls.length;
                await vi.advanceTimersByTimeAsync(30_000);
                // 첫 조회 + 마감 전 폴링 몇 번뿐 — 마감 뒤로는 더 읽지 않는다.
                expect(repoFind.mock.calls.length).toBe(pollsAtDeadline);
                expect(pollsAtDeadline).toBeLessThanOrEqual(4);
                expect(tryAcquireLock).toHaveBeenCalledOnce();
                expect(callAiProviderRouter).not.toHaveBeenCalled();
            } finally {
                vi.useRealTimers();
            }
        });
    });
});
