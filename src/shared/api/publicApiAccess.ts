import { isPublicApiEnabled } from '@/shared/api/publicApiEnabled';

/** 회원 id(`users.id`)는 uuid다. 이 모양이 아닌 항목은 오타로 보고 버린다. */
const USER_ID_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** `PUBLIC_API_OWNER_USER_IDS`(쉼표로 구분한 회원 id)를 읽는다. 요청마다 읽으므로 값이 바뀌면 바로 따른다. */
function ownerUserIds(): ReadonlySet<string> {
    return new Set(
        (process.env.PUBLIC_API_OWNER_USER_IDS ?? '')
            .split(',')
            .map(id => id.trim().toLowerCase())
            .filter(id => USER_ID_PATTERN.test(id))
    );
}

/**
 * 공개 API를 쓸 수 있는 회원이 한 명이라도 있는가: 전체 출시(`isPublicApiEnabled`)이거나
 * `PUBLIC_API_OWNER_USER_IDS`에 유효한 회원 id가 있다.
 *
 * 누가 부르는지 알기 전에 끊는 자리(`withApiErrorBoundary`, 서버 액션 첫 줄)가 쓴다. `true`라도 호출자가 쓸 수
 * 있다는 뜻은 아니므로, 회원을 안 다음에는 {@link canUsePublicApi}로 다시 확인한다.
 */
export function isPublicApiReachable(): boolean {
    return isPublicApiEnabled() || ownerUserIds().size > 0;
}

/**
 * 이 회원이 공개 API를 쓸 수 있는가. 전체 출시면 누구나, 아니면 `PUBLIC_API_OWNER_USER_IDS`에 적힌 회원만이다.
 *
 * 지정 회원 전용 상태에서 열리는 것은 `/api/v1/*`와 그 회원의 `/account` "시그렌즈 API" 섹션뿐이다.
 * `/developers`, 푸터 링크, sitemap, llms 문서는 `isPublicApiEnabled`만 보므로 계속 닫혀 있다. 그래서 이 값은
 * 정적 페이지에 박히지 않고, 빌드 인자 없이 런타임 env만으로 켜고 끌 수 있다.
 */
export function canUsePublicApi(userId: string): boolean {
    return isPublicApiEnabled() || ownerUserIds().has(userId);
}
