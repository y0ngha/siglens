import { koMessage } from '@/shared/test-utils/koMessage';
import { expect, test } from '../support/fixtures';

/**
 * 신호별 종목 페이지(`/market/signals/*`) — 크롤러 대면 계약.
 *
 * `e2e/setup/seed.ts`가 골든크로스 이력 5행(색인 기준)을 적재하고 데드크로스는 비워 둔다. 봇이 보는 것은
 * 하이드레이션 전 SSR HTML이라 `page.request`(raw HTTP)에 봇 UA를 실어 본다.
 */

const GOOGLEBOT_UA =
    'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';

const LD_JSON_RE = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g;

/**
 * 페이지 최상위 JSON-LD들의 `@type`. 사이트 공통 블록은 `@graph`(최상위 `@type` 없음)라 건너뛴다 —
 * 이 스펙은 신호 페이지가 직접 내는 블록만 본다.
 */
function jsonLdTypes(html: string): string[] {
    return Array.from(html.matchAll(LD_JSON_RE)).flatMap(match => {
        const body = match[1];
        if (body === undefined) throw new Error('빈 JSON-LD 스크립트');
        const data: unknown = JSON.parse(body);
        return typeof data === 'object' && data !== null && '@type' in data
            ? [String(data['@type'])]
            : [];
    });
}

function robotsMeta(html: string): string | null {
    return html.match(/<meta name="robots" content="([^"]*)"/i)?.[1] ?? null;
}

test.describe('market signal hubs (crawler-facing)', () => {
    test.use({ userAgent: GOOGLEBOT_UA });

    test('색인 기준을 채운 신호 페이지는 H1·종목 링크·ItemList를 서버에서 그리고 색인 가능하다', async ({
        page,
    }) => {
        const response = await page.request.get('/market/signals/golden-cross');
        expect(response.status()).toBe(200);
        const html = await response.text();

        expect((html.match(/<h1[\s>]/g) ?? []).length).toBe(1);
        expect(html).toContain('골든크로스 종목');
        expect(html).toContain('href="/AAPL"');
        expect(html).toContain('href="/005930.KS"');
        expect(jsonLdTypes(html)).toEqual(
            expect.arrayContaining(['WebPage', 'BreadcrumbList', 'ItemList'])
        );
        expect(robotsMeta(html) ?? '').not.toContain('noindex');
    });

    test('기록이 모자란 신호 페이지는 빈 안내를 그리고 noindex,follow다', async ({
        page,
    }) => {
        const response = await page.request.get('/market/signals/death-cross');
        expect(response.status()).toBe(200);
        const html = await response.text();

        // 한 시장만 비면 그 시장의 빈 안내, 두 시장이 모두 비면 한 번만 쓰는 빈 안내가 나간다.
        expect(html).toMatch(/아직 없어요|새로 잡힌 종목이 없어요/);
        expect(robotsMeta(html) ?? '').toContain('noindex');
        expect(robotsMeta(html) ?? '').toContain('follow');
        expect(jsonLdTypes(html)).not.toContain('ItemList');
    });

    test('목록에 없는 신호는 404다', async ({ page }) => {
        const response = await page.request.get('/market/signals/cci-cross');
        expect(response.status()).toBe(404);
    });

    test('/market 본문에서 신호 페이지로 가는 링크가 서버 렌더된다', async ({
        page,
    }) => {
        const html = await (await page.request.get('/market')).text();

        expect(html).toContain('href="/market/signals/golden-cross"');
        expect(html).toContain('신호별 종목 모아보기');
    });
});

test.describe('market signal hubs (reader)', () => {
    test.use({ viewport: { width: 390, height: 664 } });

    test('종목 목록이 H1 바로 뒤에 오고, 행 전체가 44px 이상 링크다', async ({
        page,
    }) => {
        await page.goto('/market/signals/golden-cross');
        const row = page
            .getByRole('region', {
                name: koMessage('app.market.signalHub.marketUs'),
            })
            .locator('a[href="/AAPL"]');
        await expect(row).toBeVisible();
        const box = await row.boundingBox();
        expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
        // 수집 범위 안내 문단은 목록 뒤에 있다(문장은 그대로 서버 HTML에 있다).
        const listTop = box?.y ?? 0;
        const introTop =
            (await page.getByText(/매일 장 마감 뒤/).boundingBox())?.y ?? 0;
        expect(introTop).toBeGreaterThan(listTop);
    });

    test('종목에 들어갔다 뒤로 오면 읽던 자리로 돌아온다', async ({ page }) => {
        await page.goto('/market/signals/golden-cross');
        const row = page.locator('main a[href="/005930.KS"]').first();
        // 목록이 첫 화면에 올라와 행이 이미 보이므로 휠 한 번으로는 스크롤이
        // 아직 0일 수 있다. 행이 화면 안에 남는 위치로 직접 내려 두고 기다린다.
        await row.scrollIntoViewIfNeeded();
        await row.evaluate(el => {
            const top = el.getBoundingClientRect().top + window.scrollY;
            window.scrollTo(0, Math.max(120, top - 160));
        });
        await expect
            .poll(() => page.evaluate(() => window.scrollY))
            .toBeGreaterThan(0);
        const before = await page.evaluate(() => window.scrollY);

        await row.click();
        await page.waitForURL(/\/005930\.KS$/);
        await page.goBack();
        await page.waitForURL(/\/market\/signals\/golden-cross$/);

        await expect
            .poll(() => page.evaluate(() => window.scrollY))
            .toBeGreaterThan(before - 80);
    });
});
