import { koMessage } from '@/shared/test-utils/koMessage';
import {
    ANALYSIS_FIXTURE_SUMMARY_PREFIX,
    ANALYSIS_RENDER_TIMEOUT_MS,
} from '../support/constants';
import { test, expect } from '../support/fixtures';
import { signupThrowawayUser } from '../support/signupThrowawayUser';

/**
 * End-to-end validation of the analysis short-circuit infra (Tasks A/B).
 *
 * Under E2E_TEST=1 the submit actions short-circuit to a fixed cached fixture
 * (`e2e/fixtures/analysis.json` via `e2eCachedTechnical()`), so the chart page's
 * AI analysis renders from that fixture with no worker/LLM round-trip and no
 * external browser request (the support/fixtures network guard enforces zero).
 *
 * Render path (verified against the real DOM, not the integration-test mocks):
 *   - The SSR page (`app/[symbol]/page.tsx`) does NOT go through the submit
 *     short-circuit — it calls read-only `peekAnalysisCache`, which misses under
 *     E2E, so `initialAnalysis = FALLBACK_ANALYSIS`. The page always passes
 *     `initialAnalysisFailed={true}`, so on client mount `useAnalysis` auto-runs
 *     the SSE route without a `reanalyze` intent, which under E2E returns
 *     `{ status: 'cached', result: <fixture.technical> }`. `setAnalysisResult`
 *     then swaps `analysis` to the fixture (a fresh object, so
 *     `isFallbackAnalysis` is false) and `ChartContent` renders the real
 *     `AnalysisPanel` branch instead of the `TechnicalFactsSummary` placeholder.
 *   - `AnalysisPanel` hides the `summary` while the progress-finishing animation
 *     runs (`showProgress`/`displayAnalyzing`). That animation uses real
 *     `setTimeout`s (~3.5s hold + 5×1s phase steps + 0.6s tail ≈ 9s), after
 *     which `handleProgressFinished` flips `displayAnalyzing` to false and the
 *     fixture `summary` renders via `MarkdownText`. We therefore assert the
 *     summary with an extended timeout and do NOT freeze the clock (a frozen
 *     clock would stall those timers and the summary would never appear).
 *   - The analysis lives in the desktop `<aside>` (`md:flex`, hidden on mobile);
 *     Desktop Chrome's default 1280px viewport keeps it visible, so we never
 *     need the mobile layout here.
 *
 * Fixture anchors asserted on:
 *   - `fixture.technical.summary` starts with "E2E 고정 분석 결과" — a stable
 *     literal that only appears once the fixture-backed analysis renders.
 */

