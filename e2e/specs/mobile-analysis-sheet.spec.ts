import { devices, type Locator, type Page } from '@playwright/test';
import { koMessage } from '@/shared/test-utils/koMessage';
import {
    SHEET_HEIGHT_SVH,
    SNAP_FULL,
} from '@/views/symbol/constants/mobileSheet';
import { ANALYSIS_RENDER_TIMEOUT_MS } from '../support/constants';
import { test, expect } from '../support/fixtures';
import { settlePwaBanner } from '../support/pwaBanner';

/**
 * Mobile analysis bottom sheet (`@webkit`) — Tier 3 mobile interaction.
 *
 * The chart route (`/[symbol]`) mounts `MobileAnalysisSheet` (a vaul drawer,
 * always-open / `dismissible={false}`) ONLY on mobile; desktop chromium renders
 * the `<aside>` panel instead. So this is webkit-only and self-skips elsewhere.
 *
 * Snap behavior is covered at two complementary levels: the snap-DECISION
 * logic by the `useMobileAnalysisSheet` unit test (isFullSnap, peek-reopen),
 * and the real vaul drag INTERACTION here — the only place a real touch-drag
 * against the live drawer actually runs. This test:
 *   - asserts the sheet mounts (the vaul drag handle is present), and
 *   - drags the handle upward and asserts the sheet expands (its handle ends
 *     visibly higher on screen than at the collapsed PEEK snap).
 *
 * One more test guards the P0 this file used to miss entirely: with the
 * sheet mounted and open, a guest-reachable input OUTSIDE the sheet (the
 * full-screen search overlay behind the header's magnifier) must still
 * accept typing. Before the vaul patch (see MobileAnalysisSheet.tsx), Radix
 * ran modal and its FocusScope yanked focus back into the sheet on every tap
 * into that field. The member-only holding popover gets the same coverage in
 * the `authed-mobile` project's `mobile-input-reachability.spec.ts`, since it
 * needs a logged-in session this webkit-anon project doesn't have.
 */
const SYMBOL = 'AAPL';
const HANDLE = '[aria-label="AI 분석 패널 크기 조절"]';

// Drag distance: from the PEEK (SNAP_PEEK 0.20) handle, ~400px up on the
// iPhone 14 viewport (844px tall) clears the PEEK→HALF (0.20→0.55) travel
// (~295px) with margin, so vaul settles at HALF/FULL — both well above PEEK.
const DRAG_UP_PX = 400;
// Expansion is asserted by a robust position delta, NOT an exact snap pixel:
// the handle must end at least this much higher than its collapsed PEEK Y.
const MIN_EXPAND_DELTA_PX = 50;
// 손잡이가 멈췄다고 보는 조건: 이 간격의 두 측정에서 이만큼도 움직이지 않는다.
const SETTLE_SAMPLE_MS = 150;
const SETTLE_TOLERANCE_PX = 1;
const SETTLE_TIMEOUT_MS = 5_000;
// PEEK→HALF→FULL은 많아야 두 칸이다. 한 번 더는 드래그가 손잡이를 놓친 경우의 여유다.
const MAX_DRAG_ATTEMPTS = 3;

