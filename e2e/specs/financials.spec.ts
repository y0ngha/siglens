import { E2E_FORCE_FINANCIALS_ERROR_COOKIE } from '@/shared/api/e2eAnalysisStub';
import { koMessage } from '@/shared/test-utils/koMessage';
import { test, expect } from '../support/fixtures';

/**
 * Financials tab E2E spec — Phase 7 of the financials feature.
 *
 * Architecture notes (verified against the real DOM, not unit-test mocks):
 *
 *   - `/AAPL/financials` is an ISR RSC page. The scorecard and statement tables
 *     are synchronous SSR (no client fetch required): they render from the
 *     `FakeFinancialStatementsProvider` fixture under E2E_TEST=1. No LLM or FMP
 *     network I/O reaches the browser (enforced by the network guard in
 *     `support/fixtures`).
 *
 *   - `FinancialsAiSummary` is a client component (`'use client'`). It calls
 *     `submitFinancialsAnalysisAction` on mount, which under E2E_TEST=1 returns
 *     `e2eCachedFinancials()` (a deterministic fixture) synchronously — no polling,
 *     no animation delay. Unlike the chart-page technical analysis (which has a
 *     ~9s progress animation), the financials AI summary renders immediately after
 *     the cached fixture resolves.
 *
 *   - The period toggle (`연간` / `분기`) switches the snapshot. `분기` lazily
 *     calls `getFinancialsQuarterAction`, which also uses
 *     `FakeFinancialStatementsProvider` under E2E_TEST=1.
 *
 *   - Resilience: `E2E_FORCE_FINANCIALS_ERROR_COOKIE` instructs
 *     `submitFinancialsAnalysisAction` to return `e2eForcedFinancialsError()`
 *     instead of the cached fixture — the hook throws and `FinancialsAiSummaryError`
 *     renders. The scorecard and tables are SSR-independent and always render.
 *
 *   - Overall integration: the analysis.json fixture now populates
 *     `financialsBulletsKo` so the financials bullet section (`BulletSection`) renders on the overall page.
 *     Overall is user-triggered (idle CTA), so we only assert the CTA exists;
 *     after triggering we wait for the cached fixture to render.
 *
 * Fixture anchors:
 *   - Scorecard h2: "재무 종합 점수"
 *   - 4 axis titles: "성장성", "수익성·질", "안정성", "현금창출력"
 *   - Income table h2: "손익계산서" — always present when rows.length > 0
 *   - Balance table h2: "재무상태표"
 *   - Cash flow table h2: "현금흐름표"
 *   - Growth table h2: (GrowthAnalysisSection heading)
 *   - AI summary section h2: "AI 재무제표 분석" (rendered once fixture resolves)
 *   - AI conclusion from fixture: "E2E 고정 분석 결과: 재무제표 종합 결론입니다."
 *   - Period toggle: group label "조회 기간", buttons "연간" / "분기"
 *   - AI error: role="alert" containing the forced error message
 *   - Bot parity (2026-09-27): a bot UA gets the same AI summary fixture as a
 *     human — `skipEnqueueIfMiss` is hardcoded `false`, never UA-derived.
 *   - Overall financials bullets: "E2E 고정 재무 요약: 현금흐름 양호, 부채비율 적정"
 */

/** The financials AI conclusion text from e2e/fixtures/analysis.json */
const FINANCIALS_AI_CONCLUSION =
    'E2E 고정 분석 결과: 재무제표 종합 결론입니다.';

// Balance sheet section heading (from BalanceSheetSection)
const BALANCE_SHEET_HEADING = '재무상태표';

// Cash flow section heading (from CashFlowSection)
const CASH_FLOW_HEADING = '현금흐름표';

/**
 * **사용자에게 보이는 것은 서버가 준 문구가 아니라 `code`를 번역한 문구다.**
 *
 * core는 `fetch_failed`에 항상 `error`를 채우는데 그건 `String(error)` 같은
 * **영어 예외 문자열**이다. 예전에는 그걸 그대로 렌더해서 전 로케일에 원시
 * 예외가 나갔다. 지금은 `useFinancialsAnalysis`가 `code`로 카탈로그 문구를
 * 고르고, 원문은 개발자용으로 `console.error('[fetchFailed]', …)`에만 남긴다.
 *
 * 그래서 이 스펙은 **둘 다** 본다 — 화면의 번역 문구와, 콘솔의 원문.
 * 번역 문구만 보면 "강제 오류가 났다"와 "그냥 조회에 실패했다"를 구분하지
 * 못해 테스트가 힘을 잃는다.
 */
