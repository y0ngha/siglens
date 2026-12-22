import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { subscribeAnalysisModelFallback } from '@/shared/lib/sse/analysisModelFallback';
import { AnalysisRateLimitedError } from '@/shared/lib/sse/analysisRateLimit';
import { subscribeAnalysisRateLimited } from '@/shared/lib/sse/analysisRateLimitSignal';
import { runAnalysisStream } from '@/shared/lib/sse/runAnalysisStream';
import { TEST_STREAM_MESSAGES } from '@/shared/test-utils/streamMessagesFixture';

/**
 * SSE 프레임을 임의의 청크 경계로 쪼개 흘려보내는 가짜 Response.
 *
 * 청크 분할이 이 테스트의 핵심이다 — 네트워크는 `\n\n` 경계를 존중하지 않으므로,
 * 프레임 중간에서 잘린 청크를 버퍼링하지 못하면 실전에서만 깨진다.
 */
function sseResponse(chunks: readonly string[], status = 200): Response {
    const body = new ReadableStream<Uint8Array>({
        start(controller) {
            const encoder = new TextEncoder();
            for (const chunk of chunks) {
                controller.enqueue(encoder.encode(chunk));
            }
            controller.close();
        },
    });
    return new Response(body, { status });
}

const fetchMock = vi.fn();

beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
});

