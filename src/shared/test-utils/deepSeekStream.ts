/** SSE 이벤트를 DeepSeek의 HTTP 응답으로 만든다. */
function eventStream(events: readonly unknown[]): Response {
    const body = [...events.map(event => JSON.stringify(event)), '[DONE]']
        .map(data => `data: ${data}\n\n`)
        .join('');
    return new Response(body, {
        headers: { 'content-type': 'text/event-stream' },
    });
}

/** `/chat/completions` 스트림 — core가 브리핑을 만들 때 쓴다. */
export function chatCompletionStream(
    content: string,
    finishReason: string = 'stop'
): Response {
    return eventStream([
        {
            choices: [
                { index: 0, delta: { content }, finish_reason: finishReason },
            ],
        },
    ]);
}

/** `/responses` 스트림 — core가 스키마를 강제하는 분석(다이제스트)을 만들 때 쓴다. */
export function responsesStream(text: string): Response {
    return eventStream([
        {
            type: 'response.output_text.delta',
            output_index: 0,
            content_index: 0,
            delta: text,
        },
        { type: 'response.completed', response: {} },
    ]);
}
