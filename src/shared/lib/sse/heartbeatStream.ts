import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import {
    RATE_LIMITED_SSE_EVENT,
    RateLimitedStreamError,
} from '@/shared/lib/sse/analysisRateLimit';
import { isAiProviderFailure } from '../aiProviderFailure';
import { registerActiveStream } from './activeStreams';
import {
    AI_SERVER_UNSTABLE,
    LocalizedStreamError,
} from './LocalizedStreamError';
import { PAST_SSE_EVENT } from './parseSseFrames';

/**
 * ALB `idle_timeout`이 60초다(실측: heartbeat 없이 61.1초에 끊김). 그 절반 이하로 잡아
 * heartbeat 한 번이 유실돼도 연결이 살아남게 한다. CF Proxy Read Timeout 125초는 이
 * 간격에서 아예 관여하지 않는다.
 */
export const HEARTBEAT_INTERVAL_MS = 25_000;

/**
 * Wraps a promise as a Server-Sent Events `ReadableStream`.
 *
 * Events emitted:
 * - `open`:      Fired immediately. Delayed first byte = provably edge buffering, not slow server.
 * - `past`:      Fired at most once, with `{ result }`, when `options.past` resolves to a non-null value
 *                before the promise settles: something useful to show while the caller waits.
 * - `heartbeat`: Fired every {@link HEARTBEAT_INTERVAL_MS} while the promise is in-flight.
 *                Prevents the ALB idle-timeout (60 s, measured) from cutting the connection.
 * - `done`:      Fired with `{ result }` when the promise resolves. Stream closes after.
 * - `error`:     Fired with `{ message }` when the promise rejects. Stream closes after.
 * - `rate_limited`: Fired with `{ audience, reason, retryAt }` when the promise
 *                rejects with {@link RateLimitedStreamError}. Not logged as a
 *                failure. Stream closes after.
 *
 * ## Timer-leak defense (mirrors the production-verified `sse-probe` pattern)
 *
 * A `setInterval` callback that calls `controller.enqueue()` after the stream
 * has been closed or cancelled will THROW. Without a guard, that throw exits the
 * callback before `clearInterval` is reached, so the timer re-fires forever.
 *
 * Defense: a `closed` flag plus a try/catch inside every `enqueue` path (`safely`).
 * The first throw flips `closed` to `true` and reclaims the timer; subsequent
 * callbacks see `closed` and no-op immediately.
 *
 * Every exit path reclaims the timer:
 * - Normal resolution / rejection: `clearTimer()` is called before the final send.
 * - Client disconnect: the `ReadableStream.cancel()` callback calls `clearInterval`.
 *
 * ## 실패 로깅 (Fix 1a)
 *
 * promise가 reject되면 `[analysis-stream] failed:` 접두로 `console.error`를 남긴다.
 * 이 접두는 `infra/aws/07-alarms.sh`의 CloudWatch 메트릭 필터가 의존하는 안정 ASCII
 * 마커다 — non-ASCII로 변경하지 말 것(13-seo-prewarm.sh §FIX F 참조).
 *
 * 사용자에게는 한글이 포함된 메시지(이미 현지화된 메시지)는 그대로 전달하고,
 * 영문 내부 오류(예: `DEEPSEEK_API_KEY environment variable is required`)는 제네릭
 * 한국어 메시지로 교체해 환경변수·내부 스택 정보가 브라우저에 노출되지 않도록 한다.
 *
 * ## In-flight drain 카운터 (Fix 2)
 *
 * 첫 번째 send(open)가 성공하면 `registerActiveStream()`을 호출해 drain 카운터에 등록한다.
 * 모든 종료 경로(resolve, reject, cancel)에서 반환된 release를 정확히 한 번 호출해
 * 감소시킨다. 이중 감소는 release 자체의 idempotent 가드로 방지한다.
 *
 * SIGTERM 핸들러(`instrumentation.node.ts`)가 `waitForActiveStreams`를 통해 이 카운터가
 * 0에 도달할 때까지 대기하므로, 배포 롤링 중 진행 중인 분석이 완주할 기회를 얻는다.
 */