describe('runAnalysisStream', () => {
    it('past 이벤트는 onPast로 넘기고 done까지 계속 기다린다', async () => {
        const onPast = vi.fn();
        fetchMock.mockResolvedValue(
            sseResponse([
                'event: past\ndata: {"result":{"summary":"지난"}}\n\n',
                'event: past\ndata: {broken\n\nevent: done\ndata: {"result":{"status":"done"}}\n\n',
            ])
        );
        const result = await runAnalysisStream({
            type: 'technical',
            params: { symbol: 'AAPL' },
            messages: TEST_STREAM_MESSAGES,
            onPast,
        });
        expect(onPast.mock.calls).toEqual([[{ summary: '지난' }]]);
        expect(result).toEqual({ status: 'done' });
    });

    it('done 결과에 modelFallback이 있으면 신호를 발행하고 결과는 그대로 돌려준다', async () => {
        const listener = vi.fn();
        const unsubscribe = subscribeAnalysisModelFallback(listener);
        fetchMock.mockResolvedValue(
            sseResponse([
                'event: done\ndata: {"result":{"status":"done","modelFallback":{"from":"claude-sonnet-5-5","to":"deepseek-v4.1-flash"}}}\n\n',
            ])
        );

        const result = await runAnalysisStream({
            type: 'technical',
            params: { symbol: 'AAPL' },
            messages: TEST_STREAM_MESSAGES,
        });
        unsubscribe();

        expect(listener).toHaveBeenCalledWith({
            from: 'claude-sonnet-5-5',
            to: 'deepseek-v4.1-flash',
        });
        // 표시는 안내용 신호라 결과(탭 캐시·공유 스냅샷)에는 남기지 않는다.
        expect(result).toEqual({ status: 'done' });
    });

    it('modelFallback이 없으면 신호를 발행하지 않는다', async () => {
        const listener = vi.fn();
        const unsubscribe = subscribeAnalysisModelFallback(listener);
        fetchMock.mockResolvedValue(
            sseResponse(['event: done\ndata: {"result":{"status":"done"}}\n\n'])
        );

        await runAnalysisStream({
            type: 'technical',
            params: { symbol: 'AAPL' },
            messages: TEST_STREAM_MESSAGES,
        });
        unsubscribe();

        expect(listener).not.toHaveBeenCalled();
    });

    it('done 이벤트의 result를 반환한다', async () => {
        fetchMock.mockResolvedValue(
            sseResponse([
                'event: open\ndata: {}\n\n',
                'event: done\ndata: {"result":{"status":"done","value":42}}\n\n',
            ])
        );

        await expect(
            runAnalysisStream({
                type: 'technical',
                params: { symbol: 'AAPL' },
                messages: TEST_STREAM_MESSAGES,
            })
        ).resolves.toEqual({ status: 'done', value: 42 });
    });

    it('프레임이 청크 중간에서 잘려도 재조립한다', async () => {
        // `event: done\ndata: {...}\n\n` 하나를 5조각으로 쪼갠다.
        fetchMock.mockResolvedValue(
            sseResponse([
                'event: op',
                'en\ndata: {}\n\nevent: do',
                'ne\ndata: {"resu',
                'lt":{"ok":true}}',
                '\n\n',
            ])
        );

        await expect(
            runAnalysisStream({
                type: 'technical',
                params: {},
                messages: TEST_STREAM_MESSAGES,
            })
        ).resolves.toEqual({ ok: true });
    });

    /*
     * 회귀: 프레임을 리터럴 `\n\n`으로만 잘라, 줄바꿈을 CRLF로 바꾸는 중간자
     * (일부 프록시) 뒤에서는 구분자를 영영 찾지 못했다 — 연결이 살아 있는 한
     * 화면은 멈춘 채 버퍼만 자란다. 구분자가 청크 경계에 걸려도 재조립해야 한다.
     */
    it('CRLF로 정규화된 프레임도 파싱한다 (구분자가 청크 경계에 걸려도)', async () => {
        fetchMock.mockResolvedValue(
            sseResponse([
                'event: open\r\ndata: {}\r\n\r\n',
                'event: heartbeat\r\ndata: {}\r\n\r',
                '\nevent: done\r\ndata: {"result":{"ok":true}}\r\n\r\n',
            ])
        );

        await expect(
            runAnalysisStream({
                type: 'technical',
                params: {},
                messages: TEST_STREAM_MESSAGES,
            })
        ).resolves.toEqual({ ok: true });
    });

    it('CRLF error 프레임은 서버 메시지로 throw한다', async () => {
        fetchMock.mockResolvedValue(
            sseResponse([
                'event: error\r\ndata: {"message":"서버 오류"}\r\n\r\n',
            ])
        );

        await expect(
            runAnalysisStream({
                type: 'technical',
                params: {},
                messages: TEST_STREAM_MESSAGES,
            })
        ).rejects.toThrow('서버 오류');
    });

    it('heartbeat는 조용히 버리고 계속 읽는다', async () => {
        fetchMock.mockResolvedValue(
            sseResponse([
                'event: open\ndata: {}\n\n',
                'event: heartbeat\ndata: {}\n\n',
                'event: heartbeat\ndata: {}\n\n',
                'event: done\ndata: {"result":"finished"}\n\n',
            ])
        );

        await expect(
            runAnalysisStream({
                type: 'technical',
                params: {},
                messages: TEST_STREAM_MESSAGES,
            })
        ).resolves.toBe('finished');
    });

    it('error 이벤트는 서버 메시지로 throw한다', async () => {
        fetchMock.mockResolvedValue(
            sseResponse([
                'event: open\ndata: {}\n\n',
                'event: error\ndata: {"message":"분석 시간이 초과되었습니다."}\n\n',
            ])
        );

        await expect(
            runAnalysisStream({
                type: 'technical',
                params: {},
                messages: TEST_STREAM_MESSAGES,
            })
        ).rejects.toThrow('분석 시간이 초과되었습니다.');
    });

    it('rate_limited 이벤트는 한도 문구로 throw하고 화면 전체에 발행한다', async () => {
        const payload = {
            audience: 'guest',
            reason: 'quota',
            retryAt: 1_790_000_000_000,
        };
        fetchMock.mockResolvedValue(
            sseResponse([
                'event: open\ndata: {}\n\n',
                `event: rate_limited\ndata: ${JSON.stringify(payload)}\n\n`,
            ])
        );
        const listener = vi.fn();
        const unsubscribe = subscribeAnalysisRateLimited(listener);

        const run = runAnalysisStream({
            type: 'technical',
            params: {},
            messages: TEST_STREAM_MESSAGES,
        });

        await expect(run).rejects.toBeInstanceOf(AnalysisRateLimitedError);
        await expect(run).rejects.toThrow(
            TEST_STREAM_MESSAGES.rateLimited(payload.retryAt)
        );
        expect(listener).toHaveBeenCalledWith(payload);
        unsubscribe();
    });

    it('저장소 장애(reason: unavailable)는 시각 없는 "잠시 후" 문구로 throw한다', async () => {
        const payload = {
            audience: 'guest',
            reason: 'unavailable',
            retryAt: 1_790_000_000_000,
        };
        fetchMock.mockResolvedValue(
            sseResponse([
                `event: rate_limited\ndata: ${JSON.stringify(payload)}\n\n`,
            ])
        );

        await expect(
            runAnalysisStream({
                type: 'technical',
                params: {},
                messages: TEST_STREAM_MESSAGES,
            })
        ).rejects.toThrow(TEST_STREAM_MESSAGES.rateLimitUnavailable);
    });

    it('rate_limited 프레임의 data가 계약 모양이 아니면 발행하지 않고 읽기 실패로 처리한다', async () => {
        fetchMock.mockResolvedValue(
            sseResponse([
                'event: open\ndata: {}\n\n',
                'event: rate_limited\ndata: {"audience":"admin","retryAt":"soon"}\n\n',
            ])
        );
        const listener = vi.fn();
        const unsubscribe = subscribeAnalysisRateLimited(listener);

        await expect(
            runAnalysisStream({
                type: 'technical',
                params: {},
                messages: TEST_STREAM_MESSAGES,
            })
        ).rejects.toThrow(TEST_STREAM_MESSAGES.unreadable);
        expect(listener).not.toHaveBeenCalled();
        unsubscribe();
    });

    it('done/error 없이 스트림이 끝나면 중도 절단으로 구분해 알린다', async () => {
        // ALB가 연결을 자르거나 서버가 죽으면 이 모양이 된다 — 조용히 undefined를
        // 반환하면 호출부가 "결과 없음"을 정상으로 오인한다.
        fetchMock.mockResolvedValue(
            sseResponse([
                'event: open\ndata: {}\n\n',
                'event: heartbeat\ndata: {}\n\n',
            ])
        );

        await expect(
            runAnalysisStream({
                type: 'technical',
                params: {},
                messages: TEST_STREAM_MESSAGES,
            })
        ).rejects.toThrow(/disconnected/);
    });

    it('done 프레임의 data가 깨진 JSON이면 로케일 메시지로 실패한다', async () => {
        // 프록시가 본문을 건드리거나 프레임이 잘리면 발생한다. 가드가 없으면
        // `Unexpected token …`(영문 SyntaxError)이 사용자에게 그대로 노출된다.
        fetchMock.mockResolvedValue(
            sseResponse(['event: done\ndata: {"result":\n\n'])
        );

        await expect(
            runAnalysisStream({
                type: 'technical',
                params: {},
                messages: TEST_STREAM_MESSAGES,
            })
        ).rejects.toThrow('unreadable');
    });

    it.each(['5', '"x"', '{}', ''])(
        'done 프레임의 data가 result 없는 값(%j)이면 로케일 메시지로 실패한다',
        async data => {
            fetchMock.mockResolvedValue(
                sseResponse([`event: done\ndata: ${data}\n\n`])
            );

            await expect(
                runAnalysisStream({
                    type: 'technical',
                    params: {},
                    messages: TEST_STREAM_MESSAGES,
                })
            ).rejects.toThrow('unreadable');
        }
    );

    it('error 프레임의 data가 깨져도 로케일 메시지로 실패한다', async () => {
        fetchMock.mockResolvedValue(
            sseResponse(['event: error\ndata: not-json\n\n'])
        );

        await expect(
            runAnalysisStream({
                type: 'technical',
                params: {},
                messages: TEST_STREAM_MESSAGES,
            })
        ).rejects.toThrow('generic');
    });

    it('503은 서버가 준 한국어 안내를 그대로 전달한다 — 실패가 아니라 재시도 안내다', async () => {
        fetchMock.mockResolvedValue(
            new Response(
                JSON.stringify({
                    error: '지금 분석 요청이 많습니다. 잠시 후 다시 시도해 주세요.',
                }),
                { status: 503, headers: { 'Retry-After': '30' } }
            )
        );

        await expect(
            runAnalysisStream({
                type: 'technical',
                params: {},
                messages: TEST_STREAM_MESSAGES,
            })
        ).rejects.toThrow(
            '지금 분석 요청이 많습니다. 잠시 후 다시 시도해 주세요.'
        );
    });

    it('503 본문이 깨져 있어도 한국어 안내로 폴백한다', async () => {
        fetchMock.mockResolvedValue(new Response('not-json', { status: 503 }));

        await expect(
            runAnalysisStream({
                type: 'technical',
                params: {},
                messages: TEST_STREAM_MESSAGES,
            })
        ).rejects.toThrow('busy');
    });

    it('non-2xx 응답은 상태 코드를 담아 throw한다', async () => {
        fetchMock.mockResolvedValue(
            new Response('{"error":"bad request"}', { status: 400 })
        );

        await expect(
            runAnalysisStream({
                type: 'technical',
                params: {},
                messages: TEST_STREAM_MESSAGES,
            })
        ).rejects.toThrow(/400/);
    });

    it('body가 없는 응답도 실패로 처리한다', async () => {
        fetchMock.mockResolvedValue(new Response(null, { status: 200 }));

        await expect(
            runAnalysisStream({
                type: 'technical',
                params: {},
                messages: TEST_STREAM_MESSAGES,
            })
        ).rejects.toThrow(/failed/);
    });

    it('type과 params를 POST 본문으로 보낸다', async () => {
        fetchMock.mockResolvedValue(
            sseResponse(['event: done\ndata: {"result":null}\n\n'])
        );

        await runAnalysisStream({
            type: 'overall',
            params: { symbol: 'TSLA', timeframe: '1Day' },
            messages: TEST_STREAM_MESSAGES,
        });

        expect(fetchMock).toHaveBeenCalledWith(
            '/api/analysis/stream',
            expect.objectContaining({
                method: 'POST',
                body: JSON.stringify({
                    type: 'overall',
                    params: { symbol: 'TSLA', timeframe: '1Day' },
                }),
            })
        );
    });

    it('signal을 fetch에 그대로 전달한다', async () => {
        const controller = new AbortController();
        fetchMock.mockResolvedValue(
            sseResponse(['event: done\ndata: {"result":null}\n\n'])
        );

        await runAnalysisStream({
            type: 'technical',
            params: {},
            signal: controller.signal,
            messages: TEST_STREAM_MESSAGES,
        });

        expect(fetchMock).toHaveBeenCalledWith(
            '/api/analysis/stream',
            expect.objectContaining({ signal: controller.signal })
        );
    });

    it('네트워크 실패(fetch의 TypeError)는 영어 원문 대신 현지화된 끊김 문구로 throw한다', async () => {
        fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

        const error = await runAnalysisStream({
            type: 'investorFlows',
            params: {},
            messages: TEST_STREAM_MESSAGES,
        }).catch((caught: unknown) => caught);

        if (!(error instanceof Error)) throw new Error('expected an Error');
        expect(error.message).toBe(TEST_STREAM_MESSAGES.disconnected);
        expect(error.cause).toBeInstanceOf(TypeError);
    });

    it('스트림을 읽다 네트워크가 끊겨도(TypeError) 현지화된 끊김 문구로 throw한다', async () => {
        const body = new ReadableStream<Uint8Array>({
            start(controller) {
                controller.enqueue(
                    new TextEncoder().encode('event: open\ndata: {}\n\n')
                );
            },
            pull(controller) {
                controller.error(new TypeError('network error'));
            },
        });
        fetchMock.mockResolvedValue(new Response(body, { status: 200 }));

        await expect(
            runAnalysisStream({
                type: 'investorFlows',
                params: {},
                messages: TEST_STREAM_MESSAGES,
            })
        ).rejects.toThrow(TEST_STREAM_MESSAGES.disconnected);
    });

    it('중단된 요청의 TypeError는 바꾸지 않고 그대로 전파한다', async () => {
        const controller = new AbortController();
        controller.abort();
        fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

        await expect(
            runAnalysisStream({
                type: 'investorFlows',
                params: {},
                signal: controller.signal,
                messages: TEST_STREAM_MESSAGES,
            })
        ).rejects.toThrow('Failed to fetch');
    });

    it('abort된 fetch의 거부를 그대로 전파한다', async () => {
        fetchMock.mockRejectedValue(
            new DOMException('The operation was aborted.', 'AbortError')
        );

        await expect(
            runAnalysisStream({
                type: 'technical',
                params: {},
                messages: TEST_STREAM_MESSAGES,
            })
        ).rejects.toThrow(/aborted/i);
    });
});
