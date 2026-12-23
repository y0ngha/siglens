import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { PUBLIC_API_MCP } from '@/shared/config/publicApi';
import { apiError, API_STATUS, withApiErrorBoundary } from '../apiResponse';
import { requireApiKey } from '../authenticate';
import { resolveApiLocale } from '../executePublicTool';
import { createMcpServer } from '../mcpServer';
import { readBodyWithinLimit } from '../readBodyWithinLimit';

export const dynamic = 'force-dynamic';

type McpMessageOutcome =
    | { ok: true; message: unknown }
    | { ok: false; response: Response };

/**
 * 요청 본문을 JSON-RPC 메시지 하나로 읽는다. 묶음(배열)은 거절한다: 현행 MCP 명세(2025-06-18부터)에 없고, 받으면 작은
 * 요청 하나가 도구 목록 수십 벌을 만들게 할 수 있다.
 */
async function readMessage(request: Request): Promise<McpMessageOutcome> {
    const text = await readBodyWithinLimit(
        request,
        PUBLIC_API_MCP.maxRequestChars
    );
    if (text === null)
        return {
            ok: false,
            response: apiError(
                API_STATUS.payloadTooLarge,
                'body_too_large',
                `The request body exceeds ${PUBLIC_API_MCP.maxRequestChars} characters.`
            ),
        };
    try {
        const message: unknown = JSON.parse(text);
        if (!Array.isArray(message)) return { ok: true, message };
    } catch {
        return {
            ok: false,
            response: apiError(
                API_STATUS.badRequest,
                'invalid_body',
                'The request body is not valid JSON.'
            ),
        };
    }
    return {
        ok: false,
        response: apiError(
            API_STATUS.badRequest,
            'invalid_body',
            'JSON-RPC batches are not supported. Send one message per request.'
        ),
    };
}

/**
 * `POST /api/v1/mcp` — 공개 API 도구를 MCP(Streamable HTTP)로 여는 엔드포인트. 인증은 REST와 같은
 * `Authorization: Bearer slk_...`다.
 *
 * MCP 세션을 두지 않는다(stateless): 도구 호출은 저마다 요청·응답 한 번으로 끝난다. 요청 사이에 이어지는 것은 `prepare_analysis`가
 * Redis에 회원별로 남기는 기록 하나뿐이라, `submit_analysis`가 다른 인스턴스에 닿아도 이어진다. 그래서
 * 서버가 먼저 보내는 알림용 `GET` 스트림과 세션 종료용 `DELETE`는 내보내지 않고, Next가 405로 답한다(MCP 명세가 허용한다).
 *
 * 서버와 전송 계층은 요청마다 만들고 따로 닫지 않는다. 밖에서 잡고 있는 참조가 없고, 전송 계층의 유일한 타이머(keep-alive)는
 * 응답을 다 보내거나 클라이언트가 끊을 때 스스로 정리된다.
 *
 * 응답은 SSE다. 새 분석 생성처럼 몇 분 걸리는 호출 동안 전송 계층이 keep-alive 주석을 보내 프록시가 연결을 끊지 않게 한다.
 */
export async function POST(request: Request): Promise<Response> {
    return withApiErrorBoundary('mcp', async () => {
        const auth = await requireApiKey(request);
        if (!auth.ok) return auth.response;
        const body = await readMessage(request);
        if (!body.ok) return body.response;
        const server = createMcpServer({
            principal: auth.principal,
            locale: resolveApiLocale(request),
            signal: request.signal,
        });
        const transport = new WebStandardStreamableHTTPServerTransport();
        await server.connect(transport);
        const response = await transport.handleRequest(request, {
            parsedBody: body.message,
        });
        // 다른 v1 응답과 같이 공유 캐시에 남기지 않는다. `no-transform`은 압축이 keep-alive를 버퍼링하지 않게 한다.
        response.headers.set('Cache-Control', 'no-store, no-transform');
        return response;
    });
}