/** 훅이 콘솔에만 남기는 원문 — 강제 오류 경로가 실제로 탔다는 증거. */
const FINANCIALS_FORCED_ERROR_TEXT =
    'E2E 강제 재무제표 분석 실패 (resilience 테스트용)';

/** 화면에 나오는 문구 — `app.api.stream.fetchFailed`. */
const FINANCIALS_FETCH_FAILED_KO = '데이터를 불러오지 못했습니다.';

// 탭 줄의 "기업" 칸(펀더멘털·재무제표 묶음)과 그 페이지들의 칩 라벨 — 카탈로그에서 꺼낸다.
const COMPANY_CELL = koMessage('shared.symbolTab.company');
const FUNDAMENTAL_CHIP = koMessage('shared.symbolTab.fundamental');
const FINANCIALS_CHIP = koMessage('shared.symbolTab.financials');

test.describe('financials: happy path', () => {
    test('page renders h1 and active tab', async ({ page }) => {
        await page.goto('/AAPL/financials');

        // h1 is SSR-emitted by SymbolPageHeading — always present before any JS.
        // h1 = `${displayName} 재무제표` and the E2E AAPL fixture's displayName
        // contains "AAPL" (see smoke/symbol-search specs), so require both tokens —
        // `/재무제표/` alone would match any symbol's page. Robust to displayName
        // formatting ("AAPL", "Apple Inc. (AAPL)", …) since AAPL precedes 재무제표.
        await expect(
            page.getByRole('heading', { level: 1, name: /AAPL.*재무제표/ })
        ).toBeVisible();

        // 줄에서는 재무제표가 "기업" 칸에 묶인다. 칸 링크는 첫 구성원(펀더멘털)으로 가므로 이 페이지에서는
        // `aria-current="true"`(지금 페이지가 속한 칸)이고, 칩 줄의 재무제표 칩이 `page`다.
        const tabNav = page.getByRole('navigation', {
            name: koMessage('views.symbol.SymbolTabs.765f05'),
        });
        const companyCell = tabNav.getByRole('link', {
            name: COMPANY_CELL,
            exact: true,
        });
        await expect(companyCell).toHaveAttribute('aria-current', 'true');
        await expect(companyCell).toHaveAttribute(
            'href',
            /\/AAPL\/fundamental$/
        );
        const chips = page.getByRole('navigation', {
            name: COMPANY_CELL,
            exact: true,
        });
        await expect(
            chips.getByText(FINANCIALS_CHIP, { exact: true })
        ).toHaveAttribute('aria-current', 'page');
        await expect(
            chips.getByRole('link', { name: FUNDAMENTAL_CHIP, exact: true })
        ).toHaveAttribute('href', /\/AAPL\/fundamental$/);
    });

    test('scorecard renders composite gauge and 4 axis cards (SSR)', async ({
        page,
    }) => {
        await page.goto('/AAPL/financials');

        // Scorecard section heading
        await expect(
            page.getByRole('heading', {
                level: 2,
                name: koMessage(
                    'widgets.financials.FinancialsScorecard.b5f196'
                ),
            })
        ).toBeVisible();

        // All 4 axis titles from AxisScoreCard
        await expect(page.getByText('성장성', { exact: true })).toBeVisible();
        await expect(
            page.getByText(
                koMessage('shared.enumLabel.financialsAxis.quality'),
                { exact: true }
            )
        ).toBeVisible();
        await expect(page.getByText('안정성', { exact: true })).toBeVisible();
        await expect(
            page.getByText(
                koMessage('widgets.financials.compositeSummaryAxis.cash'),
                { exact: true }
            )
        ).toBeVisible();
    });

    test('statement sections render income/balance/cashflow tables (SSR Fake data)', async ({
        page,
    }) => {
        await page.goto('/AAPL/financials');

        // Each section heading is an h2 rendered SSR by the statement components.
        // FakeFinancialStatementsProvider returns 2 FY rows, so rows.length > 0
        // and no EmptySectionCard is rendered.
        await expect(
            page.getByRole('heading', {
                level: 2,
                name: koMessage('widgets.financials.section.incomeStatement'),
            })
        ).toBeVisible();
        await expect(
            page.getByRole('heading', {
                level: 2,
                name: BALANCE_SHEET_HEADING,
            })
        ).toBeVisible();
        await expect(
            page.getByRole('heading', { level: 2, name: CASH_FLOW_HEADING })
        ).toBeVisible();

        // Fake income data: revenue row label renders in the table
        await expect(
            page.getByText('매출', { exact: true }).first()
        ).toBeVisible();
    });

    test('AI summary renders the cached fixture conclusion', async ({
        page,
    }) => {
        await page.goto('/AAPL/financials');

        // The AI summary section heading renders once the client hook resolves.
        // Under E2E the cached fixture returns synchronously, so there is no
        // meaningful animation delay — a short timeout is sufficient.
        await expect(
            page.getByRole('heading', {
                level: 2,
                name: koMessage(
                    'widgets.financials.FinancialsAiSummary.26f860'
                ),
            })
        ).toBeVisible({ timeout: 10_000 });

        // The overallConclusionKo from the fixture
        await expect(
            page.getByText(FINANCIALS_AI_CONCLUSION, { exact: false })
        ).toBeVisible({ timeout: 10_000 });
    });

    test('period toggle: switching to 분기 lazily loads quarter data', async ({
        page,
    }) => {
        await page.goto('/AAPL/financials');

        // Annual is the default; the 연간 button is aria-pressed=true.
        const toggleGroup = page.getByRole('group', {
            name: koMessage('widgets.financials.PeriodToggle.1e8c39'),
        });
        const annualBtn = toggleGroup.getByRole('button', {
            name: '연간',
            exact: true,
        });
        const quarterBtn = toggleGroup.getByRole('button', {
            name: '분기',
            exact: true,
        });

        await expect(annualBtn).toHaveAttribute('aria-pressed', 'true');
        await expect(quarterBtn).toHaveAttribute('aria-pressed', 'false');

        // Click 분기 — getFinancialsQuarterAction is called; under E2E_TEST=1
        // FakeFinancialStatementsProvider returns the same fixture rows.
        await quarterBtn.click();

        // After the fetch the 분기 button should become active.
        await expect(quarterBtn).toHaveAttribute('aria-pressed', 'true', {
            timeout: 10_000,
        });
        await expect(annualBtn).toHaveAttribute('aria-pressed', 'false');

        // Income section still renders (Fake data applies to both periods).
        await expect(
            page.getByRole('heading', {
                level: 2,
                name: koMessage('widgets.financials.section.incomeStatement'),
            })
        ).toBeVisible();

        // Switch back to annual — no fetch, immediate swap.
        await annualBtn.click();
        await expect(annualBtn).toHaveAttribute('aria-pressed', 'true');
    });
});

