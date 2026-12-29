// `sleep` is the only side-effect inside `withRetry`. Stubbing it prevents
// real wall-clock delays and keeps tests synchronous.
vi.mock('@/shared/lib/sleep', () => ({
    sleep: vi.fn().mockResolvedValue(undefined),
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
    readFmpConfig: vi.fn(() => ({ apiKey: 'test-fmp-key' })),
}));

import { readFmpConfig } from '@y0ngha/siglens-core';
import type { MockedFunction } from 'vitest';
import { FmpHttpError } from '@/shared/api/fmp/FmpHttpError';
import * as fmpRateLimiter from '@/shared/api/fmp/fmpRateLimiter';
import { FMP_RENDER_FETCH_TIMEOUT_MS } from '@/shared/api/fmp/fmpRetry';
import { FMP_STABLE_BASE, fmpGet } from '@/shared/api/fmp/httpClient';
import {
    __resetFmpBuildBreakerForTests,
    __resetOfflineBuildWarningsForTests,
    isFmpUnavailableAtBuild,
} from '@/shared/api/offlineBuild';
import { runWithRenderBudget } from '@/shared/lib/renderBudget';
import { sleep } from '@/shared/lib/sleep';

const mockFetch = vi.fn();
const sleepMock = sleep as MockedFunction<typeof sleep>;

