import { NAVER_NEWS_SOURCE_LABEL } from '@/entities/news-article/lib/toNaverNewsItem';
import { KR_OUTLET_NAMES, NAVER_NEWS_DISPLAY_NAME } from './krOutletNames';

/**
 * 같은 매체의 하위 브랜드를 한 이름으로 합치는 표(앞에서부터 처음 맞는 줄). 합치지 않으면 "CNBC", "CNBC Television",
 * "CNBC International TV"가 서로 다른 세 매체로 세어져 매체 3곳 게이트를 한 매체의 기사만으로 넘는다.
 *
 * 줄은 시작 일치(`^`)로만 쓴다: 이름 가운데에 "reuters"가 들어간 다른 곳(예: 재배포 사이트)까지 합치지 않으려는 것이다.
 * 표에 없는 이름은 소문자·공백 정리만 해서 그대로 쓴다(모르는 매체를 임의로 합치는 것보다 따로 세는 쪽이 안전하다).
 * 새 하위 브랜드는 운영 로그에서 같은 매체의 다른 표기가 보일 때 한 줄씩 더한다.
 */
const OUTLET_FAMILIES: readonly (readonly [RegExp, string])[] = [
    [/^cnbc/, 'cnbc'],
    [/^bloomberg/, 'bloomberg'],
    [/^(?:market ?watch|marketwatch)/, 'marketwatch'],
    [/^(?:the )?(?:wall street journal|wsj)/, 'wsj'],
    [/^barron'?s/, 'barrons'],
    [/^fox (?:business|news)/, 'fox'],
    [/^yahoo/, 'yahoo'],
    [/^reuters/, 'reuters'],
    [/^(?:the )?associated press|^ap(?: news)?$/, 'ap'],
    [/^(?:the )?new york times|^nytimes/, 'nyt'],
    [/^(?:the )?washington post/, 'wapo'],
    [/^(?:the )?financial times|^ft(?:\.com)?$/, 'ft'],
    [/^cnn/, 'cnn'],
    [/^(?:the )?new york post|^ny ?post/, 'nypost'],
    [/^(?:the )?guardian/, 'guardian'],
    [/^seeking ?alpha/, 'seekingalpha'],
    [/^investing\.com/, 'investing'],
    [/^benzinga/, 'benzinga'],
];

/** 발행처 이름을 매체 하나를 가리키는 키로 정리한다(소문자). */
export function normalizeOutlet(name: string): string {
    const cleaned = name.trim().toLowerCase().replace(/\s+/g, ' ');
    for (const [pattern, family] of OUTLET_FAMILIES) {
        if (pattern.test(cleaned)) return family;
    }
    return cleaned;
}

/** 한 단계 도메인 아래의 2글자 국가 코드 앞에 오는 공공·기관 구분(`co.kr`의 `co`). */
const SECOND_LEVEL_LABELS: ReadonlySet<string> = new Set([
    'co',
    'or',
    'go',
    'ne',
    're',
    'pe',
    'ac',
]);

const IPV4_HOST = /^\d{1,3}(?:\.\d{1,3}){3}$/;

/**
 * 매체가 아니라 중개 플랫폼이라 발행처로 쓰지 않는 도메인. 네이버 시장 뉴스의 원문 주소가 없어 `n.news.naver.com`으로 떨어진
 * 기사를 `naver.com` 한 매체로 세면 서로 다른 매체의 기사가 한 곳으로 합쳐진다. 그런 기사는 발행처를 `Naver News` 그대로 둔다.
 */
const PLATFORM_DOMAINS: ReadonlySet<string> = new Set(['naver.com']);

/** 점으로 이은 소문자 도메인(`press9.kr`). `outletOfArticle`이 호스트를 소문자로 만들므로 대문자가 섞인 `Investing.com`은 이름이다. */
const BARE_DOMAIN = /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/;

/**
 * 사람에게 보일 수 있는 매체 이름인가. 중개 플랫폼 표기(`Naver News`·`네이버 뉴스`), 이름을 몰라 도메인이 남은 값, 빈 문자열은
 * 이름이 아니다. 매체 수를 셀 때는 도메인도 서로 다른 매체라 이 술어를 쓰지 않는다.
 */
export function isNamedOutlet(name: string): boolean {
    const trimmed = name.trim();
    if (
        trimmed === '' ||
        trimmed === NAVER_NEWS_SOURCE_LABEL ||
        trimmed === NAVER_NEWS_DISPLAY_NAME
    )
        return false;
    return !BARE_DOMAIN.test(trimmed);
}

/**
 * 호스트에서 등록 도메인(`news.hankyung.com` → `hankyung.com`, `www.mk.co.kr` → `mk.co.kr`)을 뽑는다. 호스트가 아니거나 IPv4
 * 주소이거나 중개 플랫폼(네이버)이면 `null`.
 */
function registrableDomain(host: string): string | null {
    if (IPV4_HOST.test(host)) return null;
    const labels = host.split('.').filter(label => label !== '');
    if (labels.length < 2) return null;
    const last = labels[labels.length - 1];
    const secondLast = labels[labels.length - 2];
    const keep =
        last.length === 2 && SECOND_LEVEL_LABELS.has(secondLast) ? 3 : 2;
    const domain = labels.slice(-keep).join('.');
    return PLATFORM_DOMAINS.has(domain) ? null : domain;
}

/**
 * 기사의 발행처 이름. FMP 기사는 `source`가 이미 매체 이름이라 그대로다. 네이버 시장 뉴스는 **모든 기사의 `source`가 `Naver News`**라
 * 그대로 쓰면 어떤 묶음이든 매체가 1곳으로 세어져 매체 3곳 게이트(core `minOutlets`)를 영영 못 넘는다. 그래서 원문 주소의
 * 도메인에서 매체를 뽑는다(`KR_OUTLET_NAMES`에 있으면 한국어 이름, 없으면 도메인). 주소를 읽지 못하면 `source`를 둔다.
 */
export function outletOfArticle(source: string, url: string): string {
    if (source !== NAVER_NEWS_SOURCE_LABEL) return source;
    if (!URL.canParse(url)) return source;
    const host = new URL(url).hostname.toLowerCase();
    // 같은 등록 도메인 아래에서 매체가 갈리는 호스트(`biz.chosun.com`은 조선비즈)는 호스트 전체로 먼저 찾는다.
    const hostName = KR_OUTLET_NAMES[host];
    if (hostName !== undefined) return hostName;
    const domain = registrableDomain(host);
    if (domain === null) return source;
    return KR_OUTLET_NAMES[domain] ?? domain;
}

/**
 * 한국어 화면에 보이는 기사 출처 이름. `outletOfArticle`의 매체 이름을 쓰고, 원문 도메인으로도 매체를 못 찾아 그대로 `Naver News`가
 * 남는 기사만 `네이버 뉴스`로 바꾼다. 매체 수를 세는 입력(`outletOfArticle`)과 달리 화면 전용이다.
 */
export function displayOutletOfArticle(source: string, url: string): string {
    const outlet = outletOfArticle(source, url);
    return outlet === NAVER_NEWS_SOURCE_LABEL
        ? NAVER_NEWS_DISPLAY_NAME
        : outlet;
}
