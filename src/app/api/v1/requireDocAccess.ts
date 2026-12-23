import 'server-only';
import { getCurrentUser } from '@/entities/auth/server/getCurrentUser';
import { canUsePublicApi } from '@/shared/api/publicApiAccess';
import { isPublicApiEnabled } from '@/shared/api/publicApiEnabled';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { apiError, API_STATUS } from './apiResponse';
import { requireApiKey } from './authenticate';

/** 지정 회원 전용 상태에서 이 요청을 거절할 응답. 지정 회원의 세션이나 키면 `null`. */
async function denialFor(request: Request): Promise<Response | null> {
    if (request.headers.get('authorization') === null) {
        try {
            const user = await getCurrentUser();
            if (user !== null && canUsePublicApi(user.id)) return null;
        } catch (error) {
            console.error(
                '[api/v1 docs] session lookup failed:',
                redactDbErrorForLog(error)
            );
            return apiError(
                API_STATUS.serviceUnavailable,
                'service_unavailable',
                'Authentication is temporarily unavailable. Retry shortly.'
            );
        }
    }
    const auth = await requireApiKey(request);
    return auth.ok ? null : auth.response;
}

/**
 * 문서 라우트(`skill`·`openapi.json`·`openapi.yaml`)의 접근 판정. 통과하면 `null`, 아니면 라우트가 그대로 돌려줄 응답이다.
 *
 * 전체 출시 상태에서는 문서가 공개다. 지정 회원 전용 상태에서는 문서도 그 회원에게만 준다. 이때 계정 화면의
 * "Skill 내려받기"는 Bearer를 못 싣는 브라우저 링크라서 세션 쿠키도 받는다. 읽기 전용 정적 문서라 쿠키를 받아도
 * 도구 라우트의 "쿠키 인증과 섞지 않는다" 규칙이 지키려는 것(회원 데이터·한도)에는 닿지 않는다.
 * `Authorization`이 있으면 그 키로만 판정한다.
 *
 * `errorHeaders`는 그 라우트가 모든 오류 응답에 거는 헤더(noindex·CORS)다. 거절 응답도 오류 응답이라 같이 싣는다.
 */
export async function requireDocAccess(
    request: Request,
    errorHeaders: Readonly<Record<string, string>>
): Promise<Response | null> {
    if (isPublicApiEnabled()) return null;
    const denied = await denialFor(request);
    if (denied === null) return null;
    for (const [name, value] of Object.entries(errorHeaders))
        denied.headers.set(name, value);
    return denied;
}