test.describe('@webkit mobile analysis sheet', () => {
    test('@webkit bottom sheet mounts and drags up to expand', async ({
        page,
    }) => {
        test.skip(
            test.info().project.name !== 'webkit',
            '모바일 분석 시트(MobileAnalysisSheet)는 webkit(모바일)에서만 마운트된다'
        );

        await page.goto(`/${SYMBOL}`);
        // 첫 입력을 미리 소진한다 — 안 그러면 첫 탭·드래그가 PWA 배너를 띄워
        // 제스처 도중에 헤더가 밀린다(`settlePwaBanner` JSDoc).
        await settlePwaBanner(page);

        // The vaul drag handle proves the MobileAnalysisSheet mounted on mobile.
        const handle = page.locator(HANDLE);
        await expect(handle).toBeVisible();

        const collapsed = await handle.boundingBox();
        expect(collapsed).not.toBeNull();

        // Drag the handle upward to snap the sheet to a higher point. We drive
        // it with page.mouse, NOT a touch primitive: vaul is built on Pointer
        // Events, which page.mouse generates (pointerType 'mouse'); vaul's snap
        // logic is position/velocity based and treats them identically to touch.
        // This is also the only practical drag primitive here — page.touchscreen
        // only taps, and CDP Input.dispatchTouchEvent is Chromium-only, so it is
        // unavailable in this webkit-only test. Do NOT "fix" this to touch.
        const cx = collapsed!.x + collapsed!.width / 2;
        const cy = collapsed!.y + collapsed!.height / 2;
        await page.mouse.move(cx, cy);
        await page.mouse.down();
        await page.mouse.move(cx, cy - DRAG_UP_PX, { steps: 12 });
        await page.mouse.up();

        // The sheet expanded: its handle settles visibly higher than at PEEK.
        // toPass retries while the vaul snap animation settles.
        await expect(async () => {
            const expanded = await handle.boundingBox();
            expect(expanded).not.toBeNull();
            expect(expanded!.y).toBeLessThan(
                collapsed!.y - MIN_EXPAND_DELTA_PX
            );
        }).toPass({ timeout: 5_000 });
    });

    test('시트가 열려 있어도 헤더 종목 검색에 타이핑할 수 있다 @webkit', async ({
        page,
    }) => {
        test.skip(
            test.info().project.name !== 'webkit',
            '모바일 분석 시트(MobileAnalysisSheet)는 webkit(모바일)에서만 마운트된다'
        );

        await page.goto(`/${SYMBOL}`);
        // 첫 입력을 미리 소진한다 — 안 그러면 첫 탭·드래그가 PWA 배너를 띄워
        // 제스처 도중에 헤더가 밀린다(`settlePwaBanner` JSDoc).
        await settlePwaBanner(page);
        await expect(page.locator('[data-vaul-drawer]')).toBeVisible();

        // 모바일(`lg` 미만)에서 헤더의 검색 표면은 인라인 입력이 아니라 입력창 모양의
        // 트리거 버튼이다(보이는 문구가 곧 이름) — 탭하면 전체화면 오버레이가 열린다. 지켜야 할
        // 불변식은 그대로다: vaul 시트가 열려 있어도 **시트 밖 입력**이 포커스를 받고 타이핑돼야 한다.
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

/**
 * FULL에서 첫 세로 스와이프가 바로 본문을 스크롤하는지 — 실제 터치 제스처로 고정한다.
 *
 * webkit 프로젝트는 `page.touchscreen`이 탭만 지원해 스와이프를 만들 수 없다. 그래서 이 묶음은
 * chromium 프로젝트에서 모바일 컨텍스트(Pixel 7, 브라우저 종류 제외)를 덧씌우고 CDP
 * `Input.dispatchTouchEvent`로 진짜 터치 스와이프를 보낸다. 브라우저 입력 파이프라인을 거치므로
 * 브라우저 기본 스크롤·touch-action·passive 리스너가 실제와 같이 작동한다.
 *
 * 한계: iOS Safari(WebKit의 UIScrollView 경로)는 재현하지 못한다. 실기기 제보의 iOS 고유 원인은
 * 여기서 증명되지 않는다 — 여기서 고정하는 것은 두 도착 경로 모두에서 첫 스와이프가 스크롤되고,
 * 도착 애니메이션 중에 댄 손길이 시트를 중간 위치에 굳히지 않는다는 것이다.
 *
 * `defaultBrowserType`은 describe 안의 test.use에서 쓸 수 없어(워커를 새로 띄워야 해서) 뺀다.
 */
const { defaultBrowserType: _pixelBrowser, ...PIXEL_7_CONTEXT } =
    devices['Pixel 7'];
const SCROLLER = '[data-testid="mobile-analysis-sheet-scroll"]';
const SWIPE_UP_PX = 300;
const SWIPE_STEPS = 10;
/** 드래그로 FULL에 갈 때 손가락을 끌어 올리는 목표 y(뷰포트 위쪽). */
const FULL_DRAG_TARGET_Y = 20;
// FULL에서 시트 윗변의 뷰포트 비율: vaul 오프셋 `1 − SNAP_FULL`(innerHeight 기준)에 시트 높이
// `97svh`가 남기는 `1 − SHEET_HEIGHT_SVH/100`을 더한 값(에뮬레이션에서는 svh = innerHeight라 약 6%).
// 이 값 자체를 상한으로 쓰면 소수점 오차로 깨지므로 여유를 둔다. 굳은 시트는 이보다 훨씬 아래에 남는다.
const FULL_TOP_RATIO = 1 - SNAP_FULL + (1 - SHEET_HEIGHT_SVH / 100);
const FULL_TOP_TOLERANCE_RATIO = 0.04;
const FULL_TOP_MAX_RATIO = FULL_TOP_RATIO + FULL_TOP_TOLERANCE_RATIO;

async function swipeUpOn(page: Page, selector: string): Promise<void> {
    const box = await page.locator(selector).boundingBox();
    expect(box).not.toBeNull();
    if (box === null) return;
    const viewport = page.viewportSize();
    expect(viewport).not.toBeNull();
    if (viewport === null) return;
    const x = box.x + box.width / 2;
    // 화면에 보이는 영역 안에서 시작한다 — 시트가 아직 올라오는 중이면 box 아래쪽이 화면 밖이다.
    const startY = Math.min(box.y + box.height - 40, viewport.height - 40);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x, y: startY }],
    });
    for (let i = 1; i <= SWIPE_STEPS; i++) {
        await cdp.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: [{ x, y: startY - (SWIPE_UP_PX * i) / SWIPE_STEPS }],
        });
    }
    await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
    });
    await cdp.detach();
}

