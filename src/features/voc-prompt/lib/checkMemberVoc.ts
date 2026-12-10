import { hasMemberVocAction } from '@/entities/feedback/actions/hasMemberVocAction';
import { readAuthHintCookie } from '@/shared/lib/auth/readAuthHintCookie';

/** 회원이 이미 별점을 남겼는가. 모르면(조회 실패) `unknown`. */
export type MemberVocCheck = 'guest' | 'rated' | 'not_rated' | 'unknown';

/**
 * 모달이 열리기 직전에 부르는 일회성 확인. 결과를 렌더에 쓰지 않고, 모든 조건이 갖춰진 그 한
 * 순간에만 필요해서(페이지 로드마다 부르지 않는다) 훅이나 쿼리가 아닌 함수로 둔다.
 *
 * 힌트 쿠키가 없으면 세션도 없으므로(`useCurrentUser`와 같은 규칙) 서버 액션 없이 `guest`를
 * 동기로 돌려준다 - 비회원은 이전과 같은 타이밍으로 열린다. 힌트는 인증 근거가 아니라 호출을
 * 줄이는 용도이고, 회원 판정은 액션이 세션으로 확정한다.
 */
export function checkMemberVoc(): MemberVocCheck | Promise<MemberVocCheck> {
    if (!readAuthHintCookie()) return 'guest';
    return hasMemberVocAction().then(
        result => {
            if (!result.ok) return 'unknown';
            return result.alreadyRated ? 'rated' : 'not_rated';
        },
        () => 'unknown'
    );
}
