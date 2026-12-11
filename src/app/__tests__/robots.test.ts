vi.mock('@/shared/lib/seo', () => ({
    SITE_URL: 'https://siglens.io',
}));

import type { MetadataRoute } from 'next';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { AI_CRAWLER_CRAWL_DELAY_SECONDS } from '@/app/_lib/robotsRules';
import robots from '@/app/robots';

/**
 * `MetadataRoute.Robots['rules']`는 단일 그룹 객체 또는 배열, 두 형태를 모두 허용하는
 * 타입이다(next의 계약). 거의 모든 테스트가 배열로 정규화한 뒤 특정 성격의 그룹(전면
 * 차단, crawl-delay)에 속한 user-agent만 모아 단언하므로, 그 정규화 + 자주 쓰는 조회를
 * 여기 한 곳에 모아 각 it()가 조회 한 줄 + 단언으로 끝나게 한다.
 */
const toRulesArray = (rules: MetadataRoute.Robots['rules']) =>
    Array.isArray(rules) ? rules : [rules];

const toUserAgents = (rule: ReturnType<typeof toRulesArray>[number]) =>
    Array.isArray(rule.userAgent) ? rule.userAgent : [rule.userAgent ?? ''];

// disallow: '/' (전면 차단) 규칙에 묶인 user-agent를 모두 모은다.
const getFullyDisallowedAgents = (result: MetadataRoute.Robots) =>
    toRulesArray(result.rules)
        .filter(rule => rule.disallow === '/')
        .flatMap(toUserAgents);

// crawlDelay가 붙은 규칙에 묶인 user-agent를 모두 모은다.
const getCrawlDelayAgents = (result: MetadataRoute.Robots) =>
    toRulesArray(result.rules)
        .filter(rule => rule.crawlDelay !== undefined)
        .flatMap(toUserAgents);

/** robots `allow`/`disallow`는 문자열 하나, 배열, 또는 없음이다. 빈 문자열도 없음으로 본다. */
function asList(value: string | string[] | undefined): string[] {
    if (Array.isArray(value)) return value;
    return value ? [value] : [];
}

