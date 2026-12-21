import type { Page } from '@playwright/test';
import { koMessage } from '@/shared/test-utils/koMessage';
import { HEADER_SEARCH_MIN_WIDTH_PX } from '../support/constants';
import { test, expect } from '../support/fixtures';
import { settlePwaBanner } from '../support/pwaBanner';

/**
 * Mobile nav drawer (`@webkit`) — HeaderMobileMenu hydration + interaction guard.
 *
 * `HeaderMobileMenu` is a `'use client'` component rendered inside `lg:hidden`,
 * so it appears below lg (< 1024px) — the breakpoint moved up from `md` when the
 * nav labels grew a market prefix ("미국 시장 분석" 등) and started wrapping inside
 * the fixed 56px header row. It must stay paired with `Header.tsx`'s
 * `hidden lg:flex` (see `widgets/layout/__tests__/navBreakpointPairing.dom-fast.test.tsx`).
 * The webkit project uses
 * `devices['iPhone 14']` (~390px), so the hamburger renders there.
 *
 * The tests act as a hydration guard: a dead / un-hydrated button leaves the
 * drawer `inert` permanently and the trigger label never flips to "메뉴 닫기".
 * A real click that opens the drawer proves React hydration ran successfully
 * on the client.
 *
 * The drawer is always in the DOM (SSR: crawlers see the nav links), but:
 *   - Closed: `inert` + `translate-x-full` → out of the tab order and AT, off-screen.
 *   - Open:   `inert` removed + `translate-x-0` → focusable, on-screen.
 *
 * Closed-state assertions use the raw `[role="dialog"]` locator and assert the
 * `inert` attribute so the check is independent of CSS geometry.
 */

/** 헤더 줄 AI 링크의 이름(아이콘 쪽만 `aria-label`로 갖는다). */
const AI_ASK_LABEL = koMessage('widgets.layout.HeaderNav.askAi');

/** Raw locator for the drawer — works regardless of the inert state. */
const drawerSelector = '[role="dialog"][aria-label="메뉴"]';

