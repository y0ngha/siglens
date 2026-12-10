import { koMessage } from '@/shared/test-utils/koMessage';
import { expect, test } from '../support/fixtures';

/**
 * `/market/expectations` — 시장 기대 화면의 크롤러 대면 계약.
 *
 * E2E 환경은 FMP 키도 없고 Redis 최신값·DB 스냅샷도 비어 있어 수집 전 상태다. 그래서 이 스펙은 빈 화면 경로를 본다:
 * 한 문장과 경제 일정 링크, noindex,follow, 제목은 이름만, 한국어가 아닌 주소는 canonical이 한국어 주소다. 값이 있을
 * 때의 구역과 제목 문장은 단위 테스트(`MarketExpectationsPage`, `expectationsSeo`)가 본다. 봇이 보는 것은 하이드레이션
 * 전 SSR HTML이라 `page.request`(raw HTTP)에 봇 UA를 실어 본다.
 */

const GOOGLEBOT_UA =
    'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';

function robotsMeta(html: string): string | null {
    return html.match(/<meta name="robots" content="([^"]*)"/i)?.[1] ?? null;
}

function canonicalHref(html: string): string | null {
    return html.match(/<link rel="canonical" href="([^"]*)"/i)?.[1] ?? null;
}

function titleOf(html: string): string | null {
    return html.match(/<title>([^<]*)<\/title>/i)?.[1] ?? null;
}

test.describe('market expectations (crawler-facing, empty store)', () => {
    test.use({ userAgent: GOOGLEBOT_UA });

    test('값이 없으면 H1과 빈 안내 한 문장, 경제 일정 링크를 서버에서 그린다', async ({
        page,
    }) => {
        const response = await page.request.get('/market/expectations');
        expect(response.status()).toBe(200);
        const html = await response.text();

        expect((html.match(/<h1[\s>]/g) ?? []).length).toBe(1);
        expect(html).toContain(koMessage('views.market-expectations.title'));
        expect(html).toContain(koMessage('views.market-expectations.empty'));
        expect(html).toContain(
            koMessage('views.market-expectations.emptyLink')
        );
        expect(html).toContain('href="/economy"');
        // 값이 없는 화면에는 구역, 자주 묻는 질문, 광고 칸이 없다.
        expect(html).not.toContain('id="market-expectations-rates"');
        expect(html).not.toContain('"@type":"FAQPage"');
    });

    test('값이 없으면 noindex,follow이고 제목은 이름만이다', async ({
        page,
    }) => {
        const response = await page.request.get('/market/expectations');
        const html = await response.text();

        expect(robotsMeta(html) ?? '').toContain('noindex');
        expect(robotsMeta(html) ?? '').toContain('follow');
        expect(titleOf(html)).toBe(
            koMessage('app.market.expectations.titleEmpty')
        );
        expect(html).toContain(
            koMessage('app.market.expectations.description')
        );
        expect(canonicalHref(html)).toMatch(/\/market\/expectations$/);
    });

    test('값이 없으면 WebPage 구조화 데이터를 내지 않는다', async ({
        page,
    }) => {
        const html = await (
            await page.request.get('/market/expectations')
        ).text();

        expect(html).not.toContain('"@type":"WebPage"');
    });

    test('영어 주소는 noindex이고 canonical은 한국어 주소다', async ({
        page,
    }) => {
        const response = await page.request.get('/en/market/expectations');
        expect(response.status()).toBe(200);
        const html = await response.text();

        expect(robotsMeta(html) ?? '').toContain('noindex');
        const canonical = canonicalHref(html) ?? '';
        expect(canonical).toMatch(/\/market\/expectations$/);
        expect(canonical).not.toContain('/en/');
        // 번역본이 아니라 같은 한국어 본문이다.
        expect(html).toContain(koMessage('views.market-expectations.empty'));
    });
});

test.describe('market expectations (reader)', () => {
    test('빈 화면의 링크로 경제 일정 화면에 갈 수 있다', async ({ page }) => {
        await page.goto('/market/expectations');

        await expect(
            page.getByRole('heading', {
                level: 1,
                name: koMessage('views.market-expectations.title'),
            })
        ).toBeVisible();
        await page
            .getByRole('link', {
                name: koMessage('views.market-expectations.emptyLink'),
            })
            .click();

        await expect(page).toHaveURL(/\/economy$/);
    });
});
