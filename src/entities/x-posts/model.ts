export type XAccountRole = 'company' | 'ceo';

/**
 * 계정을 어디서 찾았는가. `curated`는 손으로 확인한 표, `wikidata`는 위키데이터의 회사·CEO 진술, `search`는 웹
 * 검색으로 찾아 X에서 그 회사의 계정임을 확인한 것이다.
 */
export type XAccountSource = 'curated' | 'wikidata' | 'search';

/**
 * 검색으로 찾은 계정을 받아들인 근거. 둘 다 프로필 링크가 회사 도메인을 가리키는 계정에만 붙는다.
 * - `business_verified`: X의 조직 인증(금색 체크) 계정이다.
 * - `site_linked`: 회사 홈페이지가 그 핸들로 링크를 건다.
 */
export type XSearchAcceptance = 'business_verified' | 'site_linked';

/** 계정 후보: 큐레이션 표나 위키데이터에서 나온 핸들. X에서 확인하기 전이다. */
export interface XAccountCandidate {
    handle: string;
    role: XAccountRole;
    /** 사람 이름(CEO) — 출처가 준 값. 없으면 X 표시 이름을 쓴다. */
    name: string | null;
    /** 큐레이션 표에서 왔는가. 위키데이터 후보는 팔로워 하한을 넘어야 쓴다. */
    curated: boolean;
}

/** X에서 확인된(존재하고, 골라진) 계정. */
export interface ResolvedXAccount {
    userId: string;
    handle: string;
    name: string;
    role: XAccountRole;
    followers: number;
    source: XAccountSource;
    /** `source`가 `search`일 때만 있다. */
    acceptedBy?: XSearchAcceptance;
}

/**
 * 웹 검색으로 얻은 회사 계정의 실마리. 계정 표와 위키데이터에 회사 계정이 없을 때 상위 레이어가 만들어 넘긴다 —
 * 검색 제공자와 그 예산, 회사 프로필·홈페이지 읽기가 거기 있다. 여기 든 핸들은 **후보**일 뿐이고, 받아들일지는
 * X 조회 결과로 정한다(`pickSearchedXAccount`).
 */
export interface XCompanyLead {
    /** 검색 결과에 나온 X 프로필의 핸들(검색 순위 순). */
    handles: readonly string[];
    /** 회사 자신의 도메인(회사 프로필의 웹사이트 호스트, `www.` 없이). */
    domain: string;
    /** 회사 홈페이지가 링크를 건 X 핸들(소문자). 홈페이지를 읽지 못했으면 비어 있다. */
    siteLinkedHandles: readonly string[];
    /** 회사 홈페이지를 읽었는가. 못 읽었으면 "링크가 없다"고 단정할 수 없다. */
    siteRead: boolean;
    /** 회사의 이름들(영문, 있으면 한글). 계정의 표시 이름이 회사 이름인지 견주는 데 쓴다. */
    companyNames: readonly string[];
}

/**
 * 종목의 회사 계정을 검색할 수 있는지에 대한 판단. 이 판단까지는 어떤 예산도 쓰지 않는다.
 * - `not_searchable`: 검색 대상이 아니다(사업을 하는 회사가 아니거나, 찾은 계정을 견줄 회사 도메인·이름이 없다).
 *   다시 물어도 같은 답이다.
 * - `unavailable`: 지금은 판단하지 못했다(자산·프로필 조회 실패, 시간 초과). 잠시 뒤 다시 물을 수 있다.
 * - `ready`: 검색할 수 있다. `search`가 예산을 차감하고 검색한다 — 검색하지 못했으면(예산 거절, 검색 실패, 시간 초과)
 *   `null`이고, 이것도 잠시 뒤 다시 물을 수 있는 실패다. `search`는 한 번만 부른다.
 */
export type XCompanySearchPlan =
    | { status: 'not_searchable' }
    | { status: 'unavailable' }
    | { status: 'ready'; search: () => Promise<XCompanyLead | null> };

/** 종목의 회사 계정 검색을 준비한다. 절대 던지지 않는다. */
export type PlanXCompanySearch = (
    symbol: string
) => Promise<XCompanySearchPlan>;

/** 도구 출력의 계정 행 — `get_x_posts` 설명이 약속한 모양. */
export interface XPostsAccount {
    handle: string;
    name: string;
    role: XAccountRole;
    followers: number;
    source: XAccountSource;
    /** `source`가 `search`일 때만 있다. */
    acceptedBy?: XSearchAcceptance;
    /** 이번에 이 계정의 타임라인을 읽었는가. `false`면 아래 두 값은 `null`이다. */
    loaded: boolean;
    /** 읽은 한 페이지에 든 기간 안 원글 수. */
    postsInWindow: number | null;
    /** 기간 안에 읽지 않은 더 오래된 항목이 남았는가. */
    moreInWindow: boolean | null;
}

/** 도구 출력의 글 행. */
export interface XPostItem {
    handle: string;
    role: XAccountRole;
    /** ISO 8601 (UTC). */
    postedAt: string;
    text: string;
    truncated: boolean;
    url: string;
    likes: number;
    reposts: number;
}

/** X가 돌려준 글 하나(계정 정보 없이 — 같은 사용자를 여러 종목·역할이 나눠 쓴다). */
export interface XRawPost {
    id: string;
    text: string;
    /** ISO 8601 (UTC). */
    createdAt: string;
    likes: number;
    reposts: number;
}

/**
 * 계정 하나의 읽은 타임라인(캐시에 그대로 저장하는 모양). 사용자 ID로 키를 잡으므로 핸들·역할을 싣지 않는다 —
 * 그것은 읽는 쪽의 계정 정보로 붙인다(한 사용자가 종목 A에서는 회사 계정, B에서는 CEO 계정일 수 있다).
 */
export interface XAccountTimeline {
    /** 이 페이지를 X에서 읽은 시각(ISO). */
    fetchedAt: string;
    posts: XRawPost[];
    moreInWindow: boolean;
}