test.describe('@webkit 모바일 햄버거 내비게이션', () => {
    /**
     * 1. 햄버거 클릭 시 드로어가 실제로 열린다.
     *
     * Proves hydration ran: a static (un-hydrated) button cannot toggle state,
     * so the drawer stays `inert` and the label never flips.
     */
    test('@webkit 햄버거 클릭 시 드로어가 실제로 열린다', async ({ page }) => {
        test.skip(
            test.info().project.name !== 'webkit',
            '모바일 햄버거 메뉴는 webkit(모바일) 프로젝트에서만 실행된다'
        );

        await page.goto('/');
        await settlePwaBanner(page);

        const trigger = page.getByRole('button', {
            name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
        });
        await expect(trigger).toBeVisible();
        await expect(trigger).toHaveAttribute('aria-expanded', 'false');

        await trigger.click();

        const drawer = page.getByRole('dialog', { name: '메뉴' });
        await expect(drawer).toBeVisible();
        await expect(drawer).not.toHaveAttribute('inert');

        const closeLabel = page.getByRole('button', {
            name: koMessage('widgets.layout.HeaderMobileMenu.923b26'),
        });
        await expect(closeLabel).toBeVisible();
        await expect(closeLabel).toHaveAttribute('aria-expanded', 'true');

        // 드로어는 시장, 신호 종목, 가이드, 내 종목과 AI에게 묻기만 건다. 지역별 링크 묶음은
        // 없다(시장 화면 위의 구역 줄이 맡는다).
        await expect(
            drawer.getByRole('link', {
                name: koMessage('widgets.layout.HeaderNav.market'),
                exact: true,
            })
        ).toHaveAttribute('href', '/market');
        await expect(drawer.getByRole('group')).toHaveCount(0);
    });

    /**
     * 2. 햄버거를 다시 누르면 닫힌다 (toggle).
     */
    test('@webkit 햄버거를 다시 누르면 닫힌다 (toggle)', async ({ page }) => {
        test.skip(
            test.info().project.name !== 'webkit',
            '모바일 햄버거 메뉴는 webkit(모바일) 프로젝트에서만 실행된다'
        );

        await page.goto('/');
        await settlePwaBanner(page);

        await page
            .getByRole('button', {
                name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
            })
            .click();
        await expect(page.getByRole('dialog', { name: '메뉴' })).toBeVisible();

        // 열린 상태에서 트리거는 전체화면 백드롭(z-40)에 덮여 포인터 hit-test로는
        // 닿지 않는다(스크린리더 가상 커서·키보드 활성화 경로). dispatchEvent로
        // 실제 click 이벤트를 발생시켜 toggle 핸들러가 hydration 후 닫는지 검증한다.
        await page
            .getByRole('button', {
                name: koMessage('widgets.layout.HeaderMobileMenu.923b26'),
            })
            .dispatchEvent('click');

        await expect(page.locator(drawerSelector)).toHaveAttribute('inert');
    });

    /**
     * 3. Escape로 닫히고 포커스가 트리거로 복귀한다.
     */
    test('@webkit Escape로 닫히고 포커스가 트리거로 복귀', async ({ page }) => {
        test.skip(
            test.info().project.name !== 'webkit',
            '모바일 햄버거 메뉴는 webkit(모바일) 프로젝트에서만 실행된다'
        );

        await page.goto('/');
        await settlePwaBanner(page);

        await page
            .getByRole('button', {
                name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
            })
            .click();
        await expect(page.getByRole('dialog', { name: '메뉴' })).toBeVisible();

        await page.keyboard.press('Escape');

        await expect(page.locator(drawerSelector)).toHaveAttribute('inert');

        // `useMobileDrawer`의 close 콜백이 triggerRef.current?.focus()를 호출하므로
        // 포커스가 햄버거 트리거로 복귀한다.
        const trigger = page.getByRole('button', {
            name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
        });
        await expect(trigger).toBeFocused();
    });

    /**
     * 4. 드로어 링크 클릭 시 닫히고 해당 URL로 이동한다.
     */
    test('@webkit 드로어 링크 클릭 시 닫히고 이동', async ({ page }) => {
        test.skip(
            test.info().project.name !== 'webkit',
            '모바일 햄버거 메뉴는 webkit(모바일) 프로젝트에서만 실행된다'
        );

        await page.goto('/');
        await settlePwaBanner(page);

        await page
            .getByRole('button', {
                name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
            })
            .click();
        const drawer = page.getByRole('dialog', { name: '메뉴' });
        await expect(drawer).toBeVisible();

        // Link의 onClick={close} 핸들러가 탐색 전에 드로어를 닫는다.
        await drawer
            .getByRole('link', {
                name: koMessage('widgets.layout.HeaderNav.guideLink'),
                exact: true,
            })
            .click();

        await page.waitForURL('**/guide');

        // 이동 후 드로어가 닫혀 있어야 한다.
        await expect(page.locator(drawerSelector)).toHaveAttribute('inert');
    });

    /**
     * 5. 백드롭 클릭 / X 버튼으로 닫힌다.
     */
    test('@webkit 백드롭/X로 닫힌다', async ({ page }) => {
        test.skip(
            test.info().project.name !== 'webkit',
            '모바일 햄버거 메뉴는 webkit(모바일) 프로젝트에서만 실행된다'
        );

        await page.goto('/');
        await settlePwaBanner(page);

        // (a) 백드롭 클릭으로 닫기.
        await page
            .getByRole('button', {
                name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
            })
            .click();
        await expect(page.getByRole('dialog', { name: '메뉴' })).toBeVisible();

        // 백드롭(z-40)은 전체화면이지만 webkit 스택킹 컨텍스트상 포인터 hit-test가
        // 불안정하다(드로어/페이지 섹션이 가로채임). dispatchEvent로 백드롭의 onClick
        // 핸들러를 직접 발생시켜 닫힘을 검증한다(hydration된 핸들러만 동작).
        await page
            .locator('[data-testid="mobile-nav-backdrop"]')
            .dispatchEvent('click');

        await expect(page.locator(drawerSelector)).toHaveAttribute('inert');

        // (b) X 버튼('메뉴 패널 닫기')으로 닫기.
        await page
            .getByRole('button', {
                name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
            })
            .click();
        await expect(page.getByRole('dialog', { name: '메뉴' })).toBeVisible();

        await page
            .getByRole('button', {
                name: koMessage('widgets.layout.HeaderMobileMenu.d28d27'),
            })
            .click();

        await expect(page.locator(drawerSelector)).toHaveAttribute('inert');
    });

    /**
     * 6. 드로어 열림 시 페이지 스크롤 잠금.
     *
     * `useBodyScrollLock`이 isOpen=true일 때 `<html>`에 `overflow: hidden`을 건다. 메인 호스트의
     * `<html>`은 `overflow-x-hidden`이라 `<body>`를 잠그면 뷰포트에 닿지 않는다 — 뷰포트를 정하는
     * `<html>`의 계산값을 본다.
     */
    test('@webkit 드로어 열림 시 페이지 스크롤 잠금', async ({ page }) => {
        test.skip(
            test.info().project.name !== 'webkit',
            '모바일 햄버거 메뉴는 webkit(모바일) 프로젝트에서만 실행된다'
        );

        await page.goto('/');
        await settlePwaBanner(page);

        await page
            .getByRole('button', {
                name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
            })
            .click();
        await expect(page.getByRole('dialog', { name: '메뉴' })).toBeVisible();

        // useEffect가 반영될 때까지 재시도한다.
        await expect
            .poll(
                () =>
                    page.evaluate(
                        () =>
                            getComputedStyle(document.documentElement).overflowY
                    ),
                { timeout: 5_000 }
            )
            .toBe('hidden');
    });

    /**
     * 7. 좁은 폰 폭에서 햄버거가 화면 안에 온전히 서고, 검색 버튼이 남는 폭을 받는다.
     *
     * 헤더 한 줄에 44px 아이콘이 여섯 개 서면서 360~390px 폰에서 맨 끝의 햄버거가 화면 밖으로
     * 잘렸다(운영 실측: 360px에서 x=348~392). `toBeVisible()`은 일부만 보여도 통과하므로 위
     * 테스트들은 이걸 못 잡는다 — 버튼 상자가 뷰포트 안에 다 들어오는지, 문서에 가로 스크롤이
     * 없는지를 직접 잰다. 헤더에 아이콘을 더하면 이 테스트가 먼저 깨져야 한다(`Header.tsx` "폭 예산").
     *
     * 한 줄은 로고, 입력창 모양의 검색 버튼, AI(아이콘), 내 종목, (회원 아바타), 메뉴다. 검색 버튼이
     * `flex-1`이라 폭이 모자라면 그것이 먼저 줄어든다 — 가장 좁은 폭에서도 누를 수 있는 폭(44px 이상)이
     * 남는지 함께 잰다. 홈은 헤더 검색을 숨길 수 있어(히어로 검색이 주인공) 다른 화면에서 잰다.
     */
    for (const width of [320, 360, 390]) {
        test(`@webkit ${width}px 폭에서 햄버거가 화면 안에 온전히 선다`, async ({
            page,
        }) => {
            test.skip(
                test.info().project.name !== 'webkit',
                '모바일 햄버거 메뉴는 webkit(모바일) 프로젝트에서만 실행된다'
            );

            await page.setViewportSize({ width, height: 740 });
            await page.goto('/methodology');
            await settlePwaBanner(page);

            const trigger = page.getByRole('button', {
                name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
            });
            await expect(trigger).toBeVisible();
            const box = await trigger.boundingBox();
            expect(box).not.toBeNull();
            if (box === null) return;
            expect(box.x).toBeGreaterThanOrEqual(0);
            expect(box.x + box.width).toBeLessThanOrEqual(width);

            const search = page.getByRole('banner').getByRole('button', {
                name: koMessage('features.ticker-search.search.placeholder'),
            });
            await expect(search).toBeVisible();
            const searchBox = await search.boundingBox();
            expect(searchBox?.width ?? 0).toBeGreaterThanOrEqual(44);

            // 비회원은 전 폭에서 아이콘만 있는 AI 링크가 서고(이름이 aria-label인 쪽이 아이콘이다),
            // 그래도 검색 버튼이 80px 아래로 눌리지 않는다.
            const aiIcon = page
                .getByRole('banner')
                .locator(`a[aria-label="${AI_ASK_LABEL}"]`);
            await expect(aiIcon).toBeVisible();
            const aiBox = await aiIcon.boundingBox();
            expect(aiBox).not.toBeNull();
            if (aiBox === null) return;
            expect(aiBox.x).toBeGreaterThanOrEqual(0);
            expect(aiBox.x + aiBox.width).toBeLessThanOrEqual(width);
            expect(searchBox?.width ?? 0).toBeGreaterThanOrEqual(
                HEADER_SEARCH_MIN_WIDTH_PX
            );

            const scrollWidth = await page.evaluate(
                () => document.documentElement.scrollWidth
            );
            expect(scrollWidth).toBeLessThanOrEqual(width);
        });
    }

    test('@webkit lg 이상에서는 AI 아이콘 링크가 숨고 글자 버튼이 대신 선다', async ({
        page,
    }) => {
        test.skip(
            test.info().project.name !== 'webkit',
            '모바일 햄버거 메뉴는 webkit(모바일) 프로젝트에서만 실행된다'
        );

        await page.setViewportSize({ width: 1024, height: 740 });
        await page.goto('/methodology');
        await settlePwaBanner(page);

        const banner = page.getByRole('banner');
        await expect(
            banner.locator(`a[aria-label="${AI_ASK_LABEL}"]`)
        ).toBeHidden();
        await expect(
            banner.getByRole('link', { name: AI_ASK_LABEL })
        ).toBeVisible();
    });

    /**
     * 8. 폰 폭 비회원: 언어와 테마는 드로어에서 닿는다.
     *
     * `lg` 미만 헤더 줄에는 로고, 검색, 내 종목, 메뉴만 선다 — 비회원의 文A·◐ 버튼과 로그인·회원가입은
     * 드로어로 간다. 헤더가 숨기는 경계와 드로어가 보이는 경계가 어긋나면 어느 쪽에도 설정이 없는 폭이 생긴다.
     */
    test('@webkit 폰 폭에서 언어와 테마는 드로어에서 닿는다', async ({
        page,
    }) => {
        test.skip(
            test.info().project.name !== 'webkit',
            '모바일 햄버거 메뉴는 webkit(모바일) 프로젝트에서만 실행된다'
        );

        await page.goto('/');
        await settlePwaBanner(page);

        const banner = page.getByRole('banner');
        await expect(
            banner.getByRole('button', { name: /^언어:/ })
        ).toBeHidden();
        await expect(
            banner.getByRole('button', { name: /^테마:/ })
        ).toBeHidden();

        await page
            .getByRole('button', {
                name: koMessage('widgets.layout.HeaderMobileMenu.195da6'),
            })
            .click();
        const drawer = page.getByRole('dialog', { name: '메뉴' });
        await expect(drawer).toBeVisible();
        // 두 줄은 접힌 채 시작한다(펼친 선택지가 내비 자리를 먹지 않게). 줄을 눌러 펼친다.
        const themeRow = drawer.getByRole('button', { name: /^테마/ });
        const languageRow = drawer.getByRole('button', { name: /^언어/ });
        await expect(themeRow).toHaveAttribute('aria-expanded', 'false');
        await expect(languageRow).toHaveAttribute('aria-expanded', 'false');
        await expect(drawer.getByRole('radiogroup')).toHaveCount(0);
        await themeRow.click();
        await expect(
            drawer.getByRole('radiogroup', { name: /^테마/ })
        ).toBeVisible();
        await languageRow.click();
        const languageGroup = drawer.getByRole('radiogroup', { name: /^언어/ });
        await expect(languageGroup).toBeVisible();
        const width = page.viewportSize()?.width ?? 0;
        const box = await languageGroup.boundingBox();
        expect(box).not.toBeNull();
        expect(box?.x ?? -1).toBeGreaterThanOrEqual(0);
        expect((box?.x ?? 0) + (box?.width ?? Infinity)).toBeLessThanOrEqual(
            width
        );
        await expect(
            drawer.getByRole('link', {
                name: koMessage('widgets.layout.HeaderUserMenu.ecb4cc'),
            })
        ).toBeVisible();
    });
});

