import { catalogMessage } from '@/shared/test-utils/koMessage';
import { expectAskAiDestination } from '../support/askAi';
import { test, expect } from '../support/fixtures';
import { seedReturnVisit } from '../support/pwaBanner';

/**
 * 종목 화면 하단 오버레이 우선순위 — 일시·모달 UI > 차트 탭 액션 바 > Ask-AI 링크 > 설치 배너
 * (`globals.css`의 `[data-ask-ai-inline]`·`[data-ask-ai-fab]` 규칙).
 *
 * - 차트 탭(`/AAPL`): Ask-AI 링크는 AI 분석 패널 본문에 인라인으로 있고, 떠 있는 버튼은 숨겨진다.
 * - 다른 종목 탭(`/AAPL/news`): 떠 있는 버튼만 있다.
 * - 모바일(`@webkit`): 액션 바가 있고 떠 있는 버튼도 설치 배너도 보이지 않는다.
 *
 * 숨김은 CSS(`display: none`)라 요소는 DOM에 남는다 — `toBeVisible` 계열로 판정한다. 차트는
 * Suspense 뒤에서 마운트되므로 인라인 링크가 보일 때까지 자동 재시도로 기다린 뒤 숨김을 단언한다
 * (그 전에는 떠 있는 버튼이 아직 보일 수 있다).
 */
const SYMBOL = 'AAPL';
const FLOATING_LINK = '[data-ask-ai-fab]';

test.describe('symbol overlays: 데스크톱', () => {
    test('차트 탭은 패널 안 인라인 링크만 보이고 떠 있는 버튼은 숨겨진다', async ({
        page,
    }) => {
        test.skip(
            test.info().project.name !== 'chromium',
            '데스크톱 패널은 chromium 프로젝트에서만 검증한다'
        );

        await page.goto(`/${SYMBOL}`);

        const panel = page.getByRole('region', { name: 'AI 차트 분석' });
        const inline = panel.getByRole('link', {
            name: /AI에게 묻기/,
        });
        await expect(inline).toBeVisible();
        // 떠 있는 버튼(`symbol-chat.spec.ts`)과 같은 ai 호스트·접두사 없는 `/`. 질문은 보고 있는 봉 주기의 차트를 묻는다.
        await expectAskAiDestination(inline, {
            pathname: '/',
            questionFragment: '1일 차트에서 지금 추세와 지지선, 저항선 알려줘',
        });
        await expect(page.locator(FLOATING_LINK)).toBeHidden();
    });

    test('차트 탭(en)의 인라인 링크는 ai 호스트 /en 경로로 간다', async ({
        page,
    }) => {
        test.skip(
            test.info().project.name !== 'chromium',
            '데스크톱 패널은 chromium 프로젝트에서만 검증한다'
        );

        await page.goto(`/en/${SYMBOL}`);

        const panel = page.getByRole('region', {
            name: catalogMessage('en', 'views.symbol.ChartContent.f69071'),
        });
        const inline = panel.getByRole('link', { name: /Ask AI/ });
        await expect(inline).toBeVisible();
        await expectAskAiDestination(inline, {
            pathname: '/en',
            questionFragment:
                'what are the current trend, support and resistance',
        });
        await expect(page.locator(FLOATING_LINK)).toBeHidden();
    });

    test('다른 종목 탭(news)은 떠 있는 버튼이 보인다', async ({ page }) => {
        test.skip(
            test.info().project.name !== 'chromium',
            '데스크톱 레이아웃은 chromium 프로젝트에서만 검증한다'
        );

        await page.goto(`/${SYMBOL}/news`);

        await expect(page.locator(FLOATING_LINK)).toBeVisible();
        await expect(page.locator('[data-ask-ai-inline]')).toHaveCount(0);
    });
});

test.describe('@webkit symbol overlays: 모바일', () => {
    test('@webkit 차트 탭은 액션 바가 보이고 떠 있는 버튼·설치 배너는 보이지 않는다', async ({
        page,
    }) => {
        test.skip(
            test.info().project.name !== 'webkit',
            '모바일 배치는 webkit(모바일)에서만 검증한다'
        );

        // 첫 방문일에는 배너가 마운트되지 않아 아래 "CSS로 숨겨짐" 단언이 공회전한다(`toBeHidden`은
        // 없는 요소에도 통과). 재방문일로 심어 배너가 DOM에 올라오게 한 뒤 숨김을 본다.
        await seedReturnVisit(page);
        await page.goto(`/${SYMBOL}`);

        // 액션 바는 분석이 있거나 도는 중이고 분석 영역이 아직 화면 아래일 때 뜬다.
        await expect(page.locator('[data-chart-action-bar]')).toBeVisible();
        await expect(page.locator(FLOATING_LINK)).toBeHidden();

        // 분석 영역의 카드. 가격 줄은 모바일에서 차트 위 판정 띠가 보이므로 카드 쪽은 숨는다.
        const card = page.locator('[data-analysis-conclusion]');
        await expect(card.locator('h2')).toHaveText('한눈에 보기');
        await expect(card.locator('dl')).toBeHidden();
        // 지금 줄 + 세 줄. 세 줄은 픽스처 추세가 약세가 아니라는 전제다.
        await expect(card.locator('dl > div')).toHaveCount(4);

        // 첫 입력이 배너의 방아쇠다. 배너는 DOM에 올라오되 CSS로 숨겨진다.
        await page.keyboard.press('Tab');
        const banner = page.locator('[data-testid="pwa-banner-shell"]');
        await expect(banner).toBeAttached();
        await expect(banner).toBeHidden();
    });
});