test.describe('financials: resilience', () => {
    test('AI error cookie → error UI shown; scorecard and tables still render', async ({
        page,
        context,
    }) => {
        // Inject the force-error cookie before navigation so the server action
        // returns e2eForcedFinancialsError() on mount.
        await context.addCookies([
            {
                name: E2E_FORCE_FINANCIALS_ERROR_COOKIE,
                value: '1',
                url: 'http://localhost:4300',
            },
        ]);

        // 콘솔은 이동 **전에** 걸어야 첫 렌더의 로그를 놓치지 않는다.
        const consoleErrors: string[] = [];
        page.on('console', msg => {
            if (msg.type() === 'error') consoleErrors.push(msg.text());
        });

        await page.goto('/AAPL/financials');

        // 화면에는 번역된 문구가 나온다(원시 예외가 아니라).
        await expect(
            page.getByRole('alert').filter({
                hasText: FINANCIALS_FETCH_FAILED_KO,
            })
        ).toBeVisible({ timeout: 10_000 });

        // 원문은 개발자용으로 콘솔에 남는다 — 강제 오류가 실제로 났다는 증거.
        await expect
            .poll(
                () =>
                    consoleErrors.some(line =>
                        line.includes(FINANCIALS_FORCED_ERROR_TEXT)
                    ),
                { timeout: 10_000 }
            )
            .toBe(true);

        // 원시 예외 문자열이 화면에 새지 않는다.
        await expect(
            page.getByText(FINANCIALS_FORCED_ERROR_TEXT, { exact: false })
        ).toHaveCount(0);

        // The scorecard (SSR) is independent of the AI — it must still render.
        await expect(
            page.getByRole('heading', {
                level: 2,
                name: koMessage(
                    'widgets.financials.FinancialsScorecard.b5f196'
                ),
            })
        ).toBeVisible();

        // Statement tables (SSR) must still render.
        await expect(
            page.getByRole('heading', {
                level: 2,
                name: koMessage('widgets.financials.section.incomeStatement'),
            })
        ).toBeVisible();

        // Tab navigation is alive (error is isolated to the AI section).
        await expect(
            page.getByRole('navigation', {
                name: koMessage('views.symbol.SymbolTabs.765f05'),
            })
        ).toBeVisible();

        // 다시 시도 button is present in the error section.
        await expect(
            page.getByRole('button', { name: '다시 시도' })
        ).toBeVisible();

        // Clear the error cookie and retry — the action now returns the cached fixture.
        await context.clearCookies({ name: E2E_FORCE_FINANCIALS_ERROR_COOKIE });
        await page.getByRole('button', { name: '다시 시도' }).click();

        // Error UI disappears and the real AI summary renders.
        await expect(
            page.getByText(FINANCIALS_FETCH_FAILED_KO, { exact: false })
        ).toHaveCount(0, { timeout: 10_000 });
        await expect(
            page.getByRole('heading', {
                level: 2,
                name: koMessage(
                    'widgets.financials.FinancialsAiSummary.26f860'
                ),
            })
        ).toBeVisible({ timeout: 10_000 });
    });

    /**
     * 2026-09-27: `runFinancialsAnalysisAction`의 `skipEnqueueIfMiss`는 더 이상
     * `isBot(headers)`에서 나오지 않는다 — 항상 `false`다(route.ts 상단
     * "본문은 UA에 의존하지 않는다" 불변식과 같은 원칙). 봇 UA는 사람과 완전히
     * 같은 캐시 fixture를 받아야 한다. (봇 차단 안내 UI 자체가 삭제됐으므로
     * 그 부재는 더 이상 별도로 검증할 필요가 없다.)
     */
    test('bot UA → same AI summary fixture as a human', async ({ page }) => {
        await page.setExtraHTTPHeaders({
            'User-Agent':
                'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
        });

        await page.goto('/AAPL/financials');

        // Scorecard and tables are SSR — they must be present regardless of bot status.
        await expect(
            page.getByRole('heading', {
                level: 2,
                name: koMessage(
                    'widgets.financials.FinancialsScorecard.b5f196'
                ),
            })
        ).toBeVisible();
        await expect(
            page.getByRole('heading', {
                level: 2,
                name: koMessage('widgets.financials.section.incomeStatement'),
            })
        ).toBeVisible();

        // AI summary must render deterministically for the bot UA too.
        await expect(
            page.getByRole('heading', {
                level: 2,
                name: koMessage(
                    'widgets.financials.FinancialsAiSummary.26f860'
                ),
            })
        ).toBeVisible({ timeout: 10_000 });
        await expect(
            page.getByText(FINANCIALS_AI_CONCLUSION, { exact: false })
        ).toBeVisible();
    });

    test('period toggle failure reverts to annual (SSR data stays visible)', async ({
        page,
    }) => {
        // The quarter fetch failing is hard to inject without a cookie seam:
        // Next.js Server Actions use a Next-Action header (the bundled action ID hash),
        // not a human-readable function name in the POST body, so intercept-by-name
        // is not reliable. Instead we simulate the failure by aborting ALL POST requests
        // to the page after it has loaded — this forces getFinancialsQuarterAction to
        // throw, and useFinancialsPeriod's catch block reverts to 'annual'.
        await page.goto('/AAPL/financials');

        // Wait for the initial page to fully settle: both SSR tables AND the AI
        // summary must render before we install the POST block. This ensures the
        // submitFinancialsAnalysisAction POST has already completed and won't be
        // accidentally aborted by our route override.
        await expect(
            page.getByRole('heading', {
                level: 2,
                name: koMessage(
                    'widgets.financials.FinancialsAiSummary.26f860'
                ),
            })
        ).toBeVisible({ timeout: 10_000 });

        // Block any subsequent POST (server action calls) to simulate network failure.
        // The route is installed after AI summary renders, so only the quarter-fetch
        // POST (triggered by clicking 분기) will be aborted.
        await page.route('**', route => {
            if (route.request().method() === 'POST') {
                return route.abort('failed');
            }
            return route.continue();
        });

        const toggleGroup = page.getByRole('group', {
            name: koMessage('widgets.financials.PeriodToggle.1e8c39'),
        });
        const annualBtn = toggleGroup.getByRole('button', {
            name: '연간',
            exact: true,
        });
        const quarterBtn = toggleGroup.getByRole('button', {
            name: '분기',
            exact: true,
        });

        // Click 분기 — the aborted POST throws, the hook reverts to 'annual'.
        await quarterBtn.click();

        // After revert: 연간 is aria-pressed=true again.
        await expect(annualBtn).toHaveAttribute('aria-pressed', 'true', {
            timeout: 10_000,
        });

        // The annual income section is still visible (SSR data, not wiped by the error).
        await expect(
            page.getByRole('heading', {
                level: 2,
                name: koMessage('widgets.financials.section.incomeStatement'),
            })
        ).toBeVisible();
    });
});

