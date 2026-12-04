/**
 * 누구나 페이지를 만들 수 있는 호스트. 회사 프로필의 웹사이트가 이런 곳이면(소형주가 SNS 페이지를 웹사이트로 적어 둔
 * 경우) 그 호스트는 "회사 자신의 도메인"이 아니다 — 같은 호스트의 다른 사람 페이지를 가리키는 계정이 회사 계정으로
 * 통과한다. 하위 호스트도 같이 막는다.
 */
const SHARED_HOSTS: readonly string[] = [
    'x.com',
    'twitter.com',
    't.co',
    'facebook.com',
    'fb.com',
    'instagram.com',
    'threads.net',
    'linkedin.com',
    'youtube.com',
    'tiktok.com',
    'linktr.ee',
    'bit.ly',
    'github.com',
    'github.io',
    'medium.com',
    'notion.site',
    'wixsite.com',
    'wordpress.com',
    'blogspot.com',
    'sites.google.com',
    'blog.naver.com',
    'cafe.naver.com',
    'tistory.com',
];

const WWW_PREFIX = 'www.';

/** URL의 호스트(소문자, 끝의 점·앞의 `www.` 없이). 스킴이 없으면 `https://`로 읽는다. 읽을 수 없으면 `null`. */
function hostOf(url: string): string | null {
    const trimmed = url.trim();
    if (trimmed === '') return null;
    const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)
        ? trimmed
        : `https://${trimmed}`;
    if (!URL.canParse(withScheme)) return null;
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')
        return null;
    // 자격 증명이 든 주소(`user@host`)는 사이트 주소가 아니다 — `mailto:a@example.com` 같은 값이 여기로 읽힌다.
    if (parsed.username !== '' || parsed.password !== '') return null;
    const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
    const bare = host.startsWith(WWW_PREFIX)
        ? host.slice(WWW_PREFIX.length)
        : host;
    // 점이 없는 이름(`localhost`)과 IP 리터럴은 회사 도메인이 아니다.
    return bare.includes('.') && !/^[\d.]+$/.test(bare) && !bare.includes(':')
        ? bare
        : null;
}

function isSameOrSubdomain(host: string, domain: string): boolean {
    return host === domain || host.endsWith(`.${domain}`);
}

/**
 * 회사 프로필의 웹사이트에서 회사 자신의 도메인을 얻는다(`https://www.rigetti.com/` → `rigetti.com`). 웹사이트가
 * 없거나, 읽을 수 없거나, 누구나 페이지를 만들 수 있는 호스트면 `null` — 그 종목은 검색으로 찾은 계정을 확인할 길이
 * 없다.
 */
export function companyDomainOf(
    website: string | null | undefined
): string | null {
    if (website === null || website === undefined) return null;
    const host = hostOf(website);
    if (host === null) return null;
    return SHARED_HOSTS.some(shared => isSameOrSubdomain(host, shared))
        ? null
        : host;
}

/**
 * 나라 코드 최상위 도메인 아래에서 공용 접미사로 쓰이는 둘째 단계 라벨(`co.kr`, `com.au`, `ac.uk` …). 이런 접미사
 * 아래에서는 등록 도메인이 세 라벨이다(`example.co.kr`).
 */
const PUBLIC_SECOND_LEVEL_LABELS: ReadonlySet<string> = new Set([
    'ac',
    'co',
    'com',
    'edu',
    'go',
    'gov',
    'ne',
    'net',
    'or',
    'org',
]);
/** 나라 코드 최상위 도메인의 길이. */
const COUNTRY_CODE_TLD_LENGTH = 2;

/**
 * 호스트의 등록 도메인을 어림한다(공용 접미사 목록 없이): 보통은 끝의 두 라벨(`ir.acme.com` → `acme.com`), 나라 코드
 * 도메인 아래 공용 둘째 단계면 세 라벨(`ir.acme.co.kr` → `acme.co.kr`). 라벨이 모자라면 `null`.
 *
 * 어림이다: 여기 없는 다단계 공용 접미사(호스팅 서비스의 `*.example-host.io` 등) 아래의 서로 다른 사이트를 한 도메인으로
 * 본다. 그래서 이 값만으로 "회사의 것"을 정하지 않는다 — 쓰는 곳은 홈페이지 리다이렉트 확인 하나이고, 누구나 페이지를
 * 만드는 호스트는 회사 도메인으로 받지 않으며({@link companyDomainOf}), 계정은 여전히 프로필 링크가 회사 호스트를
 * 가리켜야 받는다.
 */
function registrableDomainOf(host: string): string | null {
    const labels = host.split('.');
    const tld = labels.at(-1) ?? '';
    const second = labels.at(-2) ?? '';
    const size =
        tld.length === COUNTRY_CODE_TLD_LENGTH &&
        PUBLIC_SECOND_LEVEL_LABELS.has(second)
            ? 3
            : 2;
    return labels.length >= size ? labels.slice(-size).join('.') : null;
}

/**
 * 두 주소가 같은 등록 도메인에 있는가(`ir.acme.com` ↔ `www.acme.com`). 홈페이지를 요청한 주소와 리다이렉트 끝의
 * 주소를 견주는 데 쓴다 — 회사 프로필의 웹사이트가 하위 호스트(IR 사이트)이고 홈페이지가 대표 주소로 넘어가는 것은
 * 같은 회사 안의 이동이다. 계정의 프로필 링크를 견줄 때는 쓰지 않는다({@link isUrlOnDomain}이 더 좁다).
 */
export function isSameRegistrableDomain(a: string, b: string): boolean {
    const hostA = hostOf(a);
    const hostB = hostOf(b);
    if (hostA === null || hostB === null) return false;
    const domainA = registrableDomainOf(hostA);
    return domainA !== null && domainA === registrableDomainOf(hostB);
}

/**
 * 링크가 회사 도메인(또는 그 하위 호스트)을 가리키는가. 한 방향만 본다: 회사 웹사이트가 하위 호스트
 * (`ir.example.com`)일 때 상위 도메인(`example.com`)을 가리키는 링크는 통과시키지 않는다 — 어디까지가 한 회사의
 * 도메인인지(`co.kr` 같은 공용 접미사) 이름만으로는 알 수 없고, 틀리면 남의 계정을 받아들인다.
 */
export function isUrlOnDomain(url: string | null, domain: string): boolean {
    if (url === null) return false;
    const host = hostOf(url);
    return host !== null && isSameOrSubdomain(host, domain);
}