/**
 * 사이트 헤더는 스크롤해도 화면 위에 붙어 있어야 한다.
 *
 * 운영 실측(2026-12-03): 레이아웃이 `<html>`·`<body>` 양쪽에 `overflow-x-hidden`을 걸어 `<body>`가
 * 스크롤 컨테이너가 됐고, `sticky top-0` 헤더가 스크롤되지 않는 `<body>`에 붙어 800px 스크롤하면
 * 헤더 top이 -800이었다(모바일·데스크톱 모두). `<body>`는 `overflow-x-clip`이어야 한다
 * (`app/[locale]/layout.tsx`).
 *
 * 폰(`lg` 미만)에서는 아래로 스크롤하는 동안 헤더가 올라가고 위로 살짝 올리면 돌아온다
 * (`useHideOnScrollDown`). 훅은 사용자 입력에 이어진 스크롤만 세므로 스크롤 전에 `touchmove`를
 * 보낸다 — 모바일 WebKit에는 `mouse.wheel`이 없다.
 *
 * 대상은 외부 시세에 기대지 않는 긴 정적 산문 페이지(`/methodology`)다.
 */
const STICKY_PROBE_PATH = '/methodology';
const SCROLL_DISTANCE_PX = 800;

async function headerTop(page: Page) {
    return page
        .getByRole('banner')
        .evaluate(header => Math.round(header.getBoundingClientRect().top));
}