interface HeartbeatStreamOptions {
    /**
     * `[analysis-stream] failed:` 로그를 남길지. 기본 true.
     *
     * false로 두는 건 **가용성 장애가 아닌 거부**뿐이다(BYOK/tier 게이트 등). 그 로그에
     * CloudWatch 알람이 걸려 있고, SSE가 항상 HTTP 200이라 그게 분석 전면 장애를 잡는
     * 유일한 신호다 — 정상 거부가 섞이면 오탐으로 알람이 무뎌진다.
     */
    logFailures?: boolean;
    /**
     * 내부 오류를 대체할 **로케일별** 문구. 필수다 — 기본값을 두면 호출부에서
     * 빠졌을 때 다시 한국어가 고정되고 타입체커가 잡지 못한다.
     */
    readonly genericErrorMessage: string;
    /**
     * `work`를 기다리는 동안 먼저 보여 줄 값(지난 분석). `work`가 먼저 끝나거나 값이 `null`이면 보내지 않는다.
     * 거절되면 조용히 버린다 — 곁들이는 값이 본 결과를 막지 않는다.
     */
    readonly past?: Promise<unknown>;
}

/**
 * 브라우저로 보낼 `error` 이벤트 문구.
 *
 * 이미 현지화된 메시지(`LocalizedStreamError`)는 그대로, AI provider 장애는
 * `AI_SERVER_UNSTABLE` sentinel로 보낸다 — 클라이언트가 "모델을 변경해 주세요"
 * 안내로 매핑한다. 원시 SDK 메시지를 흘리지 않고 sentinel로 바꾸는 건 그 메시지에
 * 요청 ID·키 힌트가 섞일 수 있어서다. 나머지는 내부 오류이므로 호출자가 준
 * **로케일별** 제네릭 문구로 교체한다 — 환경변수·내부 스택 노출도 함께 막는다.
 * 문자열 생김새(한글 포함 여부)로 판정하지 않는 이유는 `LocalizedStreamError` JSDoc 참고.
 */
function toClientErrorMessage(
    err: unknown,
    genericErrorMessage: string
): string {
    if (err instanceof LocalizedStreamError) return err.message;
    if (isAiProviderFailure(err)) return AI_SERVER_UNSTABLE;
    return genericErrorMessage;
}

