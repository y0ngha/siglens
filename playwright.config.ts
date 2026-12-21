import { defineConfig, devices } from '@playwright/test';
import { AUTH_STORAGE_STATE } from './e2e/support/authUser';

/**
 * Spec routing — three project families, mutually exclusive by file pattern so
 * each spec runs in exactly the right project(s):
 *
 *   setup    → e2e/setup/auth-setup.ts. Logs in through the real /login UI and
 *              writes storageState to .auth/user.json. The `authed` project
 *              depends on it. testDir is overridden to e2e/setup because the
 *              setup file lives outside the specs dir.
 *
 *   authed   → account-*.spec.ts, plus portfolio-holdings.spec.ts,
 *              portfolio-position.spec.ts, and personalized-analysis.spec.ts
 *              (exercise the account-page holdings section + symbol-page
 *              header chip + the member-only "내 위치" position-building
 *              surfaces — the `[symbol]/position` tab and the `/portfolio`
 *              page (the position gauge that used to live on the analysis
 *              page was removed; see PositionBuilding) — + the member-only
 *              "내 평단 기준으로 분석했어요" personalized-analysis badge — all
 *              member-only surfaces). Runs with the seeded user's
 *              storageState so proxy.ts's /account forward-guard is
 *              satisfied. Depends on setup.
 *
 *   chromium → every OTHER spec (Tier 1 + auth-login/signup/reset/oauth), with
 *   / webkit    NO storageState (anonymous). Both testIgnore the account specs
 *              AND the authed-mobile spec so neither ever runs them; the
 *              authed/authed-mobile projects' testMatch conversely excludes
 *              those specs from the anon projects. webkit keeps its @webkit
 *              grep and only runs the iPhone-tagged subset.
 *
 *   authed-mobile → mobile-input-reachability + header-mobile-ai-authed specs only. Mobile viewport
 *              (Pixel 7) + the seeded user's storageState — the ONE project
 *              that opens the chart route on a mobile viewport while logged
 *              in, which is what the member-only holding popover needs
 *              (PortfolioChipMounted only renders for a resolved user).
 *              `authed` alone can't cover this: it's Desktop Chrome, where
 *              MobileAnalysisSheet never mounts (SymbolPageClient.tsx gates
 *              on useIsMobileViewport, `(max-width: 767px)`), so nothing
 *              would exercise the sheet-open input-reachability regression.
 *              Depends on setup, same as authed.
 *
 *   ai       → agent-chat.spec.ts only. Runs against the `ai.localhost:4300`
 *              host (SiglensAI subtree, proxy.ts Host-based rewrite) instead
 *              of `localhost:4300`, so it needs its own baseURL and must be
 *              excluded from chromium/webkit (it would otherwise also match
 *              their "every other spec" testIgnore complement). No
 *              storageState — the spec itself sets up the authed case via
 *              `AUTH_STORAGE_STATE` (main-host cookies don't cross to the ai
 *              host, so the first test exercises the SSO handoff) and the
 *              anonymous case via a fresh context.
 *
 * `globalSetup` (migrate + seed, incl. the auth user) still runs once before
 * all projects, so the user exists before the setup project tries to log in.
 */
const ACCOUNT_SPECS =
    /(account-.*|portfolio-(holdings|position)|personalized-analysis)\.spec\.ts/;

const AGENT_CHAT_SPEC = /agent-chat\.spec\.ts/;

/**
 * 모바일 뷰포트 + 로그인 상태에서만 의미가 있는 스펙. `authed`가 Desktop Chrome
 * 전용이라 모바일에서 차트 라우트에 실제 입력을 시도하는 프로젝트가 아예 없었고,
 * 그 공백에서 "시트 밖 입력이 전부 막히는" P0 결함이 전 스위트를 통과했다.
 */
const AUTHED_MOBILE_SPECS =
    /(mobile-input-reachability|header-mobile-ai-authed)\.spec\.ts/;