/** 사용자 제스처(`touchmove`)에 이어 창을 `dy`만큼 스크롤하고 실제 `scrollY`를 돌려준다. */
async function userScrollBy(page: Page, dy: number): Promise<number> {
    return page.evaluate(distance => {
        window.dispatchEvent(new Event('touchmove'));
        window.scrollBy(0, distance);
        return window.scrollY;
    }, dy);
}

test.describe('사이트 헤더 sticky', () => {
    test('데스크톱: 800px 스크롤해도 헤더가 화면 맨 위에 붙어 있다', async ({
        page,
    }) => {
        test.skip(
            test.info().project.name !== 'chromium',
            '데스크톱 헤더는 chromium(Desktop Chrome) 프로젝트에서 잰다'
        );
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.goto(STICKY_PROBE_PATH);

        const scrolled = await userScrollBy(page, SCROLL_DISTANCE_PX);
        expect(scrolled).toBeGreaterThanOrEqual(SCROLL_DISTANCE_PX);
        // 데스크톱은 스크롤 방향과 무관하게 헤더를 숨기지 않는다.
        await expect.poll(() => headerTop(page)).toBe(0);
        await expect(page.getByRole('banner')).not.toHaveAttribute(
            'data-chrome-hidden'
        );
    });

    test('@webkit 폰: 아래로 스크롤하면 헤더가 올라가고, 위로 올리면 맨 위에 다시 붙는다', async ({
        page,
    }) => {
        test.skip(
            test.info().project.name !== 'webkit',
            '폰 헤더 숨김은 webkit(모바일) 프로젝트에서만 실행된다'
        );
        await page.goto(STICKY_PROBE_PATH);
        await settlePwaBanner(page);
        // `settlePwaBanner`는 webkit에서 Tab을 눌러 헤더 컨트롤에 키보드 포커스를 남긴다. 키보드
        // 포커스가 헤더 안에 있으면 숨기지 않는 것이 의도된 동작이라, 스크롤 전에 포커스를 뺀다.
        await page.evaluate(() => {
            if (document.activeElement instanceof HTMLElement)
                document.activeElement.blur();
        });

        const banner = page.getByRole('banner');
        let scrolledDown = 0;
        for (let step = 0; step < 8; step += 1)
            scrolledDown = await userScrollBy(page, SCROLL_DISTANCE_PX / 8);
        // 전제: 페이지가 실제로 그만큼 스크롤됐다(짧은 페이지면 숨김 판정 자체가 일어나지 않는다).
        expect(scrolledDown).toBeGreaterThanOrEqual(SCROLL_DISTANCE_PX * 0.9);
        await expect(banner).toHaveAttribute('data-chrome-hidden', '');
        // 다 빠져나간 헤더는 탭·포커스가 닿지 않는다(`useInertWhenHidden`).
        await expect(banner).toHaveAttribute('inert', '');

        const scrolled = await userScrollBy(page, -30);
        expect(scrolled).toBeGreaterThan(SCROLL_DISTANCE_PX / 2);
        await expect(banner).not.toHaveAttribute('data-chrome-hidden');
        await expect(banner).not.toHaveAttribute('inert');
        // 트랜지션(200ms)이 끝나면 헤더 상자가 뷰포트 맨 위에 선다.
        await expect.poll(() => headerTop(page)).toBe(0);
    });
});
