import { freezeClock } from '../support/clock';
import { test, expect } from '../support/fixtures';
import { settlePwaBanner } from '../support/pwaBanner';

/**
 * `@webkit`-tagged symbol-tabs spec — Task 4 of the E2E Tier 1 plan.
 *
 * Runs on BOTH Playwright projects: chromium (Desktop Chrome, runs every spec)
 * and webkit (iPhone 14 mobile viewport, runs only `@webkit`-tagged specs). So
 * every selector here must be viewport-independent.
 *
 * Selector strategy (verified against the real DOM, NOT the unit-test mocks):
 *
 *   - The 6 tabs live in a layout-level `<nav aria-label="분석 종류">`
 *     (SymbolTabs in SymbolLayoutHeader), rendered on every `/[symbol]/*` page.
 *     Tabs are URL-driven `<Link>`s, NOT a tablist: the active tab carries
 *     `aria-current="page"`. We assert the active state via that attribute,
 *     scoped to the nav landmark.
 *
 *   - Each sibling route (news/fundamental/options/fear-greed/overall) renders
 *     a visible, RSC-emitted `<h1>` via `SymbolPageHeading` BEFORE any
 *     client-side analysis hydration, so it is present in the SSR HTML and is
 *     viewport-independent (no `md:` gating, not inside the desktop analysis
 *     `<aside>` nor the mobile sheet). The chart route (`/[symbol]`) renders an
 *     inline `<h1>{displayName} 차트 분석` in SymbolPageClient's timeframe bar.
 *     These page h1s are the most reliable per-tab content markers because they
 *     do NOT depend on FMP/Yahoo/LLM data (which is faked/short-circuited under
 *     E2E) — they render from the seeded asset row alone.
 *
 *   - We deliberately AVOID asserting the analysis body (which on webkit lives
 *     in the `MobileAnalysisSheet` bottom sheet, not the desktop panel
 *     `role="region"` named "AI 차트 분석" that is hidden below `md`) and FMP/Yahoo-backed
 *     section content (fundamental cards, options metrics) for the navigation
 *     test, since their presence is data-dependent under E2E. The page h1 +
 *     active-tab state are the stable, always-present outcomes.
 */

const TAB_NAV_NAME = '분석 종류';

// 차트 페이지 h1은 SymbolPageClient의 timeframe bar 안에 인라인으로 렌더된다.
const CHART_H1 = /차트 분석/;

// 탭 줄의 여섯 칸과 각 칸이 가는 페이지의 가시 h1(SymbolPageHeading) 텍스트 — page.tsx에서 직접 추출.
// 기업·수급 칸은 첫 구성원(펀더멘털·투자자 수급)으로 간다(`RAIL_ITEMS`).
const TABS = [
    {
        key: 'chart',
        label: '차트',
        path: '/AAPL',
        urlRe: /\/AAPL(\?.*)?$/,
        heading: CHART_H1,
    },
    {
        key: 'overall',
        label: '종합',
        path: '/AAPL/overall',
        urlRe: /\/AAPL\/overall$/,
        heading: /차트와 옵션 시장, 실적, 뉴스 종합 분석/,
    },
    {
        key: 'news',
        label: '뉴스',
        path: '/AAPL/news',
        urlRe: /\/AAPL\/news$/,
        heading: /최신 뉴스와 어닝 일정/,
    },
    {
        key: 'fear-greed',
        // 줄은 짧은 라벨, 페이지 제목은 그대로 "공포 탐욕 지수"다.
        label: '공포 탐욕',
        path: '/AAPL/fear-greed',
        urlRe: /\/AAPL\/fear-greed$/,
        heading: /공포 탐욕 지수: 0~100 점수와 최근 흐름/,
    },
    {
        key: 'company',
        label: '기업',
        path: '/AAPL/fundamental',
        urlRe: /\/AAPL\/fundamental$/,
        heading: /재무지표와 애널리스트 의견/,
    },
    {
        key: 'flowGroup',
        label: '수급',
        path: '/AAPL/flows',
        urlRe: /\/AAPL\/flows$/,
        heading: /기관과 공매도 수급/,
    },
] as const;

// 수급 칸 안의 옵션 페이지 — 줄이 아니라 제목 아래 칩 줄로 간다.
const OPTIONS_URL_RE = /\/AAPL\/options$/;
// 옵션 데이터 유무에 따라 정상 h1("옵션 시장 분석") 또는 빈 상태
// h1("옵션 시장 정보 없음")이 렌더되므로 둘 다 매칭한다.
const OPTIONS_H1 = /옵션 시장 (분석|정보 없음)/;

