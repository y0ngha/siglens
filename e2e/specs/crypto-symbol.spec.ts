import { koMessage } from '@/shared/test-utils/koMessage';
import { test, expect } from '../support/fixtures';

/**
 * Crypto symbol page E2E coverage — Rec #4 of the crypto post-audit.
 *
 * Why this spec exists:
 * The crypto flow was never covered in E2E (seed.ts did not populate
 * `crypto_assets`), which allowed crypto-specific bugs (Phase 1-2) to
 * ship undetected. This spec adds the minimal coverage to prevent that:
 *   1. /BTCUSD renders (page-level smoke — the most impactful gap).
 *   2. Crypto-specific tab whitelist: after hydration, only chart/news/
 *      fear-greed/overall tabs are visible (equity-only tabs absent).
 *   3. /api/sitemap/crypto returns 200 XML (crawler path).
 *
 * Data dependency: seed.ts now seeds `crypto_assets` (BTCUSD, ETHUSD)
 * so getAssetInfo('BTCUSD') resolves via DB and returns marketProfile:'crypto'.
 *
 * Selector notes (same conventions as symbol-tabs.spec.ts):
 *   - Chart page h1 is rendered by SymbolPageClient inside the timeframe bar.
 *     The heading contains the ticker symbol ("BTCUSD"), so `name: /BTCUSD/`
 *     matches reliably regardless of the display name format.
 *   - The tab nav `<nav aria-label="분석 종류">` is rendered by SymbolTabs
 *     (client component) — it only shows after React hydration, so we
 *     `waitFor` its visibility before asserting tab presence/absence.
 *   - Tab links are `<a role="link">` inside the nav (not a tablist). We
 *     assert absence via `not.toBeVisible()` since invisible (never-mounted)
 *     links count as not visible.
 */

const TAB_NAV_NAME = '분석 종류';
const HYDRATION_TIMEOUT = 20_000; // nav won't appear until React hydrates
const VISIBLE_TIMEOUT_MS = 15_000; // heading/element visible after SSR paint
const TAB_VISIBLE_TIMEOUT_MS = 5_000; // individual tab links after nav is already visible
const NOT_FOUND_TIMEOUT_MS = 10_000; // not-found page heading after navigation

test.describe('crypto symbol page', () => {
    test('smoke: /BTCUSD renders a heading containing the ticker', async ({
        page,
    }) => {
        await page.goto('/BTCUSD');

        // The chart page h1 contains the displayName + "차트 분석".
        // For BTCUSD (seeded as "Bitcoin USD" / "비트코인"), the displayName
        // resolves to a string that always includes "BTCUSD".
        await expect(
            page.getByRole('heading', { level: 1, name: /BTCUSD/ })
        ).toBeVisible({ timeout: VISIBLE_TIMEOUT_MS });
    });

    test('crypto tab whitelist: chart/news/fear-greed/overall tabs present after hydration', async ({
        page,
    }) => {
        await page.goto('/BTCUSD');

        const tabNav = page.getByRole('navigation', { name: TAB_NAV_NAME });

        // Wait for the tab nav to appear (requires React hydration of SymbolTabs).
        await expect(tabNav).toBeVisible({ timeout: HYDRATION_TIMEOUT });

        // Crypto-allowed tabs MUST be present. 줄은 공포 탐욕 지수를 짧은 "공포 탐욕"으로 쓴다.
        for (const label of ['차트', '종합', '뉴스', '공포 탐욕']) {
            await expect(
                tabNav.getByRole('link', { name: label, exact: true })
            ).toBeVisible({ timeout: TAB_VISIBLE_TIMEOUT_MS });
        }

        // The order is part of the contract: 종합 directly after 차트. 내 위치는 줄에 없다(차트 탭의 보유 요약이
        // 그 페이지로 잇는다), 기업·수급 칸은 코인에 구성원이 없어 빠진다.
        await expect(tabNav.getByRole('link')).toHaveText(
            ['차트', '종합', '뉴스', '공포 탐욕'],
            { timeout: TAB_VISIBLE_TIMEOUT_MS }
        );
    });

    test('equity-only tabs absent for crypto: 펀더멘털/재무제표/의회 거래/옵션 not rendered', async ({
        page,
    }) => {
        await page.goto('/BTCUSD');

        const tabNav = page.getByRole('navigation', { name: TAB_NAV_NAME });

        // Wait for hydration so we can be sure the nav is fully rendered.
        await expect(tabNav).toBeVisible({ timeout: HYDRATION_TIMEOUT });

        // Equity-only tabs must NOT be visible (줄의 묶음 이름 기업·수급과 옛 탭 라벨 모두).
        for (const label of [
            '기업',
            '수급',
            '펀더멘털',
            '재무제표',
            '의회 거래',
            '옵션',
        ]) {
            await expect(
                tabNav.getByRole('link', { name: label, exact: true })
            ).not.toBeVisible();
        }
    });

    test('/api/sitemap/crypto returns 200 XML', async ({ page }) => {
        // The crypto sitemap reads from crypto_assets table — if the table is
        // empty the response still 200s (with an empty urlset), so this test
        // validates the route exists and is not broken. With the seeded rows
        // (BTCUSD/ETHUSD) it also exercises the URL-building code path.
        const response = await page.request.get('/api/sitemap/crypto');
        expect(response.status()).toBe(200);
        expect(response.headers()['content-type']).toMatch(/xml/);
    });

    test('equity-only tab URL /BTCUSD/options renders not-found page', async ({
        page,
    }) => {
        // Validates the real isCryptoSymbolStatic → descriptor.tabs seam against
        // the seeded crypto_assets row (BTCUSD). The page body guard calls
        // isTabAllowedForSymbol('BTCUSD', 'options') → false → notFound().
        //
        // 상태는 **404**다. 예전엔 200 + 404 UI(soft 404)였다 — 탭 가용성 `notFound()`가
        // `[symbol]/loading.tsx`·레이아웃 크롬 Suspense 경계 **안쪽**에서 던져져 Next 16.2가
        // 상태를 200으로 남겼다(not-found.spec.ts 참조). 2026-10-05에 그 서버 경계들을
        // 걷어내(`[symbol]` 아래 loading.tsx 0개 — `symbolNoLoadingBoundaries` 가드)
        // 진짜 404가 나간다. 이 단언이 200으로 돌아오면 `[symbol]` 아래 어딘가에 서버
        // Suspense 경계(loading.tsx 또는 명시적 <Suspense>)가 다시 생긴 것이다.
        //
        // Without the seed this route would resolve getAssetInfo as null and call
        // notFound() via a different code path, so seeding BTCUSD is load-bearing
        // for testing the isTabAllowedForSymbol seam specifically.
        const response = await page.goto('/BTCUSD/options');
        expect(response?.status()).toBe(404);

        // The global not-found.tsx renders this heading.
        await expect(
            page.getByRole('heading', {
                name: koMessage('app.home.not-found.6cbd6d'),
            })
        ).toBeVisible({ timeout: NOT_FOUND_TIMEOUT_MS });
    });
});