describe('fmpGet 함수는', () => {
    beforeEach(() => {
        fmpRateLimiter.__resetFmpRateLimiterForTests();
        vi.stubGlobal('fetch', mockFetch);
        mockFetch.mockReset();
        sleepMock.mockClear();
        vi.mocked(readFmpConfig).mockReturnValue({ apiKey: 'test-fmp-key' });
        // Deterministic jitter so delay assertions can be exact.
        vi.spyOn(Math, 'random').mockReturnValue(0);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    function mockOk(body: unknown): void {
        mockFetch.mockResolvedValueOnce({
            ok: true,
            status: 200,
            headers: new Headers(),
            json: async () => body,
        });
    }

    function mockError(status: number, headers?: Record<string, string>): void {
        mockFetch.mockResolvedValueOnce({
            ok: false,
            status,
            headers: new Headers(headers),
        });
    }

    describe('정상 응답에서는', () => {
        it('올바른 URL과 쿼리 파라미터로 fetch를 호출한다', async () => {
            mockOk({ data: 'test' });
            await fmpGet('profile', { symbol: 'AAPL' });

            const calledUrl = mockFetch.mock.calls[0]![0] as string;
            expect(calledUrl).toContain(FMP_STABLE_BASE + '/profile');
            expect(calledUrl).toContain('apikey=test-fmp-key');
            expect(calledUrl).toContain('symbol=AAPL');
        });

        it('symbol 파라미터를 FMP 표기로 정규화한다 (BRK.B → BRK-B)', async () => {
            mockOk({ data: 'test' });
            await fmpGet('historical-price-eod/full', { symbol: 'BRK.B' });

            const calledUrl = mockFetch.mock.calls[0]![0] as string;
            // URLSearchParams percent-encodes the hyphen-bearing value's `-`? No —
            // `-` is unreserved, so it stays literal; the dot would also be literal.
            expect(calledUrl).toContain('symbol=BRK-B');
            expect(calledUrl).not.toContain('symbol=BRK.B');
        });

        it('alias가 없는 symbol은 그대로 전달한다', async () => {
            mockOk({ data: 'test' });
            await fmpGet('profile', { symbol: 'AAPL' });

            const calledUrl = mockFetch.mock.calls[0]![0] as string;
            expect(calledUrl).toContain('symbol=AAPL');
        });

        it('쿼리 파라미터 없이도 동작한다', async () => {
            mockOk([]);
            await fmpGet('stock-list');

            const calledUrl = mockFetch.mock.calls[0]![0] as string;
            expect(calledUrl).toContain(FMP_STABLE_BASE + '/stock-list');
            expect(calledUrl).toContain('apikey=test-fmp-key');
        });

        it('응답 JSON을 파싱해서 반환한다', async () => {
            const body = { symbol: 'AAPL', price: 150 };
            mockOk(body);

            const result = await fmpGet<typeof body>('profile');
            expect(result).toEqual(body);
        });

        it('no-store 캐시 옵션을 사용한다', async () => {
            mockOk({});
            await fmpGet('profile');

            const options = mockFetch.mock.calls[0]![1] as RequestInit;
            expect(options.cache).toBe('no-store');
            // Next 데이터 캐시를 켜는 옵션이 없어야 한다 — Redis 아래에서 만료된 응답을
            // 다시 저장하게 만든다(`fmpGet` JSDoc).
            expect(options).not.toHaveProperty('next');
        });

        it('AbortSignal 타임아웃을 설정한다', async () => {
            mockOk({});
            await fmpGet('profile');

            const options = mockFetch.mock.calls[0]![1] as RequestInit;
            expect(options.signal).toBeInstanceOf(AbortSignal);
        });
    });

    describe('재시도 동작에서는', () => {
        it('429 응답은 최대 재시도 횟수만큼 재시도 후 FmpHttpError를 던진다', async () => {
            // maxRetries=3 → 총 4번 호출
            mockError(429);
            mockError(429);
            mockError(429);
            mockError(429);

            await expect(fmpGet('profile')).rejects.toThrow(FmpHttpError);
            expect(mockFetch).toHaveBeenCalledTimes(4);
            expect(sleepMock).toHaveBeenNthCalledWith(1, 10_000);
            expect(sleepMock).toHaveBeenNthCalledWith(2, 15_000);
            expect(sleepMock).toHaveBeenNthCalledWith(3, 20_000);
        });

        it('500 응답 후 재시도에서 성공하면 결과를 반환한다', async () => {
            mockError(500);
            mockOk({ symbol: 'AAPL' });

            const result = await fmpGet('profile');
            expect(result).toEqual({ symbol: 'AAPL' });
            expect(mockFetch).toHaveBeenCalledTimes(2);
        });

        it('retryTransient: false면 5xx·429·네트워크 오류도 한 번만 보내고 바로 던진다', async () => {
            mockError(503);
            await expect(
                fmpGet('profile', {}, { retryTransient: false })
            ).rejects.toThrow(FmpHttpError);
            mockError(429);
            await expect(
                fmpGet('profile', {}, { retryTransient: false })
            ).rejects.toThrow(FmpHttpError);
            mockFetch.mockRejectedValueOnce(new TypeError('fetch failed'));
            await expect(
                fmpGet('profile', {}, { retryTransient: false })
            ).rejects.toThrow(TypeError);
            expect(mockFetch).toHaveBeenCalledTimes(3);
            expect(sleepMock).not.toHaveBeenCalled();
        });

        it('Retry-After 헤더가 있는 429 응답은 FmpHttpError.retryAfterSeconds를 설정한다', async () => {
            // Only 1 mock needed since we check the error shape; but withRetry
            // will throw after all retries exhaust — mock all 4 calls.
            mockError(429, { 'Retry-After': '120' });
            mockError(429, { 'Retry-After': '120' });
            mockError(429, { 'Retry-After': '120' });
            mockError(429, { 'Retry-After': '120' });

            const error = await fmpGet('profile').catch((e: unknown) => e);
            expect(error).toBeInstanceOf(FmpHttpError);
            expect((error as FmpHttpError).retryAfterSeconds).toBe(120);
        });

        it('Retry-After 헤더가 없는 429 응답은 FmpHttpError.retryAfterSeconds를 null로 둔다', async () => {
            mockError(429);
            mockError(429);
            mockError(429);
            mockError(429);

            const error = await fmpGet('profile').catch((e: unknown) => e);
            expect(error).toBeInstanceOf(FmpHttpError);
            expect((error as FmpHttpError).retryAfterSeconds).toBeNull();
        });
    });

    describe('분당 호출 제한에서는', () => {
        it('재시도마다 자리를 새로 받고, 자리를 받은 뒤에 요청을 보낸다', async () => {
            const order: string[] = [];
            vi.spyOn(fmpRateLimiter, 'waitForFmpSlot').mockImplementation(
                async () => {
                    order.push('slot');
                }
            );
            mockFetch
                .mockImplementationOnce(async () => {
                    order.push('fetch');
                    return {
                        ok: false,
                        status: 500,
                        headers: new Headers(),
                    };
                })
                .mockImplementationOnce(async () => {
                    order.push('fetch');
                    return {
                        ok: true,
                        status: 200,
                        headers: new Headers(),
                        json: async () => [],
                    };
                });

            await fmpGet('profile');

            expect(order).toEqual(['slot', 'fetch', 'slot', 'fetch']);
        });

        it('retryTransient: false면 자리도 하나만 받는다', async () => {
            const wait = vi
                .spyOn(fmpRateLimiter, 'waitForFmpSlot')
                .mockResolvedValue(undefined);
            mockOk([]);

            await fmpGet('profile', {}, { retryTransient: false });

            expect(wait).toHaveBeenCalledTimes(1);
        });

        it('자리를 기다린 시간은 렌더 재시도 예산에 들어가지 않는다', async () => {
            const now = { value: 1_000_000 };
            vi.spyOn(Date, 'now').mockImplementation(() => now.value);
            vi.spyOn(fmpRateLimiter, 'waitForFmpSlot').mockImplementation(
                async () => {
                    now.value += fmpRateLimiter.FMP_FOREGROUND_MAX_WAIT_MS;
                }
            );
            mockError(500);
            mockOk({ ok: true });

            await expect(
                runWithRenderBudget(() => fmpGet('profile'))
            ).resolves.toEqual({ ok: true });
            expect(mockFetch).toHaveBeenCalledTimes(2);
        });
    });

    describe('렌더 예산(runWithRenderBudget) 안에서는', () => {
        it('재시도를 1회로 줄인다 — 5xx 두 번이면 총 2회 시도 후 던진다', async () => {
            mockError(500);
            mockError(500);
            mockError(500);

            await expect(
                runWithRenderBudget(() => fmpGet('profile'))
            ).rejects.toThrow(FmpHttpError);
            expect(mockFetch).toHaveBeenCalledTimes(2);
        });

        it('429의 10초 대기는 예산을 넘으므로 기다리지 않고 즉시 던진다', async () => {
            mockError(429);
            mockError(429);

            await expect(
                runWithRenderBudget(() => fmpGet('profile'))
            ).rejects.toThrow(FmpHttpError);
            expect(mockFetch).toHaveBeenCalledTimes(1);
            expect(sleepMock).not.toHaveBeenCalled();
        });

        it('시도당 timeout을 렌더 예산 값으로 건다', async () => {
            const timeoutSpy = vi.spyOn(AbortSignal, 'timeout');
            mockOk({});

            await runWithRenderBudget(() => fmpGet('profile'));
            expect(timeoutSpy).toHaveBeenCalledWith(
                FMP_RENDER_FETCH_TIMEOUT_MS
            );
        });

        it('예산 밖 호출은 기존 10초 timeout을 유지한다', async () => {
            const timeoutSpy = vi.spyOn(AbortSignal, 'timeout');
            mockOk({});

            await fmpGet('profile');
            expect(timeoutSpy).toHaveBeenCalledWith(10_000);
        });
    });

    describe('재시도하지 않는 오류에서는', () => {
        it('404 응답은 즉시 FmpHttpError를 던진다 (재시도 없음)', async () => {
            mockError(404);

            await expect(fmpGet('profile')).rejects.toThrow(FmpHttpError);
            expect(mockFetch).toHaveBeenCalledTimes(1);
        });

        it('400 응답은 즉시 FmpHttpError를 던진다 (재시도 없음)', async () => {
            mockError(400);

            await expect(fmpGet('profile')).rejects.toThrow(FmpHttpError);
            expect(mockFetch).toHaveBeenCalledTimes(1);
        });

        it('401 응답은 즉시 FmpHttpError를 던진다 (재시도 없음)', async () => {
            mockError(401);

            await expect(fmpGet('profile')).rejects.toThrow(FmpHttpError);
            expect(mockFetch).toHaveBeenCalledTimes(1);
        });

        it('402 응답은 비용 예외 서버 로그를 남기고 재시도하지 않는다', async () => {
            const errorSpy = vi
                .spyOn(console, 'error')
                .mockImplementation(() => undefined);
            mockError(402);

            await expect(fmpGet('profile')).rejects.toThrow(FmpHttpError);
            expect(mockFetch).toHaveBeenCalledTimes(1);
            expect(errorSpy).toHaveBeenCalledOnce();
            expect(errorSpy.mock.calls[0]?.[0]).toContain(
                'An API requiring a cost exception was called.'
            );
        });
    });

    describe('네트워크 오류에서는', () => {
        it('TypeError fetch 실패는 재시도된다', async () => {
            mockFetch.mockRejectedValueOnce(new TypeError('fetch failed'));
            mockOk({ ok: true });

            const result = await fmpGet('profile');
            expect(result).toEqual({ ok: true });
            expect(mockFetch).toHaveBeenCalledTimes(2);
        });

        it('DOMException 타임아웃은 재시도된다', async () => {
            mockFetch.mockRejectedValueOnce(
                new DOMException('The operation was aborted', 'AbortError')
            );
            mockOk({ ok: true });

            const result = await fmpGet('profile');
            expect(result).toEqual({ ok: true });
            expect(mockFetch).toHaveBeenCalledTimes(2);
        });
    });

    describe('FmpHttpError 형태는', () => {
        it('던져진 에러가 FmpHttpError의 인스턴스다', async () => {
            mockError(404);
            await expect(fmpGet('profile')).rejects.toBeInstanceOf(
                FmpHttpError
            );
        });

        it('에러 메시지가 "FMP {path} {status}" 형식이다', async () => {
            mockError(404);
            await expect(fmpGet('profile')).rejects.toThrow('FMP profile 404');
        });

        it('에러가 올바른 상태 코드를 가진다', async () => {
            mockError(403);
            const error = await fmpGet('profile').catch((e: unknown) => e);
            expect((error as FmpHttpError).status).toBe(403);
        });

        it('FMP_API_KEY가 없으면 readFmpConfig에서 에러를 던진다 (재시도 안 함)', async () => {
            vi.mocked(readFmpConfig).mockImplementation(() => {
                throw new Error('FMP_API_KEY is required');
            });
            await expect(fmpGet('profile')).rejects.toThrow('FMP_API_KEY');
            // readFmpConfig throws before fetch is called
            expect(mockFetch).not.toHaveBeenCalled();
        });
    });

    describe('parseRetryAfterSeconds 함수는', () => {
        it('"120" → 120으로 파싱한다', async () => {
            mockError(429, { 'Retry-After': '120' });
            mockError(429);
            mockError(429);
            mockError(429);

            const error = await fmpGet('profile').catch((e: unknown) => e);
            expect((error as FmpHttpError).retryAfterSeconds).toBe(120);
        });

        it('숫자가 아닌 문자열은 null을 반환한다', async () => {
            mockError(429, { 'Retry-After': 'tomorrow' });
            mockError(429);
            mockError(429);
            mockError(429);

            const error = await fmpGet('profile').catch((e: unknown) => e);
            expect((error as FmpHttpError).retryAfterSeconds).toBeNull();
        });

        it('"0" → null 반환 (0은 유효하지 않은 delay)', async () => {
            mockError(429, { 'Retry-After': '0' });
            mockError(429);
            mockError(429);
            mockError(429);

            const error = await fmpGet('profile').catch((e: unknown) => e);
            expect((error as FmpHttpError).retryAfterSeconds).toBeNull();
        });

        it('음수 → null 반환', async () => {
            mockError(429, { 'Retry-After': '-5' });
            mockError(429);
            mockError(429);
            mockError(429);

            const error = await fmpGet('profile').catch((e: unknown) => e);
            expect((error as FmpHttpError).retryAfterSeconds).toBeNull();
        });

        it('Retry-After 헤더 없음 → null 반환', async () => {
            mockError(429);
            mockError(429);
            mockError(429);
            mockError(429);

            const error = await fmpGet('profile').catch((e: unknown) => e);
            expect((error as FmpHttpError).retryAfterSeconds).toBeNull();
        });

        it.each(['', 'Infinity', 'NaN', 'tomorrow'])(
            '유효하지 않은 Retry-After "%s" → null 반환',
            async value => {
                mockError(429, { 'Retry-After': value });
                mockError(429);
                mockError(429);
                mockError(429);

                const error = await fmpGet('profile').catch((e: unknown) => e);
                expect((error as FmpHttpError).retryAfterSeconds).toBeNull();
            }
        );
    });

    describe('잘못된 JSON 본문에서는', () => {
        it('SyntaxError는 재시도 대상이 아니므로 즉시 던진다', async () => {
            mockFetch.mockResolvedValueOnce({
                ok: true,
                json: async () => {
                    throw new SyntaxError('Unexpected token');
                },
            });

            await expect(fmpGet('profile')).rejects.toThrow(SyntaxError);
            expect(mockFetch).toHaveBeenCalledTimes(1);
        });
    });
});

describe('fmpGet의 offline build 가드는', () => {
    beforeEach(() => {
        vi.stubGlobal('fetch', mockFetch);
        mockFetch.mockReset();
        __resetOfflineBuildWarningsForTests();
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.unstubAllEnvs();
    });

    it('SIGLENS_OFFLINE_BUILD=1이면 fetch를 호출하지 않고 [offline-build] 에러를 던진다', async () => {
        vi.stubEnv('SIGLENS_OFFLINE_BUILD', '1');

        await expect(fmpGet('profile')).rejects.toThrow('[offline-build]');
        expect(mockFetch).not.toHaveBeenCalled();
    });

    it('SIGLENS_OFFLINE_BUILD가 미설정이면 평소대로 fetch를 호출한다', async () => {
        vi.stubEnv('SIGLENS_OFFLINE_BUILD', '');
        mockFetch.mockResolvedValueOnce({
            ok: true,
            status: 200,
            headers: new Headers(),
            json: async () => ({}),
        });

        await fmpGet('profile');
        expect(mockFetch).toHaveBeenCalledOnce();
    });
});

// v0.94.0 배포가 빌드 중 FMP 429 재시도(10s→15s→20s)로 prerender 60s 타임아웃을
// 넘겨 두 번 실패했다. 빌드 단계에서는 재시도 없이 실패하고 첫 transient 실패에서
// 회로를 열어야 한다 — 런타임 재시도 정책은 그대로여야 한다.
describe('fmpGet의 빌드 단계 정책은', () => {
    beforeEach(() => {
        vi.stubGlobal('fetch', mockFetch);
        mockFetch.mockReset();
        sleepMock.mockClear();
        __resetFmpBuildBreakerForTests();
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        vi.spyOn(Math, 'random').mockReturnValue(0);
    });

    afterEach(() => {
        __resetFmpBuildBreakerForTests();
        vi.unstubAllGlobals();
        vi.unstubAllEnvs();
        vi.restoreAllMocks();
    });

    function mockStatus(status: number): void {
        mockFetch.mockResolvedValueOnce({
            ok: status < 400,
            status,
            headers: new Headers(),
            json: async () => ({ ok: true }),
        });
    }

    it('빌드 중 429는 재시도 없이 즉시 던지고 회로를 연다', async () => {
        vi.stubEnv('NEXT_PHASE', 'phase-production-build');
        mockStatus(429);

        await expect(fmpGet('quote')).rejects.toThrow(FmpHttpError);
        expect(mockFetch).toHaveBeenCalledOnce();
        expect(sleepMock).not.toHaveBeenCalled();
        expect(isFmpUnavailableAtBuild()).toBe(true);
    });

    it('회로가 열린 뒤의 호출은 요청 없이 실패하고, 트립 로그는 한 번만 남긴다', async () => {
        vi.stubEnv('NEXT_PHASE', 'phase-production-build');
        mockStatus(429);
        await expect(fmpGet('quote')).rejects.toThrow(FmpHttpError);

        await expect(fmpGet('quote')).rejects.toThrow('breaker open');
        await expect(fmpGet('profile')).rejects.toThrow('breaker open');

        expect(mockFetch).toHaveBeenCalledOnce();
        expect(console.warn).toHaveBeenCalledOnce();
    });

    it('빌드 중 타임아웃(DOMException)도 회로를 연다', async () => {
        vi.stubEnv('NEXT_PHASE', 'phase-production-build');
        mockFetch.mockRejectedValueOnce(
            new DOMException('timed out', 'TimeoutError')
        );

        await expect(fmpGet('quote')).rejects.toThrow(DOMException);
        expect(mockFetch).toHaveBeenCalledOnce();
        expect(isFmpUnavailableAtBuild()).toBe(true);
    });

    it('빌드 중 404 같은 비-transient 오류는 회로를 열지 않는다', async () => {
        vi.stubEnv('NEXT_PHASE', 'phase-production-build');
        mockStatus(404);
        await expect(fmpGet('quote')).rejects.toThrow(FmpHttpError);

        mockStatus(200);
        await expect(fmpGet('quote')).resolves.toEqual({ ok: true });
        expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it('FMP_AT_BUILD=off면 빌드 중 첫 호출부터 요청 없이 실패한다', async () => {
        vi.stubEnv('NEXT_PHASE', 'phase-production-build');
        vi.stubEnv('FMP_AT_BUILD', 'off');

        await expect(fmpGet('quote')).rejects.toThrow('FMP_AT_BUILD=off');
        expect(mockFetch).not.toHaveBeenCalled();
    });

    it('런타임(빌드 단계 아님)에서는 FMP_AT_BUILD=off여도 평소처럼 429를 재시도한다', async () => {
        vi.stubEnv('NEXT_PHASE', '');
        vi.stubEnv('FMP_AT_BUILD', 'off');
        mockStatus(429);
        mockStatus(200);

        await expect(fmpGet('quote')).resolves.toEqual({ ok: true });
        expect(mockFetch).toHaveBeenCalledTimes(2);
        expect(sleepMock).toHaveBeenCalledWith(10_000);
        expect(isFmpUnavailableAtBuild()).toBe(false);
    });
});

// 2026-07-26 관측성 개선 회귀 가드.
// 402가 3,014건 찍혔는데 심볼 귀속이 없어 조치 자체가 불가능했다. 이 스레딩이
// 조용히 사라지면(예: 4번째 인자 누락, `?? query.symbols` 제거) 전체 스위트는
// 그대로 통과하면서 다음 402 폭주가 다시 추적 불가능해진다.
describe('fmpGet 오류의 심볼 귀속은', () => {
    beforeEach(() => {
        vi.stubGlobal('fetch', mockFetch);
        mockFetch.mockReset();
        vi.mocked(readFmpConfig).mockReturnValue({ apiKey: 'test-fmp-key' });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('query.symbol을 오류에 실어 메시지와 필드로 노출한다', async () => {
        mockFetch.mockResolvedValue({
            ok: false,
            status: 402,
            headers: { get: () => null },
        });

        await expect(
            fmpGet('historical-price-eod/full', { symbol: 'AAPL' })
        ).rejects.toMatchObject({ symbol: 'AAPL', status: 402 });
    });

    it('뉴스 엔드포인트의 symbols(복수) 파라미터도 귀속한다', async () => {
        mockFetch.mockResolvedValue({
            ok: false,
            status: 402,
            headers: { get: () => null },
        });

        // pre-warm이 뉴스를 적재하면서 밤마다 불리는 경로 — 폴백이 없으면
        // 하필 이 호출만 `FMP news/crypto 402`로 남아 조치가 불가능해진다.
        const err = await fmpGet('news/crypto', {
            symbols: 'BTCUSD',
        }).catch((e: unknown) => e);

        expect(err).toBeInstanceOf(FmpHttpError);
        expect((err as FmpHttpError).symbol).toBe('BTCUSD');
        expect((err as Error).message).toBe('FMP news/crypto 402 (BTCUSD)');
    });

    it('심볼이 없는 엔드포인트는 기존 메시지 형식을 유지한다', async () => {
        mockFetch.mockResolvedValue({
            ok: false,
            status: 402,
            headers: { get: () => null },
        });

        const err = await fmpGet('economic-indicators', {}).catch(
            (e: unknown) => e
        );

        expect((err as FmpHttpError).symbol).toBeNull();
        expect((err as Error).message).toBe('FMP economic-indicators 402');
    });
});