async function scrollTopOf(page: Page): Promise<number> {
    return page.locator(SCROLLER).evaluate(el => el.scrollTop);
}

/** 본문이 실제로 넘칠 만큼 차야 "스크롤됐다"가 공허하지 않다(고정 분석 픽스처가 렌더된 뒤). */
async function waitForOverflowingContent(page: Page): Promise<void> {
    await expect(async () => {
        const overflow = await page
            .locator(SCROLLER)
            .evaluate(el => el.scrollHeight - el.clientHeight);
        expect(overflow).toBeGreaterThan(SWIPE_UP_PX);
    }).toPass({ timeout: ANALYSIS_RENDER_TIMEOUT_MS });
}

/**
 * 요소가 150ms 간격의 두 측정에서 1px 넘게 움직이지 않을 때까지 기다렸다가 그 자리를 돌려준다. 시트는
 * 열리는 transition 중에도 보이고 `boundingBox()`가 값을 주므로, "보인다"만으로는 자리가 정해진 게 아니다.
 */
async function settledBox(
    locator: Locator
): Promise<{ x: number; y: number; width: number; height: number }> {
    let settled = { x: 0, y: 0, width: 0, height: 0 };
    await expect(async () => {
        const before = await locator.boundingBox();
        await locator.page().waitForTimeout(SETTLE_SAMPLE_MS);
        const after = await locator.boundingBox();
        expect(before).not.toBeNull();
        expect(after).not.toBeNull();
        if (before === null || after === null) return;
        expect(Math.abs(after.y - before.y)).toBeLessThan(SETTLE_TOLERANCE_PX);
        settled = after;
    }).toPass({ timeout: SETTLE_TIMEOUT_MS });
    return settled;
}

async function expectSheetSettledAtFull(page: Page): Promise<void> {
    const viewport = page.viewportSize();
    expect(viewport).not.toBeNull();
    if (viewport === null) return;
    await expect(async () => {
        const box = await page.locator('[data-vaul-drawer]').boundingBox();
        expect(box).not.toBeNull();
        if (box === null) return;
        expect(box.y).toBeLessThan(viewport.height * FULL_TOP_MAX_RATIO);
    }).toPass({ timeout: 5_000 });
}