describe('robots', () => {
    it('allows all paths for the default user agent but disallows /api/', () => {
        const result = robots();
        expect(result.rules).toContainEqual(
            expect.objectContaining({
                userAgent: '*',
                allow: ['/', '/api/analysis/stream'],
                disallow: ['/api/'],
            })
        );
    });

    it('disallows parasite SEO crawlers entirely', () => {
        const result = robots();
        expect(result.rules).toContainEqual(
            expect.objectContaining({
                userAgent: expect.arrayContaining([
                    'AhrefsBot',
                    'SemrushBot',
                    'MJ12bot',
                    'DotBot',
                    'BLEXBot',
                    'DataForSeoBot',
                ]),
                disallow: '/',
            })
        );
    });

    /**
     * GoogleOther 계열은 **전면 Disallow 전용 그룹**에 있어야 한다.
     *
     * 회귀 가드: 한동안 crawl-delay 그룹에 묶여 있었는데, Google은 `Crawl-delay`를
     * 무시하므로 그 상태에서는 `Allow: /` + 무제한이 되어 목록에 넣은 이유(origin
     * fetch 절감)가 통째로 무효였다. crawl-delay 그룹으로 되돌아가면 여기서 깨진다.
     */
    it('GoogleOther 비검색 크롤러는 전면 Disallow 그룹에 있다 (crawl-delay 그룹 아님)', () => {
        const result = robots();

        expect(result.rules).toContainEqual({
            userAgent: [
                'GoogleOther',
                'GoogleOther-Image',
                'GoogleOther-Video',
            ],
            disallow: '/',
        });

        // Google은 Crawl-delay를 무시한다 — crawlDelay가 붙은 그룹에 있으면 무제한이 된다.
        const crawlDelayAgents = getCrawlDelayAgents(result);
        for (const bot of [
            'GoogleOther',
            'GoogleOther-Image',
            'GoogleOther-Video',
        ]) {
            expect(crawlDelayAgents).not.toContain(bot);
        }
    });

    /**
     * `Google-Extended`는 반대로 crawl-delay 그룹에 **남아 있어야** 한다.
     * 자체 HTTP user-agent가 없는 control token이라 origin 트래픽이 0이고,
     * 차단하면 Gemini 인용 가시성만 잃는다(검색 색인은 Googlebot 소관이라 무관).
     */
    it('Google-Extended는 전면 차단되지 않는다 (fetch 없는 control token)', () => {
        const result = robots();
        const fullyDisallowed = getFullyDisallowedAgents(result);
        expect(fullyDisallowed).not.toContain('Google-Extended');
    });

    it('never disallows search-critical crawlers (Google 계열 + Yeti/Bingbot/Daumoa)', () => {
        const result = robots();
        // 검색 색인·SC 디버깅에 필수 — GoogleOther/AI-training 계열과 이름이 비슷해 오타 차단
        // 위험이 크다. Google 계열 + 국내외 포털 검색봇(Naver Yeti/Bing/Daum)을 함께 가드한다.
        const criticalSearchBots = [
            'Googlebot',
            'Googlebot-Image',
            'Googlebot-News',
            'Googlebot-Video',
            'Google-InspectionTool',
            // Naver 공식 크롤러 토큰. `NaverBot`은 공식 문서·실제 robots.txt 어디에도
            // 없는 추측성 변형이니 재추가 금지.
            'Yeti',
            'Bingbot',
            'Daumoa',
            'Daum',
            'DuckDuckBot',
            'Yandexbot',
            'Slurp',
            // ⚠️ `Applebot`(검색 색인)과 `Applebot-Extended`(학습 opt-out 토큰)는
            // 다른 봇이다. 후자는 crawl-delay 그룹에 있는데, 오타로 전자가 차단
            // 그룹에 들어가면 Apple 검색·Siri 색인이 날아간다. 이 diff가 두 토큰을
            // 함께 다루므로 가장 위험한 혼동 지점이다.
            'Applebot',
        ];
        const fullyDisallowedAgents = getFullyDisallowedAgents(result);
        // 조건부 if 없이 매 봇을 직접 단언 — vacuous pass(0 assertion 통과)를 방지한다.
        for (const bot of criticalSearchBots) {
            expect(fullyDisallowedAgents).not.toContain(bot);
        }
    });

    /**
     * crawl-delay 그룹은 **인용 가치가 있는 봇 + fetch 없는 usage-control 토큰**만
     * 담는다. 순수 학습 스크레이퍼는 전면 차단 그룹으로 갔고(아래), Google 비검색
     * 크롤러는 Google이 Crawl-delay를 무시해 별도 차단 그룹으로 갔다(위).
     */
    it('AI 검색·인용 봇과 usage-control 토큰만 crawl-delay 그룹에 둔다', () => {
        const result = robots();

        expect(result.rules).toContainEqual({
            userAgent: [
                'GPTBot',
                'OAI-SearchBot',
                'ClaudeBot',
                'Claude-SearchBot',
                'PerplexityBot',
                'ShapBot',
            ],
            allow: ['/', '/api/analysis/stream'],
            disallow: [
                '/api/',
                ...[
                    'signup',
                    'login',
                    'forgot-password',
                    'reset-password',
                    'account',
                    'email-report',
                    'watchlist',
                    'portfolio',
                ].flatMap(page => [
                    `/${page}`,
                    `/en/${page}`,
                    `/ja/${page}`,
                    `/zh/${page}`,
                ]),
            ],
            crawlDelay: AI_CRAWLER_CRAWL_DELAY_SECONDS,
        });
        // 사용 권한 토큰은 자체 fetch가 없어 baseline 그대로다.
        expect(result.rules).toContainEqual({
            userAgent: ['Google-Extended', 'Applebot-Extended'],
            allow: ['/', '/api/analysis/stream'],
            disallow: ['/api/'],
            crawlDelay: AI_CRAWLER_CRAWL_DELAY_SECONDS,
        });
    });

    /**
     * AI 검색 그룹이 막는 페이지는 전부 `noindex`인 유틸리티 페이지여야 한다 — 색인 대상 페이지를
     * 막으면 인용 기회를 잃는다.
     */
    const aiSearchDisallow = (): string[] => {
        const aiGroup = toRulesArray(robots().rules).find(rule =>
            toUserAgents(rule).includes('OAI-SearchBot')
        );
        return [aiGroup?.disallow ?? []].flat();
    };
    const LOCALE_PREFIXED = /^\/(en|ja|zh)\//;
    const blockedPages = aiSearchDisallow().filter(
        rule => rule !== '/api/' && !LOCALE_PREFIXED.test(rule)
    );

    it('AI 검색 그룹은 noindex 유틸리티 페이지를 막는다', () => {
        expect(blockedPages.length).toBeGreaterThan(0);
    });

    it.each(blockedPages)(
        'AI 검색 그룹이 막는 %s는 코드상 noindex(index: false) 페이지다',
        page => {
            const source = readFileSync(
                path.join(process.cwd(), 'src/app/[locale]', page, 'page.tsx'),
                'utf8'
            );
            // 주석을 빼고 본다 — 주석 속 "noindex" 낱말로 통과하지 않게.
            const code = source
                .replace(/\/\*[\s\S]*?\*\//g, '')
                .replace(/\/\/[^\n]*/g, '');
            expect(code).toMatch(/index:\s*false/);
        }
    );

    it('AI 검색 그룹 규칙에는 와일드카드가 없다(`*`는 `/`까지 먹는다)', () => {
        expect(aiSearchDisallow().filter(rule => rule.includes('*'))).toEqual(
            []
        );
    });

    it.each(aiSearchDisallow().filter(rule => LOCALE_PREFIXED.test(rule)))(
        '로케일 접두사 규칙 %s는 기본 로케일 규칙과 짝이 맞다',
        prefixed => {
            expect(aiSearchDisallow()).toContain(
                prefixed.replace(/^\/(en|ja|zh)/, '')
            );
        }
    );

    /**
     * 순수 학습·스크레이핑 크롤러 전면 차단. 이 사이트에 리턴이 없는 부류이고,
     * NYT·Bloomberg·CNBC·네이버뉴스·다이닝코드가 모두 같은 조치를 취한다.
     */
    it('순수 학습·스크레이핑 크롤러를 전면 차단한다', () => {
        const result = robots();
        const fullyDisallowed = getFullyDisallowedAgents(result);

        for (const bot of [
            'CCBot',
            'Bytespider',
            'Amazonbot',
            'Diffbot',
            'ImagesiftBot',
            'omgili',
            'Omgilibot',
            'Meta-ExternalAgent',
            'cohere-ai',
            'cohere-training-data-crawler',
            'anthropic-ai',
            'Claude-Web',
            'Timpibot',
            'Webzio',
            'Webzio-Extended',
            'YouBot',
            'PetalBot',
            'magpie-crawler',
            'Scrapy',
        ]) {
            expect(fullyDisallowed).toContain(bot);
        }
    });

    /**
     * 사용자 트리거 fetcher는 배경 크롤러가 아니라 "사용자가 이 URL을 물어봤다"의
     * 대리자다. 막으면 그 사용자에게 우리 페이지가 안 보이는 것과 같고, crawl-delay를
     * 걸면 사용자 대기 시간에 직접 얹힌다.
     */
    it('사용자 트리거 fetcher는 스로틀·차단 없이 허용한다', () => {
        const result = robots();

        expect(result.rules).toContainEqual({
            userAgent: [
                'ChatGPT-User',
                'Claude-User',
                'Perplexity-User',
                'Meta-ExternalFetcher',
            ],
            allow: ['/', '/api/analysis/stream'],
            disallow: ['/api/'],
        });

        // 전면 차단 그룹에도, crawl-delay 그룹에도 들어가면 안 된다.
        const blockedOrThrottled = [
            ...getFullyDisallowedAgents(result),
            ...getCrawlDelayAgents(result),
        ];
        for (const bot of [
            'ChatGPT-User',
            'Claude-User',
            'Perplexity-User',
            'Meta-ExternalFetcher',
        ]) {
            expect(blockedOrThrottled).not.toContain(bot);
        }
    });

    /**
     * robots.txt는 그룹 배타성 규약이라 한 user-agent가 두 그룹에 등장하면 어떤
     * 그룹이 적용될지 정의되지 않는다. 토큰 목록이 20개 단위로 커지는 중이라
     * 수동 점검에 맡기지 않고 구조 불변식으로 못박는다.
     */
    it('같은 user-agent가 두 그룹에 중복 등장하지 않는다', () => {
        const result = robots();
        const all = toRulesArray(result.rules).flatMap(toUserAgents);
        const seen = new Set<string>();
        const duplicates = all.filter(ua => {
            const key = ua.toLowerCase();
            if (seen.has(key)) return true;
            seen.add(key);
            return false;
        });

        expect(duplicates).toEqual([]);
        // 목록이 비면 위 단언이 공허하게 통과한다.
        expect(all.length).toBeGreaterThan(30);
    });

    it('points sitemap to the correct URL', () => {
        const result = robots();
        expect(result.sitemap).toBe('https://siglens.io/sitemap.xml');
    });

    describe('Googlebot OG/twitter-image crawl budget 회수', () => {
        // 그룹 배열에서 userAgent(string | string[])가 정확히 'Googlebot' 하나뿐인
        // 그룹을 찾는다 — crawl-delay 통합 그룹(GoogleOther 등)과 혼동 방지.
        const findGroupByUserAgent = (
            rules: MetadataRoute.Robots['rules'],
            userAgent: string
        ) =>
            toRulesArray(rules).find(rule =>
                Array.isArray(rule.userAgent)
                    ? rule.userAgent.length === 1 &&
                      rule.userAgent[0] === userAgent
                    : rule.userAgent === userAgent
            );

        it('Googlebot 전용 그룹이 존재하고 OG/twitter-image 경로를 disallow한다', () => {
            const result = robots();
            const googlebotGroup = findGroupByUserAgent(
                result.rules,
                'Googlebot'
            );
            expect(googlebotGroup).toBeDefined();
            expect(googlebotGroup?.disallow).toEqual(
                expect.arrayContaining([
                    '/*/opengraph-image',
                    '/*/twitter-image',
                ])
            );
        });

        it('Googlebot 그룹은 여전히 루트를 allow해 검색 색인을 보존한다', () => {
            const result = robots();
            const googlebotGroup = findGroupByUserAgent(
                result.rules,
                'Googlebot'
            );
            expect(googlebotGroup?.allow).toContain('/');
            // 분석 SSE 라우트 예외 — 막히면 렌더러가 캐시 HIT조차 못 받는다.
            expect(googlebotGroup?.allow).toContain('/api/analysis/stream');
        });

        it('foot-gun guard: Googlebot 그룹이 `*` 그룹의 baseline(allow/disallow)을 그대로 replicate한다 — Googlebot은 `*` 그룹을 상속하지 않으므로 이 parity가 깨지면 향후 `*` 전용 규칙이 Googlebot에는 적용되지 않는다', () => {
            const result = robots();
            const wildcardGroup = findGroupByUserAgent(result.rules, '*');
            const googlebotGroup = findGroupByUserAgent(
                result.rules,
                'Googlebot'
            );
            expect(wildcardGroup).toBeDefined();
            expect(googlebotGroup).toBeDefined();

            // superset 단언이다 — 등호가 아니다. Googlebot 그룹은 뉴스 허브 OG를
            // 되돌리는 Allow를 **더** 갖는다(`HUB_SOCIAL_IMAGE_ALLOW`). parity가
            // 지켜야 하는 방향은 "`*`에 있는 규칙이 Googlebot에도 있다"이므로
            // 포함 관계로 고정한다.
            const wildcardAllow = asList(wildcardGroup?.allow);
            expect(googlebotGroup?.allow).toEqual(
                expect.arrayContaining(wildcardAllow)
            );

            const wildcardDisallow = asList(wildcardGroup?.disallow);
            const googlebotDisallow = asList(googlebotGroup?.disallow);

            for (const rule of wildcardDisallow) {
                expect(googlebotDisallow).toContain(rule);
            }
        });

        /**
         * 허브 OG만 되돌린 규칙(`HUB_SOCIAL_IMAGE_ALLOW`)을 **경로 판정**으로 고정한다.
         *
         * 규칙 문자열만 단언하면 의미를 못 잡는다 — robots.txt의 `*`는 `/`까지 먹어서
         * `/*​/news/opengraph-image` 같은 패턴 하나로 종목 뉴스 탭 OG(400여 심볼 ×
         * 4로케일)가 함께 열린다. 그래서 표준 판정(패턴 일치 중 **가장 긴 것**이 이김)을
         * 그대로 구현해 두 방향을 검사한다: 허브는 열리고 종목은 계속 막힌다.
         */
        const patternToRegExp = (pattern: string) =>
            new RegExp(
                '^' +
                    pattern
                        .split('*')
                        .map(part => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
                        .join('.*')
            );

        const isAllowedForGooglebot = (path: string): boolean => {
            const group = findGroupByUserAgent(robots().rules, 'Googlebot');
            const longestMatch = (patterns: readonly string[]) =>
                patterns
                    .filter(p => patternToRegExp(p).test(path))
                    .reduce((max, p) => Math.max(max, p.length), -1);

            const allow = longestMatch(asList(group?.allow));
            const disallow = longestMatch(asList(group?.disallow));
            // 동률이면 Allow가 이긴다(구글 파서 동작).
            return allow >= disallow;
        };

        it('뉴스 허브 OG/twitter-image는 Googlebot에 허용된다', () => {
            for (const locale of ['ko', 'en', 'ja', 'zh']) {
                expect(
                    isAllowedForGooglebot(`/${locale}/news/opengraph-image`)
                ).toBe(true);
                expect(
                    isAllowedForGooglebot(
                        `/${locale}/news/stock/opengraph-image`
                    )
                ).toBe(true);
                expect(
                    isAllowedForGooglebot(`/${locale}/news/twitter-image`)
                ).toBe(true);
            }
        });

        /**
         * 종목 OG 허용/차단 행렬 — 표준 판정(일치 패턴 중 **가장 긴 것**이 이김)으로 고정한다.
         * 규칙: 색인 탭(차트·뉴스·공포탐욕)의 **ko `opengraph-image`만** 열고, noindex 탭·공유
         * 카드·`twitter-image`·비-ko·접두사 없는 형태는 계속 막는다.
         */
        describe('종목 OG 이미지 허용/차단 행렬 (longest-match)', () => {
            const ALLOWED = [
                // 차트
                '/ko/AAPL/opengraph-image',
                '/ko/005930.KS/opengraph-image',
                '/ko/BTCUSD/opengraph-image',
                // 색인되는 하위 탭
                '/ko/AAPL/news/opengraph-image',
                '/ko/AAPL/fear-greed/opengraph-image',
                '/ko/005930.KS/fear-greed/opengraph-image',
                // 뉴스 허브(기존 규칙 유지)
                '/ko/news/opengraph-image',
                '/ko/news/stock/opengraph-image',
                // 시장 글·주요 이슈(MARKET_SOCIAL_IMAGE_ALLOW)
                '/ko/market/daily/us/2026-12-09/opengraph-image',
                '/ko/market/daily/us/2026-12-09/preopen/opengraph-image',
                '/ko/market/daily/kr/2026-12-11/opengraph-image',
                '/ko/market/daily/kr/2026-12-11/preopen/opengraph-image',
                '/ko/market/issues/us-ppi-2026-11-20261210/opengraph-image',
            ];
            const BLOCKED = [
                // 항상 noindex인 탭 7종 — 더 긴 Disallow가 이긴다
                '/ko/AAPL/overall/opengraph-image',
                '/ko/AAPL/financials/opengraph-image',
                '/ko/AAPL/fundamental/opengraph-image',
                '/ko/AAPL/options/opengraph-image',
                '/ko/AAPL/congress/opengraph-image',
                '/ko/AAPL/flows/opengraph-image',
                '/ko/AAPL/position/opengraph-image',
                // 공유 카드
                '/ko/share/abc123/opengraph-image',
                // twitter-image는 어디서나 차단
                '/ko/AAPL/twitter-image',
                '/ko/AAPL/news/twitter-image',
                '/ko/AAPL/options/twitter-image',
                // 시장 글·이슈 이미지도 비-ko 로케일과 twitter-image는 계속 막는다
                '/en/market/daily/us/2026-12-09/opengraph-image',
                '/en/market/issues/us-ppi-2026-11-20261210/opengraph-image',
                '/ko/market/daily/us/2026-12-09/twitter-image',
                // 비-ko 로케일, 접두사 없는 형태
                '/en/AAPL/opengraph-image',
                '/en/AAPL/news/opengraph-image',
                '/ja/AAPL/opengraph-image',
                '/zh/AAPL/opengraph-image',
                '/AAPL/opengraph-image',
                '/AAPL/news/opengraph-image',
            ];

            it.each(ALLOWED)('허용: %s', path => {
                expect(isAllowedForGooglebot(path)).toBe(true);
            });

            it.each(BLOCKED)('차단: %s', path => {
                expect(isAllowedForGooglebot(path)).toBe(false);
            });

            it('시장 글·이슈 OG는 종목 규칙(`/ko/*/opengraph-image`)과 별개로 더 긴 Allow로 적혀 있다', () => {
                const group = findGroupByUserAgent(robots().rules, 'Googlebot');
                const allow = [group?.allow ?? []].flat();
                expect(allow).toContain('/ko/market/daily/*/opengraph-image');
                expect(allow).toContain('/ko/market/issues/*/opengraph-image');
            });

            it('Allow가 `/ko/*/opengraph-image`로 시작하고 noindex 탭 7종 + 공유 카드의 더 긴 Disallow가 짝으로 있다', () => {
                const group = findGroupByUserAgent(robots().rules, 'Googlebot');
                const allow = [group?.allow ?? []].flat();
                const disallow = [group?.disallow ?? []].flat();
                expect(allow).toContain('/ko/*/opengraph-image');
                for (const tab of [
                    'overall',
                    'financials',
                    'fundamental',
                    'options',
                    'congress',
                    'flows',
                    'position',
                ]) {
                    const pattern = `/ko/*/${tab}/opengraph-image`;
                    expect(disallow).toContain(pattern);
                    // 더 길어야 longest-match에서 Allow를 이긴다.
                    expect(pattern.length).toBeGreaterThan(
                        '/ko/*/opengraph-image'.length
                    );
                }
                expect(disallow).toContain('/ko/share/*/opengraph-image');
                // twitter-image·비-ko 차단 규칙은 그대로 있다.
                expect(disallow).toContain('/*/twitter-image');
                expect(disallow).toContain('/*/opengraph-image');
            });
        });

        it('일반 콘텐츠 경로는 그대로 허용된다', () => {
            expect(isAllowedForGooglebot('/ko/AAPL')).toBe(true);
            expect(isAllowedForGooglebot('/ko/news/stock')).toBe(true);
            expect(isAllowedForGooglebot('/api/analysis/stream')).toBe(true);
            expect(isAllowedForGooglebot('/api/anything-else')).toBe(false);
        });

        it('시장 글(/market/daily)은 허브와 글 모두 허용된다(한국어와 다른 로케일 주소 모두)', () => {
            for (const path of [
                '/market/daily',
                '/market/daily/us/2026-12-09',
                '/en/market/daily/us/2026-12-09',
                '/ja/market/daily',
            ])
                expect(isAllowedForGooglebot(path)).toBe(true);
        });

        it('AI 검색·인용 그룹도 시장 글을 막지 않는다', () => {
            const aiGroup = toRulesArray(robots().rules).find(rule =>
                toUserAgents(rule).includes('OAI-SearchBot')
            );
            const disallow = [aiGroup?.disallow ?? []].flat();
            for (const path of ['/market/daily', '/market/daily/us/2026-12-09'])
                expect(disallow.filter(rule => path.startsWith(rule))).toEqual(
                    []
                );
        });

        it('/developers 문서 페이지는 허용하고 공개 API 문서 파일(/api/v1/*)은 막는다', () => {
            expect(isAllowedForGooglebot('/developers')).toBe(true);
            expect(isAllowedForGooglebot('/en/developers')).toBe(true);
            for (const file of ['openapi.json', 'openapi.yaml', 'skill'])
                expect(isAllowedForGooglebot(`/api/v1/${file}`)).toBe(false);
            expect(isAllowedForGooglebot('/api/v1/tools/get_quote')).toBe(
                false
            );
        });
    });

    /**
     * 인용 가치 있는 봇은 차단하지 않는다 — 이 사이트는 색인 페이지 2천 개대의
     * 성장 단계라 "발견되는 것"이 "긁히지 않는 것"보다 가치가 크다. 무신사·
     * MarketWatch·Investopedia(OpenAI 계층)와 같은 진영.
     */
    it('AI 검색·인용 봇은 전면 차단하지 않는다', () => {
        const result = robots();
        const fullyDisallowed = getFullyDisallowedAgents(result);

        for (const bot of [
            'GPTBot',
            'OAI-SearchBot',
            'ClaudeBot',
            'Claude-SearchBot',
            'PerplexityBot',
            'ShapBot',
        ]) {
            expect(fullyDisallowed).not.toContain(bot);
        }
    });
});