test.describe('financials: overall page integration', () => {
    /**
     * Verifies that the overall page renders and contains the CTA surface.
     *
     * Note: The overall page's CTA button ("AI 종합 분석 받기") is gated on
     * `isCardsReady` from `useWaitForNewsCards`, which waits for at least one
     * enriched news card (sentiment !== null) in the DB. The E2E seed inserts no
     * news rows, so `hasEnrichedNews = false` and `useWaitForNewsCards` starts
     * polling. After MAX_CONSECUTIVE_FAILURES (3 × 3s = ~9s), the hook sets
     * `pollError` and `OverallContent` renders a reload error UI instead of the CTA.
     *
     * Therefore we cannot deterministically click the CTA and wait for
     * the financials bullet section to render in this spec without seeding enriched news.
     * The financials `BulletSection` (재무 분석 section) and `financialsBulletsKo` fixture
     * data are validated at the unit-test level
     * (`OverallContent.test.tsx` / `OverallFactsSummary.test.tsx`). The overall
     * integration test here only proves the page itself boots and the structure
     * that is independent of the news-ready gate renders correctly.
     */
    test('overall page renders h1 and the company cell leads to financials', async ({
        page,
    }) => {
        await page.goto('/AAPL/overall');

        // h1 is SSR — always present regardless of the news-ready gate.
        await expect(
            page.getByRole('heading', {
                level: 1,
                name: /차트와 옵션 시장, 실적, 뉴스 종합 분석/,
            })
        ).toBeVisible({ timeout: 10_000 });

        // 재무제표는 줄의 "기업" 칸에 묶여 있다(레이아웃 탭 줄이라 항상 그려진다). 칸 링크는 첫 구성원인
        // 펀더멘털로 가고, 거기 제목 아래 칩 줄에서 재무제표로 간다.
        const companyCell = page
            .getByRole('navigation', {
                name: koMessage('views.symbol.SymbolTabs.765f05'),
            })
            .getByRole('link', { name: COMPANY_CELL, exact: true });
        await expect(companyCell).toBeVisible();
        await expect(companyCell).toHaveAttribute(
            'href',
            /\/AAPL\/fundamental$/
        );

        // Let hydration and the overall page's mount-time Server Action polls (news-card wait,
        // `useWaitForNewsCards`) finish BEFORE clicking. A poll that Next's action queue holds
        // behind the tab navigation is replayed against the destination URL (`POST /AAPL/financials`),
        // whose action manifest lacks it → 404 `UnrecognizedActionError` → Next bounces back to
        // /AAPL/overall, so `waitForURL` never sees /financials. The next poll tick is 3s away,
        // far beyond the 500ms quiet window `networkidle` needs.
        await page.waitForLoadState('networkidle');

        // 기업 칸을 누르면 펀더멘털 페이지로 간다.
        await companyCell.click();
        await page.waitForURL(/\/AAPL\/fundamental$/);

        // 그 페이지의 칩 줄(이름 "기업")에 주식이면 재무제표 칩이 있고, 누르면 재무제표 페이지로 간다. 위와 같은
        // 이유로 마운트 직후의 Server Action이 이동 뒤 목적지로 재생되지 않게 잠잠해질 때까지 기다린다.
        const financialsChip = page
            .getByRole('navigation', { name: COMPANY_CELL, exact: true })
            .getByRole('link', { name: FINANCIALS_CHIP, exact: true });
        await expect(financialsChip).toBeVisible({ timeout: 10_000 });
        await page.waitForLoadState('networkidle');
        await financialsChip.click();
        await page.waitForURL(/\/AAPL\/financials$/);

        // Confirm the financials page h1 renders after navigation.
        // Require both tokens (see the page-render test above) — `/재무제표/` alone
        // would pass on any symbol's financials page.
        await expect(
            page.getByRole('heading', { level: 1, name: /AAPL.*재무제표/ })
        ).toBeVisible({ timeout: 10_000 });
    });
});
