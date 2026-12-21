import { test, expect } from '../support/fixtures';

/**
 * Dedicated ticker-search spec: proves the three user-visible search outcomes
 * against the production build (E2E_TEST=1) with zero external browser requests
 * (the support/fixtures network guard enforces this).
 *
 * Selector / behavior notes (verified against the real DOM + runtime probe,
 * NOT the unit-test mocks in src/__integration__/recentSearches.test.tsx):
 *
 *   - The ticker input is `role="combobox"` with aria-label "종목 티커 검색"
 *     (features/ticker-search/ui/TickerAutocomplete). It is rendered TWICE on
 *     the home page: once in the layout Header (role="banner", size="sm", no
 *     onSelect) and once in the hero SymbolSearchPanel (size="lg",
 *     onSelect={addSearch}). An unscoped getByRole would be a strict-mode
 *     (2-element) violation, so every combobox lookup is landmark-/region-
 *     scoped.
 *
 *   - RECENT-SEARCH RECORDING is wired ONLY on the hero panel's autocomplete
 *     (`<TickerAutocomplete onSelect={addSearch} />` in SymbolSearchPanel) — the
 *     banner copy has no onSelect, so a banner search does NOT record a recent.
 *     `addSearch` → addRecentSearch persists `{symbol, label}` to localStorage
 *     key `siglens:recent-searches:v2` (the v1 key is read-only migration input;
 *     see recentSearches.ts). Both the Enter-navigate path
 *     and the dropdown-option click path go through useAutocomplete.navigate(),
 *     which fires onSelect before router.push — so a HERO search records the
 *     symbol. The recent chip renders back on `/` as a `<Link>` (role="link",
 *     accessible name = the DISPLAY LABEL, which equals the ticker only when no
 *     company name is known) inside the `#search` hero region, alongside a
 *     "최근 검색" header.
 *
 *   - AUTOCOMPLETE under E2E is fed by a deterministic fixture: searchTickerQuery (GET /api/search)
 *     short-circuits on E2E_TEST=1 and returns an AAPL-family set (AAPL + AAPU/AAPD)
 *     WITHOUT calling FMP, so typing `aapl` populates the role="listbox"
 *     (its id comes from useId, so select by role) and we can exercise the dropdown-click path,
 *     not only Enter-navigate. (The live FMP path needs FMP_API_KEY, which CI
 *     does not have — the fixture keeps this spec hermetic.)
 *
 *   - The seeded AAPL symbol page's visible h1 is `${displayName} 차트 분석`,
 *     where displayName contains "AAPL", so `name: /AAPL/` matches.
 */

const TICKER_COMBOBOX_NAME = '종목 티커 검색';

test.describe('symbol search', () => {
    test('Enter on the banner search navigates to the symbol page', async ({
        page,
    }) => {
        // 홈은 헤더 검색을 숨긴다(히어로 검색이 주인공) — 헤더 검색은 다른 화면에서 본다.
        await page.goto('/methodology');

        const search = page
            .getByRole('banner')
            .getByRole('combobox', { name: TICKER_COMBOBOX_NAME });
        await search.fill('aapl');
        await search.press('Enter');

        await page.waitForURL('**/AAPL');
        await expect(
            page.getByRole('heading', { level: 1, name: /AAPL/ })
        ).toBeVisible();
    });

    test('selecting an autocomplete option navigates to that symbol', async ({
        page,
    }) => {
        await page.goto('/');

        // Scope to the hero search region so the duplicate banner combobox
        // does not trip strict mode.
        const search = page
            .locator('#search')
            .getByRole('combobox', { name: TICKER_COMBOBOX_NAME });
        await search.fill('aapl');

        // The autocomplete dropdown is a role="listbox"; under E2E it returns
        // real matches. Click the exact AAPL option (role="option") — Playwright
        // auto-waits for it to appear, so no arbitrary sleep is needed.
        const aaplOption = page
            .getByRole('option')
            .filter({ hasText: 'AAPL' })
            .first();
        await aaplOption.click();

        await page.waitForURL('**/AAPL');
        await expect(
            page.getByRole('heading', { level: 1, name: /AAPL/ })
        ).toBeVisible();
    });

    test('recent searches persist across navigation', async ({ page }) => {
        await page.goto('/');

        // Search from the HERO panel (the one wired with onSelect={addSearch}),
        // so the search is recorded to localStorage. Enter-navigate goes through
        // navigate() → onSelect(addSearch) before router.push.
        const heroSearch = page
            .locator('#search')
            .getByRole('combobox', { name: TICKER_COMBOBOX_NAME });
        await heroSearch.fill('aapl');
        await heroSearch.press('Enter');
        await page.waitForURL('**/AAPL');

        // Return to home: the recent-search chip must have persisted (proves
        // localStorage survived the navigation away and back). Scope to the
        // hero `#search` region — the home page has another (popular-ticker)
        // AAPL link outside it, so an unscoped lookup would hit two elements.
        await page.goto('/');

        await expect(
            page.locator('#search').getByText('최근 검색')
        ).toBeVisible();

        // 칩 라벨은 티커가 아니라 **회사명**이다. 검색 키로 확정한 경우에도 결과의
        // 표시 이름을 쓰기 때문이다 — 결과를 눌러 고른 경우와 같은 값이라야 같은
        // 종목이 두 가지 이름으로 남지 않는다.
        const recentChip = page
            .locator('#search')
            .getByRole('link', { name: '애플' });
        await expect(recentChip).toBeVisible();
        await expect(recentChip).toHaveAttribute('href', '/AAPL');

        // The chip's remove control is present and correctly labeled, confirming
        // this is the recent-searches UI (not an unrelated AAPL link).
        await expect(
            page.getByRole('button', { name: '애플 (AAPL) 최근 검색에서 제거' })
        ).toBeVisible();
    });
});