export function heartbeatStream<T>(
    work: Promise<T>,
    { logFailures = true, genericErrorMessage, past }: HeartbeatStreamOptions
): ReadableStream<Uint8Array> {
    const encoder = new TextEncoder();
    let timer: ReturnType<typeof setInterval> | undefined;

    /**
     * `registerActiveStream()`이 반환하는 idempotent release. 첫 send가 실패해
     * 등록 자체가 안 됐으면 `undefined`로 남아 `release?.()`가 안전하게 no-op된다.
     */
    let release: (() => void) | undefined;

    return new ReadableStream<Uint8Array>({
        start(controller) {
            let closed = false;

            /** Reclaim the heartbeat timer. Idempotent — safe to call from any exit path. */
            const clearTimer = (): void => {
                if (timer !== undefined) clearInterval(timer);
            };

            /**
             * Wraps every `controller.enqueue` / `controller.close` call.
             *
             * If the stream has already been cancelled (client disconnect), enqueue throws.
             * Without this wrapper the throw escapes the callback before `clearInterval`,
             * leaving the timer to fire indefinitely.
             */
            const safely = (action: () => void): void => {
                if (closed) return;
                try {
                    action();
                } catch {
                    closed = true;
                    clearTimer();
                }
            };

            const send = (payload: string): void =>
                safely(() => controller.enqueue(encoder.encode(payload)));

            // First byte is sent immediately so the caller can distinguish
            // "slow server" from "edge buffering delayed the first chunk".
            send(`event: open\ndata: {}\n\n`);
            // If the initial send already failed (stream died before start completed)
            // there is no point in setting up the timer or attaching the promise handler.
            // 스트림이 첫 전송부터 죽었으면 drain 카운터에 등록하지 않는다.
            if (closed) {
                // work의 거부를 반드시 소비한다 — 아래 `work.then(...)`을 붙이지 못하고
                // 빠져나가므로, 잡아 주지 않으면 unhandled rejection이 된다.
                // (LLM 실패는 흔하고, 첫 바이트 전 클라이언트 이탈도 실제로 발생한다.)
                void work.catch(() => {});
                return;
            }

            // 스트림이 살아있음을 확인 — drain 카운터에 등록한다.
            release = registerActiveStream();

            timer = setInterval(() => {
                send(`event: heartbeat\ndata: {}\n\n`);
            }, HEARTBEAT_INTERVAL_MS);

            // `work`가 먼저 끝나면 `closed`가 서 있어 `send`가 아무것도 하지 않는다.
            past?.then(
                value => {
                    if (value === null || value === undefined) return;
                    send(
                        `event: ${PAST_SSE_EVENT}\ndata: ${JSON.stringify({ result: value })}\n\n`
                    );
                },
                () => {}
            );

            work.then(
                result => {
                    clearTimer();
                    send(
                        `event: done\ndata: ${JSON.stringify({ result })}\n\n`
                    );
                    safely(() => {
                        controller.close();
                        closed = true;
                    });
                    // 정상 종료 — cancel이 먼저 발화한 경우 no-op(idempotent).
                    release?.();
                },
                (err: unknown) => {
                    clearTimer();
                    // 생성 한도 거절은 실패가 아니다 — 전용 이벤트로 보내고, 실패
                    // 알람 마커도 남기지 않는다(`RateLimitedStreamError` JSDoc).
                    if (err instanceof RateLimitedStreamError) {
                        send(
                            `event: ${RATE_LIMITED_SSE_EVENT}\ndata: ${JSON.stringify(err.payload)}\n\n`
                        );
                        safely(() => {
                            controller.close();
                            closed = true;
                        });
                        release?.();
                        return;
                    }
                    // [analysis-stream] failed: 접두는 07-alarms.sh CloudWatch 메트릭
                    // 필터와 정합하는 안정 ASCII 마커다 — non-ASCII 변경 금지.
                    if (logFailures) {
                        console.error(
                            '[analysis-stream] failed:',
                            redactDbErrorForLog(err)
                        );
                    }
                    const message = toClientErrorMessage(
                        err,
                        genericErrorMessage
                    );
                    send(
                        `event: error\ndata: ${JSON.stringify({ message })}\n\n`
                    );
                    safely(() => {
                        controller.close();
                        closed = true;
                    });
                    // 에러 종료 — cancel이 먼저 발화한 경우 no-op(idempotent).
                    release?.();
                }
            );
        },

        cancel() {
            // Client disconnected or the response was aborted. Reclaim the timer
            // immediately so it does not keep firing into a dead stream.
            if (timer !== undefined) clearInterval(timer);
            /**
             * ⚠️ 여기서 카운터를 **감소시키지 않는다.**
             *
             * 이 카운터는 "브라우저 연결 수"가 아니라 "아직 끝나지 않은 서버 작업 수"다.
             * 라우트는 클라이언트 signal을 core에 넘기지 않으므로(공유 `dedupeInFlight`
             * 때문), 탭을 닫아도 LLM 호출은 계속 돌아 캐시를 채운다. 여기서 감소시키면
             * 그 시점에 카운터가 0이 되고, 마침 배포가 겹치면 drain이 즉시 통과해
             * 진행 중인 LLM 작업이 그대로 죽는다 — drain을 180초로 올린 이유가 사라진다.
             *
             * 롤 중에는 ALB가 `deregistration_delay` 만료 시 남은 연결을 전부 끊으므로
             * 이 경로가 **모든** 스트림에서 동시에 발화한다. 그때 카운터가 0이 되면
             * drain은 아무것도 기다리지 않는다.
             *
             * 감소는 `work`가 settle될 때만 한다(위 resolve/reject 경로). `work`는
             * `withDeadline`로 상한이 있으므로 drain deadline을 넘겨 매달리지 않는다.
             */
        },
    });
}
