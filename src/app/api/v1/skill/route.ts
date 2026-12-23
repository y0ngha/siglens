import { buildSkillMarkdown } from '@/entities/siglens-api-key/lib/buildSkillMarkdown';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { SITE_URL } from '@/shared/lib/seo';
import {
    apiError,
    API_STATUS,
    PUBLIC_API_DOC_ROBOTS_HEADERS,
    withApiErrorBoundary,
} from '../apiResponse';
import { publicApiToolSpecs } from '../publicApiTools';
import { requireDocAccess } from '../requireDocAccess';

export const dynamic = 'force-dynamic';

/**
 * `GET /api/v1/skill` — SKILL.md. 전체 출시 상태에서는 인증이 없다(지정 회원 전용 상태는 `requireDocAccess`가 막는다): 계정 화면의 "Skill 내려받기"가 브라우저
 * 링크로 받기 때문이고(Bearer 헤더를 못 싣는다), 내용은 공개 도구 스펙과 사용법뿐 비밀이
 * 없다. 도구 목록은 `/api/v1/tools`와 같은 소스(`publicApiToolSpecs`)에서 만든다.
 */
export async function GET(request: Request): Promise<Response> {
    return withApiErrorBoundary('skill', async () => {
        const denied = await requireDocAccess(
            request,
            PUBLIC_API_DOC_ROBOTS_HEADERS
        );
        if (denied !== null) return denied;
        try {
            const markdown = buildSkillMarkdown({
                baseUrl: SITE_URL,
                tools: publicApiToolSpecs(),
            });
            return new Response(markdown, {
                headers: {
                    'Content-Type': 'text/markdown; charset=utf-8',
                    'Cache-Control': 'no-store',
                    ...PUBLIC_API_DOC_ROBOTS_HEADERS,
                },
            });
        } catch (error) {
            console.error(
                '[api/v1/skill] generation failed:',
                redactDbErrorForLog(error)
            );
            return apiError(
                API_STATUS.internalError,
                'internal_error',
                'Could not generate the skill file.',
                { headers: PUBLIC_API_DOC_ROBOTS_HEADERS }
            );
        }
    });
}