export default defineConfig({
    testDir: './e2e/specs',
    globalSetup: './e2e/setup/global-setup.ts',
    fullyParallel: true,
    // 남겨 둔 `test.only`가 CI에서 그 테스트만 돌리고 통과하지 않게 한다(e2e는 필수 게이트다).
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 2 : 0,
    // CI에서는 워커를 1로 직렬화한다. 제약된 러너에서 단일 Next 서버 1개를 여러
    // 워커가 공유하면, DB 쓰기 서버 액션(예: account-api-key 저장)이 Postgres/풀
    // 경합으로 무한 pending("저장 중…")에 빠져 산발적으로 깨진다(관측: 병렬 런에서
    // account-api-key가 15s+ 멈춤, 직렬 런에서는 통과). 속도보다 신뢰성 우선 —
    // 무인 머지 루프를 막는 flake가 더 비싸다. 로컬은 기본 병렬 유지.
    workers: process.env.CI ? 1 : undefined,
    // CI에서는 콜드빌드+제약 러너 지연을 흡수하도록 단언/액션/네비 타임아웃을
    // 넉넉히 잡는다(저렴한 보험). 로컬은 빠른 기본값 유지.
    timeout: process.env.CI ? 60_000 : 30_000,
    expect: { timeout: process.env.CI ? 15_000 : 5_000 },
    reporter: process.env.CI
        ? [['github'], ['html', { open: 'never' }]]
        : 'list',
    use: {
        baseURL: 'http://localhost:4300',
        trace: 'on-first-retry',
        video: 'retain-on-failure',
        screenshot: 'only-on-failure',
        serviceWorkers: 'block',
        actionTimeout: process.env.CI ? 20_000 : 0,
        navigationTimeout: process.env.CI ? 30_000 : 0,
    },
    projects: [
        {
            name: 'setup',
            testDir: './e2e/setup',
            testMatch: /auth-setup\.ts/,
        },
        {
            name: 'authed',
            testMatch: ACCOUNT_SPECS,
            dependencies: ['setup'],
            use: {
                ...devices['Desktop Chrome'],
                storageState: AUTH_STORAGE_STATE,
            },
        },
        {
            name: 'authed-mobile',
            testMatch: AUTHED_MOBILE_SPECS,
            dependencies: ['setup'],
            use: {
                ...devices['Pixel 7'],
                storageState: AUTH_STORAGE_STATE,
            },
        },
        {
            name: 'chromium',
            testIgnore: [ACCOUNT_SPECS, AUTHED_MOBILE_SPECS, AGENT_CHAT_SPEC],
            use: { ...devices['Desktop Chrome'] },
        },
        {
            name: 'webkit',
            grep: /@webkit/,
            testIgnore: [ACCOUNT_SPECS, AUTHED_MOBILE_SPECS, AGENT_CHAT_SPEC],
            use: { ...devices['iPhone 14'] },
        },
        {
            name: 'ai',
            testMatch: AGENT_CHAT_SPEC,
            dependencies: ['setup'],
            use: {
                ...devices['Desktop Chrome'],
                baseURL: 'http://ai.localhost:4300',
            },
        },
    ],
    webServer: {
        // E2E_PREBUILT=1이면 빌드를 건너뛰고 이미 있는 `.next`로 서버만 띄운다.
        // e2e.yml이 Playwright 브라우저 설치와 겹쳐서 같은 명령(`dotenv -e .env.e2e
        // -- yarn build`)으로 미리 빌드한 뒤 이 값을 준다. 로컬(`yarn e2e`)은 값을
        // 주지 않으므로 종전대로 여기서 빌드한다.
        command:
            process.env.E2E_PREBUILT === '1'
                ? "node_modules/.bin/dotenv -e .env.e2e -- sh -c 'yarn start -p 4300'"
                : "node_modules/.bin/dotenv -e .env.e2e -- sh -c 'yarn build && yarn start -p 4300'",
        url: 'http://localhost:4300',
        reuseExistingServer: !process.env.CI,
        // 콜드 `next build`(production 빌드)가 180s를 넘길 수 있어 300s로 상향.
        // webServer.command는 빌드+start를 모두 포함하므로 빌드 시간을 충분히 수용해야 한다.
        timeout: 300_000,
    },
});