test.describe('mobile analysis sheet: first swipe at FULL scrolls (chromium touch)', () => {
    test.use(PIXEL_7_CONTEXT);
    test.describe.configure({ timeout: 60_000 });

    test.beforeEach(async ({ page }) => {
        test.skip(
            test.info().project.name !== 'chromium',
            'CDP 터치 스와이프는 chromium에서만 보낼 수 있다'
        );
        await page.goto(`/${SYMBOL}`);
        // 첫 입력을 미리 소진한다 — 안 그러면 첫 탭·드래그가 PWA 배너를 띄워
        // 제스처 도중에 헤더와 시트가 밀린다(`settlePwaBanner` JSDoc).
        await settlePwaBanner(page);
        await expect(page.locator(HANDLE)).toBeVisible();
        await waitForOverflowingContent(page);
    });

    // h1 줄의 버튼은 띠가 44px보다 얇을 때만 보여서(`usePeekBandTooThin`) 띠의 요약 바로 연다 — 같은 FULL 스냅이다.
    test('"분석 전체 보기"로 FULL에 가자마자 첫 스와이프가 본문을 스크롤한다', async ({
        page,
    }) => {
        await page.locator('[data-vaul-drawer] [data-analysis-peek]').click();
        // 기다리지 않는다 — vaul 스냅 애니메이션(0.5s) 도중에 손을 대는 경우가 핵심이다.
        await swipeUpOn(page, SCROLLER);

        await expect.poll(() => scrollTopOf(page)).toBeGreaterThan(0);
        // 도착 애니메이션 중의 터치가 시트를 중간 위치에 굳히면 여기서 실패한다.
        await expectSheetSettledAtFull(page);
    });

    test('PEEK 요약 바("분석 전체 보기")를 누르면 시트가 FULL로 열리고 바는 숨는다', async ({
        page,
    }) => {
        const peekBar = page.locator('[data-vaul-drawer] [data-analysis-peek]');
        await expect(peekBar).toContainText('분석 전체 보기');
        await peekBar.click();

        await expectSheetSettledAtFull(page);
        // 펼친 시트에는 같은 내용의 "한눈에 보기" 카드가 맨 위에 있어 바는 숨는다.
        await expect(peekBar).toBeHidden();
        await swipeUpOn(page, SCROLLER);
        await expect.poll(() => scrollTopOf(page)).toBeGreaterThan(0);
    });

    test('드래그로 FULL에 도착한 뒤 첫 스와이프가 본문을 스크롤한다', async ({
        page,
    }) => {
        const handle = page.locator(HANDLE);
        const viewport = page.viewportSize();
        expect(viewport).not.toBeNull();
        if (viewport === null) return;
        // 한 번의 드래그가 몇 칸을 오르는지는 vaul이 놓는 순간 정한다: 빠르고 짧으면 한 칸(snapToSequentialPoint),
        // 길면(`innerHeight`의 40% 넘게) 가장 가까운 스냅이라 PEEK에서 곧장 FULL까지 간다. 그래서 횟수를
        // 고정하지 않고 FULL에 닿을 때까지 끈다.
        for (let attempt = 0; attempt < MAX_DRAG_ATTEMPTS; attempt++) {
            // 시트가 열리는 슬라이드 중에 잰 좌표로 누르면 손잡이를 놓친다(CI 실측: 쥔 자리가 멈춘 손잡이보다
            // 20~25px 아래). 손잡이가 멈춘 뒤의 자리를 쓴다.
            const box = await settledBox(handle);
            if (box.y < viewport.height * FULL_TOP_MAX_RATIO) break;
            const cx = box.x + box.width / 2;
            const cy = box.y + box.height / 2;
            await page.mouse.move(cx, cy);
            await page.mouse.down();
            // 화면 위쪽 끝까지 끈다.
            await page.mouse.move(cx, FULL_DRAG_TARGET_Y, { steps: 12 });
            await page.mouse.up();
            // 다음 드래그 전에 시트가 올라가 멈출 때까지 기다린다. `getAnimations()`가 0인지만
            // 보면 mouseup 직후 transition이 시작되기 전에 통과해, 다음 드래그가 움직이는 시트를 잡는다.
            await expect(async () => {
                const raised = await settledBox(handle);
                expect(raised.y).toBeLessThan(cy - MIN_EXPAND_DELTA_PX);
            }).toPass({ timeout: SETTLE_TIMEOUT_MS });
        }
        await expect(page.locator(SCROLLER)).toHaveCSS('overflow-y', 'auto');
        await expectSheetSettledAtFull(page);

        await swipeUpOn(page, SCROLLER);

        await expect.poll(() => scrollTopOf(page)).toBeGreaterThan(0);
        await expectSheetSettledAtFull(page);
    });
});