test.describe('@webkit symbol tabs', () => {
    test('@webkit navigates through all 6 tabs and renders each tab marker', async ({
        page,
    }) => {
        // 6탭 순회(RSC 네비 + 하이드레이션)는 CI 콜드빌드에서 탭당 수 초가 걸릴 수
        // 있어 기본 30s를 넘길 수 있다. 넉넉히 상향한다.
        test.setTimeout(90_000);

        // 모바일(webkit)에서는 MobileAnalysisSheet(vaul Drawer)가 분석 캐시 픽스처
        // 로드 직후 열린다. HISTORICAL: vaul 1.1.2는 modal={false}에도 내부 Radix
        // Dialog에 modal을 넘기지 않는 회귀가 있어(업스트림 이슈 #496), 예전에는
        // Radix가 시트 외부 본문(상단 탭 nav·h1 포함)에 aria-hidden을 부여하고 body에
        // pointer-events:none을 걸었다. `.yarn/patches/vaul-npm-1.1.2-*.patch`가 그
        // passthrough를 복구한 뒤로는(자세한 배경은 MobileAnalysisSheet.tsx 참고)
        // 둘 다 더 이상 일어나지 않는다 — role 쿼리도 모바일에서 정상 동작한다.
        // 아래 URL-직접-이동 + CSS locator 경로는 그 회귀를 우회하려고 남아 있던
        // 것으로, 더 이상 우회가 필요하진 않지만 여전히 유효한 검증 경로라 유지한다:
        //   - 데스크톱(chromium): 실제 탭 링크 클릭 → URL 전환 → aria-current 활성
        //     상태 + h1 마커까지 a11y로 검증(시트가 <aside>라 본문이 inert되지 않음).
        //   - 모바일(webkit): URL 직접 이동으로 각 탭 라우트를 로드하고, 뷰포트
        //     독립 h1 마커를 CSS locator로 검증한다. 클릭/active 상태 커버리지는
        //     데스크톱 실행이 보장.
        const isMobile = test.info().project.name === 'webkit';

        await page.goto('/AAPL');
        // 첫 입력을 미리 소진한다 — webkit(모바일)에서는 첫 탭 링크 클릭이 PWA
        // 배너를 띄워 클릭 도중에 탭 바가 밀린다(`settlePwaBanner` JSDoc).
        await settlePwaBanner(page);

        const tabNav = page.getByRole('navigation', { name: TAB_NAV_NAME });
        if (!isMobile) await expect(tabNav).toBeVisible();

        // 칸 순서 자체를 고정한다 — 아래 순회는 라벨로 링크를 찾아 누르므로 순서가 바뀌어도 통과한다.
        // 종합은 차트 바로 다음이고, 내 위치는 줄에 없다(`RAIL_ITEMS`).
        await expect(tabNav.getByRole('link')).toHaveText(
            ['차트', '종합', '뉴스', '공포 탐욕', '기업', '수급'],
            { timeout: 15_000 }
        );

        for (const tab of TABS) {
            if (isMobile) {
                await page.goto(tab.path);
                await expect(page).toHaveURL(tab.urlRe);
                // CSS locator — role 쿼리도 이제 동작하지만(위 HISTORICAL 노트),
                // 뷰포트 독립 h1 마커 검증에는 이 경로로도 충분해 유지한다.
                await expect(
                    page.locator('h1').filter({ hasText: tab.heading }).first()
                ).toBeVisible({ timeout: 15_000 });
                continue;
            }

            const link = tabNav.getByRole('link', {
                name: tab.label,
                exact: true,
            });
            await link.click();

            // 먼저 네비게이션 커밋을 기다린 뒤 정착된 페이지에서 단언한다.
            await page.waitForURL(tab.urlRe, { timeout: 15_000 });

            // 활성 탭이 aria-current="page"를 갖는다 (URL 기반 활성 상태).
            await expect(
                tabNav.getByRole('link', { name: tab.label, exact: true })
            ).toHaveAttribute('aria-current', 'page', { timeout: 15_000 });

            // 탭별 가시 h1 마커 (RSC SSR, 뷰포트 독립, 데이터 비의존). level=1로 한정.
            await expect(
                page.getByRole('heading', { level: 1, name: tab.heading })
            ).toBeVisible({ timeout: 15_000 });
        }

        // 수급 칸 안의 옵션은 줄이 아니라 제목 아래 칩 줄로 간다. 순회가 끝난 지금 페이지는 수급(`/AAPL/flows`)이다.
        if (isMobile) {
            await page.goto('/AAPL/options');
            await expect(page).toHaveURL(OPTIONS_URL_RE);
            await expect(
                page.locator('h1').filter({ hasText: OPTIONS_H1 }).first()
            ).toBeVisible({ timeout: 15_000 });
            return;
        }
        await page
            .getByRole('navigation', { name: '수급', exact: true })
            .getByRole('link', { name: '옵션', exact: true })
            .click();
        await page.waitForURL(OPTIONS_URL_RE, { timeout: 15_000 });
        // 칸 링크는 첫 구성원(`/AAPL/flows`)으로 가므로 옵션 페이지에서는 `page`가 아니라 `true`다.
        await expect(
            tabNav.getByRole('link', { name: '수급', exact: true })
        ).toHaveAttribute('aria-current', 'true', { timeout: 15_000 });
        await expect(
            page.getByRole('heading', { level: 1, name: OPTIONS_H1 })
        ).toBeVisible({ timeout: 15_000 });
    });

    test('@webkit options page renders options analysis surface', async ({
        page,
    }) => {
        // US 주말(2026-05-30 토요일) 정규장 마감 시점으로 시계를 고정한다.
        // OptionsStaleDataBanner는 (1) !isEtRegularSessionOpen(now) AND
        // (2) OI 스냅샷의 95%+ contract가 OI=0 일 때만 렌더된다. (2)는 E2E에서
        // 옵션 스냅샷 데이터에 의존하므로, 배너 트리거가 보장되지 않으면 옵션
        // 페이지가 정상 렌더(또는 빈 상태)됨을 검증하는 것으로 reduce 한다.
        // freezeClock은 분석 진행 애니메이션을 멈추므로 이 테스트에서는 분석
        // 본문을 기다리지 않고 옵션 표면(stale 배너 OR Max Pain OR 빈 상태)만
        // 검증한다.
        await freezeClock(page, '2026-05-30T20:00:00Z');

        await page.goto('/AAPL/options');

        // 옵션 페이지가 렌더됐음을 보장하는 always-present 마커:
        //   - stale 배너 (role="status", "옵션 미결제약정 데이터가 비어 있어요"), 또는
        //   - 데이터 있는 정상 페이지의 "Max Pain" metric 카드, 또는
        //   - 옵션 시장이 없는 종목의 빈 상태 h1.
        const staleBanner = page.getByRole('status').filter({
            hasText: '옵션 미결제약정 데이터가 비어 있어요',
        });
        const maxPainCard = page.getByText('Max Pain', { exact: true });
        const emptyState = page.getByRole('heading', {
            level: 1,
            name: /옵션 시장 정보 없음/,
        });

        await expect(
            staleBanner.or(maxPainCard).or(emptyState).first()
        ).toBeVisible({ timeout: 15_000 });
    });

    /**
     * 차트 헤더 증자·희석 배지. 가짜 수급 공급자(`FakeInvestorFlowsDataProvider`)의 기본 종목은 오늘 기준 12일 전
     * ATM 424B5를 가진다 — 날짜는 상대값이라 `MM/DD` 형태로만 단언한다. 수집 중 모드 서버는 증자 공시가 비어 배지가 없다.
     */
    test('@webkit chart header shows the dilution badge and links to the flows dilution section', async ({
        page,
    }) => {
        test.skip(
            process.env.E2E_FLOWS_PIPELINE === 'collecting',
            '수집 중 모드에서는 증자 공시가 비어 배지가 없다'
        );
        await page.goto('/AAPL');
        await settlePwaBanner(page);

        const badge = page.getByRole('link', {
            name: /^증자\/희석: 최근 ATM\(시장가 상시 발행\) 공시 \| \d{2}\/\d{2}$/,
        });
        await expect(badge).toBeVisible({ timeout: 15_000 });
        await expect(badge).toHaveAccessibleDescription(
            '최근 SEC 공시 기준이며, 실제 매도 규모는 공시로 알 수 없어요.'
        );

        await badge.click();
        await page.waitForURL(/\/AAPL\/flows#flows-dilution-heading$/, {
            timeout: 15_000,
        });
        await expect(page.locator('#flows-dilution-heading')).toBeVisible({
            timeout: 15_000,
        });
    });
});
