/** UTF-8은 문자당 최대 4바이트라, 이 배수만큼 넘게 받으면 문자 상한도 반드시 넘는다. */
const MAX_BYTES_PER_CHAR = 4;

/**
 * 본문을 청크 단위로 읽으며 `maxChars`를 넘는 즉시 스트림을 취소한다. `request.text()`는 Content-Length
 * 없는(chunked) 요청에서 전부 읽은 뒤에야 크기를 볼 수 있어, 크기 검사가 파싱보다 앞서야 한다는
 * 규칙(SERVER.md#SA-7)이 메모리에서 무너진다. 상한 초과면 `null`.
 */
export async function readBodyWithinLimit(
    request: Request,
    maxChars: number
): Promise<string | null> {
    const maxBytes = maxChars * MAX_BYTES_PER_CHAR;
    const declared = Number(request.headers.get('content-length') ?? 0);
    if (Number.isFinite(declared) && declared > maxBytes) return null;
    if (request.body === null) return '';
    const reader = request.body.getReader();
    const decoder = new TextDecoder();
    let bytes = 0;
    let text = '';
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        text += decoder.decode(value, { stream: true });
        if (bytes > maxBytes || text.length > maxChars) {
            await reader.cancel();
            return null;
        }
    }
    text += decoder.decode();
    return text.length > maxChars ? null : text;
}
