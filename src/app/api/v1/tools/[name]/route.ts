import { apiError, API_STATUS, withApiErrorBoundary } from '../../apiResponse';
import { requireApiKey } from '../../authenticate';
import { callPublicTool } from '../../callPublicTool';
import { resolveApiLocale } from '../../executePublicTool';
import { findPublicApiToolSpec } from '../../publicApiTools';
import { readToolArgs } from '../../readToolArgs';
import { toolOutcomeResponse } from '../../toolResponse';

export const dynamic = 'force-dynamic';

/**
 * `POST /api/v1/tools/{name}` — body는 도구 인자(JSON), 응답은 실행기 결과.
 *
 * 순서: 인증 → 도구 존재 → 본문 → 스키마 검증 → 한도 소비 → 실행. 검증부터는 MCP와 같이 쓰는
 * `callPublicTool`이 맡는다. 여기서 소비하는 것은 회원 단위 `data` 버킷이다. `run_fresh_analysis`가 캐시 미스로 LLM을 부를 때만 실행 안에서 `ai` 버킷을 추가로
 * 소비한다(캐시 적중은 `data`만 쓴다).
 */
export async function POST(
    request: Request,
    { params }: { params: Promise<{ name: string }> }
): Promise<Response> {
    return withApiErrorBoundary('tools/[name]', async () => {
        const auth = await requireApiKey(request);
        if (!auth.ok) return auth.response;

        const { name } = await params;
        const spec = findPublicApiToolSpec(name);
        if (spec === undefined)
            return apiError(
                API_STATUS.notFound,
                'unknown_tool',
                'No such tool. See GET /api/v1/tools for the available tools.'
            );

        const body = await readToolArgs(request);
        if (!body.ok) return body.response;

        const { result, limitHeaders } = await callPublicTool({
            spec,
            args: body.args,
            principal: auth.principal,
            locale: resolveApiLocale(request),
            signal: request.signal,
        });
        return toolOutcomeResponse(
            result,
            spec.name,
            limitHeaders,
            request.signal
        );
    });
}
