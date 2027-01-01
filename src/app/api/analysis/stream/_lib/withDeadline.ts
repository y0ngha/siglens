import { STREAM_DEADLINE_MS } from '@/shared/config/streamDeadline';
import { LocalizedStreamError } from '@/shared/lib/sse/LocalizedStreamError';

/**
 * `run(signal)`을 고정 마감(`STREAM_DEADLINE_MS`, 근거는 그 상수에 있다)과 경주시킨다. 마감을 넘기면 localized 메시지로 reject해
 * `heartbeatStream`이 SSE `error` 이벤트를 내보내고 연결을 닫는다.
 *
 * ⚠️ `request.signal`을 core `run*`에 **의도적으로 전달하지 않는다.** core의 분석 실행은
 * `dedupeInFlight(cacheKey, …)`로 공유돼 같은 캐시 키의 모든 호출자가 **하나의 promise**를 기다린다.
 * 특정 클라이언트의 signal을 꽂으면 그 한 명이 탭을 닫는 순간 공유 promise가 reject되고, 같은 심볼을
 * 기다리던 SEO prewarm 크론까지 실패한다(그 유닛은 6시간 backoff로 밀린다). 게다가 캐시 write는
 * `await callAnalysisAi` **뒤에** 있어 abort하면 캐시가 비고, 방문자가 이탈할 때마다 캐시 워밍이
 * 사라진다. 이탈한 방문자의 LLM 호출은 낭비가 아니라 다음 방문자와 크롤러를 위한 선투자다. 취소가
 * 필요하면 먼저 core의 `dedupeInFlight`에 참조 카운팅을 넣어 마지막 대기자가 떠날 때만 abort되게 해야
 * 한다. 폭주 방지는 클라이언트 유무와 무관한 이 마감이 맡는다.
 *
 * 마감이 **자체 `AbortController`로 작업을 실제 취소**하는 게 핵심이다. 취소하지 않으면 스트림만 닫히고
 * core 호출은 provider 타임아웃(어댑터 기본 1시간)까지 살아 있다. 그 promise는 `dedupeInFlight` Map에
 * 남으므로 같은 캐시 키의 이후 요청이 죽은 promise에 합류해 `STREAM_DEADLINE_MS`씩 기다렸다 실패한다.
 * 이 signal은 클라이언트별이 아니라 **작업별**이라 위의 공유 abort 문제가 없다.
 */
export function withDeadline<T>(
    run: (signal: AbortSignal) => Promise<T>,
    timeoutMessage: string
): Promise<T> {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
            controller.abort();
            reject(new LocalizedStreamError(timeoutMessage));
        }, STREAM_DEADLINE_MS);
    });
    // run()이 **동기적으로** throw할 수 있다(핸들러가 params를 즉시 구조분해하는 경우). async 래퍼로
    // 감싸 rejection으로 바꿔야 아래 race가 구성되고 finally가 붙는다 — 아니면 타이머가 살아남아
    // 마감 뒤 아무도 듣지 않는 deadline이 reject된다(unhandled rejection).
    const started = (async () => run(controller.signal))();
    // 작업이 먼저 끝나면 타이머를 즉시 회수한다 — 없으면 매 요청이 마감짜리 타이머와 reject 클로저를
    // 붙들어, LLM 작업까지 떠안은 인스턴스에서 그대로 누적된다.
    return Promise.race([started, deadline]).finally(() => {
        if (timer !== undefined) clearTimeout(timer);
    });
}
