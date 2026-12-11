import { expect, test } from '../support/fixtures';
import {
    MARKET_DAILY_E2E_NARRATIVE,
    MARKET_DAILY_E2E_SESSION_DATE,
    MARKET_DAILY_E2E_TITLE,
} from '../support/marketDailySeed';
import { normalizeReactSsrText } from '../support/ssrText';

/**
 * `/market/daily/us/[date]` 시장 글 — 크롤러 대면 계약(spec §14-2, §14-3).
 *
 * `e2e/setup/seed.ts`가 발행된 장 마감 글 한 건(색인 대상)을 적재한다. 봇이 보는 것은 하이드레이션 전 SSR HTML이라
 * `page.request`(raw HTTP, GET)에 Googlebot UA를 실어 본다. HEAD가 아니라 GET이다.
 */

const GOOGLEBOT_UA =
    'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';

const ARTICLE_PATH = `/market/daily/us/${MARKET_DAILY_E2E_SESSION_DATE}`;

const LD_JSON_RE = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g;

function robotsMeta(html: string): string | null {
    return html.match(/<meta name="robots" content="([^"]*)"/i)?.[1] ?? null;
}

function canonicalHref(html: string): string | null {
    return html.match(/<link rel="canonical" href="([^"]*)"/i)?.[1] ?? null;
}

/** 최상위 `@type`이 `type`인 JSON-LD 블록. 사이트 공통 블록(`@graph`)은 건너뛴다. */
function jsonLdBlock(
    html: string,
    type: string
): Record<string, unknown> | undefined {
    return Array.from(html.matchAll(LD_JSON_RE))
        .map(match => {
            const body = match[1];
            if (body === undefined) throw new Error('빈 JSON-LD 스크립트');
            return JSON.parse(body) as Record<string, unknown>;
        })
        .find(data => data['@type'] === type);
}

test.describe('market daily article (crawler-facing)', () => {
    test.use({ userAgent: GOOGLEBOT_UA });

    test('색인 대상 글은 200이고 robots는 색인 허용, canonical은 글 주소다', async ({
        page,
    }) => {
        const response = await page.request.get(ARTICLE_PATH);
        expect(response.status()).toBe(200);
        const html = await response.text();

        const robots = robotsMeta(html) ?? '';
        expect(robots).toContain('index');
        expect(robots).not.toContain('noindex');
        expect(canonicalHref(html)).toMatch(
            new RegExp(`${ARTICLE_PATH.replaceAll('/', '\\/')}$`)
        );
    });

    test('NewsArticle JSON-LD가 제목과 글 주소를 싣는다', async ({ page }) => {
        const html = await (await page.request.get(ARTICLE_PATH)).text();

        const article = jsonLdBlock(html, 'NewsArticle');

        expect(article).toBeDefined();
        expect(article?.headline).toBe(MARKET_DAILY_E2E_TITLE);
        expect(String(article?.datePublished ?? '')).not.toBe('');
        expect(JSON.stringify(article)).toContain(ARTICLE_PATH);
    });

    test('서술 본문과 요약이 서버 HTML에 있다(하이드레이션 전)', async ({
        page,
    }) => {
        const html = normalizeReactSsrText(
            await (await page.request.get(ARTICLE_PATH)).text()
        );

        expect((html.match(/<h1[\s>]/g) ?? []).length).toBe(1);
        expect(html).toContain(MARKET_DAILY_E2E_TITLE);
        for (const paragraph of MARKET_DAILY_E2E_NARRATIVE.paragraphs)
            expect(html).toContain(paragraph.body);
    });

    test('글이 없는 날짜와 미래 날짜는 404다(빈 화면 200 금지)', async ({
        page,
    }) => {
        const missing = await page.request.get('/market/daily/us/2026-12-08');
        const future = await page.request.get('/market/daily/us/2099-01-01');

        expect([missing.status(), future.status()]).toEqual([404, 404]);
    });
});
