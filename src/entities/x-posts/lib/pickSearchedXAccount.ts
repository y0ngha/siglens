import type {
    ResolvedXAccount,
    XCompanyLead,
    XSearchAcceptance,
} from '../model';
import { isUrlOnDomain } from './companyDomain';
import { displayNameMatchesCompany } from './companyName';
import { X_UNCURATED_MIN_FOLLOWERS } from './pickXAccounts';

/** X가 확인해 준 사용자(검색 후보를 가리는 데 필요한 칸 포함). */
interface SearchedUser {
    id: string;
    username: string;
    name: string;
    followers: number;
    verifiedType: string | null;
    profileUrl: string | null;
}

/** X의 조직 인증(금색 체크)을 뜻하는 `verified_type` 값. 유료 구독 체크(`blue`)는 누구나 살 수 있어 근거가 아니다. */
const X_BUSINESS_VERIFIED_TYPE = 'business';

/**
 * 한 번의 검색에서 X에 확인할 후보 수의 상한. X는 조회한 사용자 수만큼 과금한다.
 */
export const X_SEARCH_CANDIDATES_MAX = 5;

/**
 * 검색으로 찾은 후보 가운데 회사 계정 하나를 고른다. 검색 순위나 이름이 비슷하다는 것은 근거가 아니다 — 팬·사칭
 * 계정이 검색에 먼저 나오고 회사 이름을 쓴다. 아래를 **모두** 채운 후보만 받는다.
 *
 * 1. X에 있고, 팔로워가 {@link X_UNCURATED_MIN_FOLLOWERS} 이상이다.
 * 2. 프로필 링크가 회사 도메인을 가리킨다. 프로필 링크는 계정 주인이 적는 값이라 이것만으로는 받지 않는다(사칭
 *    계정이 공식 사이트를 링크로 건다) — 다른 회사의 인증 계정을 거르는 조건이다.
 * 3. 표시 이름이 회사 이름이다(`displayNameMatchesCompany`). 창업자·임원의 개인 계정은 회사 도메인을 프로필에 걸고
 *    회사 홈페이지에도 실리지만 회사의 계정이 아니다.
 * 4. 그리고 둘 중 하나: X의 조직 인증 계정이거나(`business_verified`), 회사 홈페이지가 그 핸들로 링크를 건다
 *    (`site_linked`). 둘 다 계정 주인이 혼자 만들 수 없는 근거다.
 *
 * 여럿이면 조직 인증 계정이 먼저, 그다음 팔로워가 많은 순, 동률이면 핸들 순이다. `exclude`의 핸들(이미 다른 역할의
 * 후보인 계정 — CEO 개인 계정)은 받지 않는다.
 */
export function pickSearchedXAccount(
    lead: XCompanyLead,
    users: readonly SearchedUser[],
    exclude: readonly string[] = []
): ResolvedXAccount | null {
    const byHandle = new Map(
        users.map(user => [user.username.toLowerCase(), user])
    );
    const excluded = new Set(exclude.map(handle => handle.toLowerCase()));
    const siteLinked = new Set(
        lead.siteLinkedHandles.map(handle => handle.toLowerCase())
    );
    const accepted = lead.handles.flatMap(handle => {
        const key = handle.toLowerCase();
        const user = byHandle.get(key);
        if (user === undefined || excluded.has(key)) return [];
        if (user.followers < X_UNCURATED_MIN_FOLLOWERS) return [];
        if (!isUrlOnDomain(user.profileUrl, lead.domain)) return [];
        if (!displayNameMatchesCompany(user.name, lead.companyNames)) return [];
        const acceptedBy = acceptanceOf(user, siteLinked.has(key));
        return acceptedBy === null ? [] : [{ user, acceptedBy }];
    });
    const best = accepted.toSorted(
        (a, b) =>
            Number(b.acceptedBy === 'business_verified') -
                Number(a.acceptedBy === 'business_verified') ||
            b.user.followers - a.user.followers ||
            a.user.username.localeCompare(b.user.username)
    )[0];
    if (best === undefined) return null;
    return {
        userId: best.user.id,
        handle: best.user.username,
        name: best.user.name,
        role: 'company',
        followers: best.user.followers,
        source: 'search',
        acceptedBy: best.acceptedBy,
    };
}

function acceptanceOf(
    user: SearchedUser,
    siteLinked: boolean
): XSearchAcceptance | null {
    if (user.verifiedType === X_BUSINESS_VERIFIED_TYPE)
        return 'business_verified';
    return siteLinked ? 'site_linked' : null;
}
