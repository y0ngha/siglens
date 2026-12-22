import { koMessage } from '@/shared/test-utils/koMessage';
import { ANALYSIS_RENDER_TIMEOUT_MS } from '../support/constants';
import { test, expect } from '../support/fixtures';
import { settlePwaBanner } from '../support/pwaBanner';

/**
 * 모바일 차트 탭(`@webkit`)은 페이지 한 장이 스크롤한다: 판정 띠, 차트, 분석 본문. 분석으로 가는 길은 화면 아래
 * 액션 바이고, 분석 영역이 화면에 닿으면 바가 사라진다.
 */
const SYMBOL = 'AAPL';
const BAR = '[data-chart-action-bar]';

test.describe('@webkit mobile symbol page', () => {
    test.beforeEach(async ({ page }) => {
        test.skip(
            test.info().project.name !== 'webkit',
            '모바일 배치는 webkit(모바일)에서만 검증한다'
        );
        await page.goto(`/${SYMBOL}`);
        // 첫 입력을 미리 소진한다 — 안 그러면 첫 탭이 PWA 배너를 띄워 헤더가 밀린다.
        await settlePwaBanner(page);
    });

    test('@webkit 판정 띠가 보이고, 액션 바 링크로 분석에 닿으면 바가 사라진다', async ({
        page,
    }) => {
        await expect(page.locator('[data-conclusion-strip]')).toBeVisible();
        await expect(page.locator('[data-vaul-drawer]')).toHaveCount(0);

        const bar = page.locator(BAR);
        await expect(bar).toBeVisible({ timeout: ANALYSIS_RENDER_TIMEOUT_MS });
        await bar
            .getByRole('link', {
                name: koMessage('views.symbol.ChartMobileActionBar.open'),
            })
            .tap();

        await expect(
            page.getByRole('region', {
                name: koMessage('views.symbol.ChartContent.f69071'),
            })
        ).toBeInViewport();
        await expect(bar).toHaveCount(0);
    });

    test('@webkit 헤더 종목 검색에 타이핑할 수 있다', async ({ page }) => {
        await page
            .getByRole('banner')
            .getByRole('button', {
                name: koMessage('features.ticker-search.search.placeholder'),
            })
            .tap();

        const search = page.getByRole('searchbox', {
            name: koMessage('features.ticker-search.search.placeholder'),
        });
        await expect(search).toBeFocused();
        await search.fill('TSLA');

        await expect(search).toHaveValue('TSLA');
    });
});