test.describe('symbol analysis: cached-fixture short-circuit renders', () => {
    test.describe.configure({ timeout: 60_000 });

    test('renders the AI analysis from the cached fixture', async ({
        page,
    }) => {
        await page.goto('/AAPL');

        // The fixture's technical summary text only renders once the cached
        // short-circuit has replaced FALLBACK_ANALYSIS with the fixture and the
        // progress-finishing animation has elapsed — its presence proves the
        // submit short-circuit fired and the deterministic fixture (not a
        // placeholder / real LLM output) drove the render. Scope to the desktop
        // analysis panel (named `<section>` → role="region", "AI 차트 분석") so other
        // copies of the same text never trigger a strict-mode violation.
        await expect(
            page
                .getByRole('region', {
                    name: koMessage('views.symbol.ChartContent.f69071'),
                })
                .getByText(ANALYSIS_FIXTURE_SUMMARY_PREFIX, { exact: false })
        ).toBeVisible({ timeout: ANALYSIS_RENDER_TIMEOUT_MS });
    });

    test('leaves out the sentence with a locked price and says so to a guest', async ({
        page,
    }) => {
        await page.goto('/AAPL');

        const panel = page.getByRole('region', {
            name: koMessage('views.symbol.ChartContent.f69071'),
        });
        await expect(
            panel.getByText(koMessage('widgets.analysis.panel.lockedSentences'))
        ).toBeVisible({ timeout: ANALYSIS_RENDER_TIMEOUT_MS });
        await expect(
            panel.getByText('추세는 중립이며 변동성은 보통입니다.')
        ).toBeVisible();
        await expect(panel.getByText('가까운 지지선은')).toHaveCount(0);
        await expect(panel.getByText('•••')).toHaveCount(0);
    });

    test('shows the "한눈에 보기" card above the panel with its price rows', async ({
        page,
    }) => {
        test.skip(
            test.info().project.name !== 'chromium',
            '데스크톱 패널은 chromium 프로젝트에서만 검증한다'
        );

        await page.goto('/AAPL');

        const panel = page.getByRole('region', {
            name: koMessage('views.symbol.ChartContent.f69071'),
        });
        // 카드는 첫 분석이 도착하기 전(자리만 잡는 로딩 상태)부터 있다.
        const card = panel.getByRole('region', {
            name: koMessage('widgets.analysis.conclusion.title'),
        });
        await expect(card).toBeVisible();
        await expect(
            card.getByRole('heading', {
                level: 2,
                name: koMessage('widgets.analysis.conclusion.title'),
            })
        ).toBeVisible();

        // 픽스처 분석이 렌더된 뒤: 첫 줄이나 "지금" 줄의 배지가 픽스처의 추세(neutral)를 말하고, 행 넷(저항선, 지금, 지지선, 흐름이 깨지는 가격)이 있다.
        // 비회원은 값 칸이 "회원 전용"이거나 가격이라 내용은 단언하지 않고 비어 있지 않음만 본다.
        await expect(
            panel.getByText(ANALYSIS_FIXTURE_SUMMARY_PREFIX, { exact: false })
        ).toBeVisible({ timeout: ANALYSIS_RENDER_TIMEOUT_MS });
        await expect(card).toHaveAttribute('aria-busy', 'false');
        await expect(card.getByText('현재 추세 보합')).toBeVisible();
        // 가격대가 열린 카드의 첫 줄도 "지지선과 저항선 사이예요"라 행 이름은 글자 전체로 찾는다.
        await expect(card.getByText('저항선', { exact: true })).toBeVisible();
        await expect(card.getByText('지지선', { exact: true })).toBeVisible();
        // 픽스처 추세가 약세가 아니어서(보합) 흐름이 깨지는 가격 행이 있다 — 약세면 카드가 이 행을 그리지 않는다.
        await expect(
            card.getByText(
                koMessage('widgets.analysis.conclusion.invalidation')
            )
        ).toBeVisible();
        await expect(card.locator('dl > div > dd')).toHaveText([
            /\S/,
            /\S/,
            /\S/,
            /\S/,
        ]);

        // 카드가 AI 본문(요약)보다 위에 있다.
        const cardBox = await card.boundingBox();
        const summaryBox = await panel
            .getByText(ANALYSIS_FIXTURE_SUMMARY_PREFIX, { exact: false })
            .boundingBox();
        expect(cardBox).not.toBeNull();
        expect(summaryBox).not.toBeNull();
        expect(cardBox?.y ?? Infinity).toBeLessThan(summaryBox?.y ?? -Infinity);
        // 추세는 카드가 이미 알리므로 패널 머리의 배지는 한 번 더 읽히지 않는다.
        await expect(panel.getByText('현재 추세 보합')).toHaveCount(1);
    });

    test('free deep links are canonicalized to daily and intraday controls are disabled', async ({
        page,
    }) => {
        await page.goto('/AAPL?tf=1Hour');

        await page.waitForURL('**/AAPL?tf=1Day');
        // 잠긴 칩은 이름에 "회원 전용"을 붙이고 `aria-disabled`로 잠긴다(눌러도 바뀌지 않고 가입 안내를 연다).
        await expect(
            page.getByRole('button', { name: '5분, 회원 전용', exact: true })
        ).toBeDisabled();
        await expect(
            page.getByRole('button', { name: '1시간, 회원 전용', exact: true })
        ).toBeDisabled();
        // free 분석 패널에는 단일 업셀 카드의 회원가입 CTA 하나만 노출된다.
        await expect(
            page
                .getByRole('region', {
                    name: koMessage('views.symbol.ChartContent.f69071'),
                })
                .getByRole('link', {
                    name: koMessage('widgets.analysis.AnalysisPanel.ecb4cc'),
                })
        ).toBeVisible({ timeout: ANALYSIS_RENDER_TIMEOUT_MS });
    });

    test('new member may retain a direct minute-timeframe URL', async ({
        page,
    }) => {
        await signupThrowawayUser(
            page,
            `e2e-tier-member-${Date.now()}@test.com`,
            'E2eTierMember1!'
        );

        await page.goto('/AAPL?tf=5Min');

        await expect(
            page.getByRole('button', { name: '5분', exact: true })
        ).toBeEnabled();
        await page.waitForURL('**/AAPL?tf=5Min');
        await expect(
            page.getByRole('button', { name: '5분', exact: true })
        ).toHaveAttribute('aria-pressed', 'true');

        // A member's tier resolves to `member`, and core's `MEMBER_INFO_DEPTH`
        // equals `PRO_INFO_DEPTH` (see @y0ngha/siglens-core domain/tier.ts), so
        // `filterAnalysisResult` deterministically returns an empty
        // `lockedInfoDepth` for this tier, so the signup nudge must not render.
        await expect(
            page
                .getByRole('region', {
                    name: koMessage('views.symbol.ChartContent.f69071'),
                })
                .getByRole('link', {
                    name: koMessage('widgets.analysis.AnalysisPanel.ecb4cc'),
                })
        ).not.toBeVisible();
    });
});
