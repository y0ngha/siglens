import { test, expect } from '../support/fixtures';
import { settlePwaBanner } from '../support/pwaBanner';
import {
    MORE_MENU_LABEL,
    measureSymbolHeader,
    openFromMoreMenu,
} from '../support/symbolHeader';

/**
 * 모바일 차트 페이지에서 분석 바텀시트가 마운트된 상태로도 시트 **밖** UI가
 * 정상 동작하는지 고정한다.
 *
 * 회귀 배경: vaul 1.1.2가 `modal={false}`를 내부 Radix Dialog에 전달하지 않아
 * Radix가 modal 모드로 돌았고, FocusScope가 시트 밖 입력의 포커스를 즉시
 * 되돌려 평단 팝오버·헤더 검색·챗봇 입력이 전부 먹통이었다.
 * `.yarn/patches`의 vaul 패치가 그 passthrough를 복구한다.
 *
 * 비회원도 닿는 헤더 검색·챗봇은 `mobile-analysis-sheet.spec.ts`가 맡고,
 * 여기서는 로그인이 필요한 평단 팝오버와 레이아웃 불변식만 검사한다.
 *
 * 모바일 헤더는 평단·공유·분석 설정을 "더보기" 메뉴로 접으므로 패널은 메뉴 항목으로 연다.
 */
test.describe('모바일 차트 페이지 입력 도달성 (authed, 시트 마운트 상태)', () => {
    test.beforeEach(async ({ page }) => {
        // 회원 넛지("담아 둔 종목 소식을 메일로 받아 보세요")는 시드 회원에게 종목이 생기면
        // 뜬다. 같은 샤드의 앞선 spec이 보유·관심종목을 추가했는지에 따라 뜨거나 안 떠, 이 spec의
        // 탭을 모달이 가로막았다. 언제 뜨든 "나중에"로 닫고 원래 동작을 이어 간다.
        await page.addLocatorHandler(
            page
                .getByTestId('modal-backdrop')
                .filter({ hasText: '종목 소식을 메일로 받아 보세요' }),
            async overlay => {
                await overlay.getByRole('button', { name: '나중에' }).click();
            }
        );
        await page.goto('/AAPL');
        // 첫 입력을 미리 소진한다 — 안 그러면 첫 `.tap()`이 PWA 배너를 띄워
        // 탭 도중에 헤더가 밀린다(`settlePwaBanner` JSDoc).
        await settlePwaBanner(page);
        // 시트는 rAF + 50ms 뒤에 열린다. 열리기 전에 단언하면 공허하게 통과한다.
        await expect(page.locator('[data-vaul-drawer]')).toBeVisible();
    });

    test('평단 팝오버의 수량·평단 입력에 실제로 타이핑할 수 있다', async ({
        page,
    }) => {
        await openFromMoreMenu(page, /^평단/, { tap: true });

        const dialog = page.getByRole('dialog', { name: /AAPL 평단 설정/ });
        await expect(dialog).toBeVisible();

        const quantity = dialog.getByLabel('수량');
        const averagePrice = dialog.getByLabel('평단');

        // 회귀 고정: PopoverSurface가 내부에서 useIsMobileViewport()를 읽던
        // 시절에는 마운트 직후 Fragment→Portal로 fiber 타입이 바뀌며 패널
        // 서브트리가 remount돼 focus trap의 초기 포커스가 무효화됐다(포커스가
        // body에 남음). isMobile을 프롭으로 끌어올린 지금은 첫 커밋부터
        // 값이 확정돼 있어 트랩이 그대로 살아남는다 — 시트 열림 애니메이션과
        // 겹칠 수 있어 toPass()로 재시도한다.
        await expect(async () => {
            await expect(quantity).toBeFocused();
        }).toPass({ timeout: 15_000 });

        await quantity.tap();
        await quantity.fill('12');
        await averagePrice.tap();
        await averagePrice.fill('321.5');

        // 값이 실제로 반영돼야 한다 — 포커스를 빼앗기면 빈 문자열로 남는다.
        await expect(quantity).toHaveValue('12');
        await expect(averagePrice).toHaveValue('321.5');
    });

    test('평단 팝오버가 뷰포트 안에 완전히 들어온다', async ({ page }) => {
        await openFromMoreMenu(page, /^평단/, { tap: true });

        const dialog = page.getByRole('dialog', { name: /AAPL 평단 설정/ });
        await expect(dialog).toBeVisible();

        await expect(async () => {
            const box = await dialog.boundingBox();
            const viewport = page.viewportSize();
            expect(box).not.toBeNull();
            expect(viewport).not.toBeNull();
            if (box === null || viewport === null) return;

            expect(box.x).toBeGreaterThanOrEqual(0);
            expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
            expect(box.y).toBeGreaterThanOrEqual(0);
        }).toPass({ timeout: 15_000 });
    });

    test('평단 팝오버가 분석 시트에 가려지지 않는다', async ({ page }) => {
        await openFromMoreMenu(page, /^평단/, { tap: true });

        const dialog = page.getByRole('dialog', { name: /AAPL 평단 설정/ });
        await expect(dialog).toBeVisible();

        // B4(감사): 이전에는 `el.closest('header') === null`("body로
        // 포털됐다")만 확인했다 — 이건 z-index 합성 순서와 무관한 신호라,
        // z-60을 z-40으로 낮춰 실제로 시트 아래에 깔려도 이 단언은 여전히
        // 참이었다(포털은 됐지만 가려짐). 실제로 중요한 건 다이얼로그
        // 중심점에서 elementFromPoint가 실제로 다이얼로그(또는 그 후손)를
        // 되돌리는지다 — 뭔가가 그 위에 그려져 있으면 그 뭔가가 대신
        // 잡힌다.
        await expect(async () => {
            const box = await dialog.boundingBox();
            expect(box).not.toBeNull();
            if (box === null) return;

            const centerX = box.x + box.width / 2;
            const centerY = box.y + box.height / 2;
            // ⚠️ 여기서 `document.querySelector('[role="dialog"]')`로 다시 찾으면
            // 안 된다 — 모바일에는 role=dialog가 **둘**(vaul 분석 시트와 포털된
            // 이 팝오버) 있고, 시트가 body에 먼저 포털되므로 querySelector는 시트를
            // 집는다. 그러면 팝오버가 정상적으로 맨 위에 있어도 단언이 실패한다.
            // Playwright가 접근 가능한 이름으로 이미 특정한 요소를 그대로 넘긴다.
            const isOnTop = await dialog.evaluate(
                (dialogEl, { x, y }) => {
                    const el = document.elementFromPoint(x, y);
                    return el !== null && dialogEl.contains(el);
                },
                { x: centerX, y: centerY }
            );
            expect(isOnTop).toBe(true);
        }).toPass({ timeout: 15_000 });
    });

    test('분석 설정 메뉴가 분석 시트에 가려지지 않는다', async ({ page }) => {
        await openFromMoreMenu(page, '분석 설정', { tap: true });

        // 다이얼로그의 접근 가능한 이름은 `aria-labelledby`가 가리키는 <h2>
        // "분석 설정" 그대로다(트리거의 동적 라벨과 달리 고정 문자열) —
        // AnalysisSettingsMenu.dom-fast.test.tsx가 이미 이 이름을 고정한다.
        const dialog = page.getByRole('dialog', { name: '분석 설정' });
        await expect(dialog).toBeVisible();

        // 회귀 고정: 평단 팝오버와 같은 PopoverSurface를 공유하므로 같은
        // 위험이 있다 — z-60 백드롭이 z-40으로 낮아지면 시트(z-50 상당) 아래
        // 깔려도 유닛 테스트(포털 여부만 확인)는 여전히 그린이다. 실제로
        // 중요한 건 다이얼로그 중심점에서 elementFromPoint가 실제로 이
        // 다이얼로그(또는 후손)를 되돌리는지다.
        await expect(async () => {
            const box = await dialog.boundingBox();
            expect(box).not.toBeNull();
            if (box === null) return;

            const centerX = box.x + box.width / 2;
            const centerY = box.y + box.height / 2;
            // ⚠️ 여기서도 `document.querySelector('[role="dialog"]')`로 다시
            // 찾으면 안 된다 — 모바일에는 role=dialog가 둘(vaul 분석 시트와
            // 포털된 이 메뉴) 있고, 시트가 body에 먼저 포털되므로
            // querySelector는 시트를 집는다. Playwright가 접근 가능한
            // 이름으로 이미 특정한 요소를 그대로 넘긴다.
            const isOnTop = await dialog.evaluate(
                (dialogEl, { x, y }) => {
                    const el = document.elementFromPoint(x, y);
                    return el !== null && dialogEl.contains(el);
                },
                { x: centerX, y: centerY }
            );
            expect(isOnTop).toBe(true);
        }).toPass({ timeout: 15_000 });
    });

    test('메뉴에서 연 분석 설정을 더보기 자리 탭으로 닫으면 메뉴가 다시 열리지 않는다', async ({
        page,
    }) => {
        const more = page.getByRole('button', { name: MORE_MENU_LABEL });
        const moreBox = await more.boundingBox();
        expect(moreBox).not.toBeNull();
        if (moreBox === null) return;

        await openFromMoreMenu(page, '분석 설정', { tap: true });
        const dialog = page.getByRole('dialog', { name: '분석 설정' });
        await expect(dialog).toBeVisible();

        // 모바일 백드롭이 더보기 버튼을 덮는다. 백드롭이 pointerdown에서 사라지면 뒤따르는 click이 그 아래
        // 더보기 버튼으로 가서 메뉴가 곧바로 열린다.
        await page.touchscreen.tap(
            moreBox.x + moreBox.width / 2,
            moreBox.y + moreBox.height / 2
        );

        await expect(dialog).toBeHidden();
        // 닫힌 직후의 한순간이 아니라, 재오픈이 일어났을 프레임이 지난 뒤에도 닫혀 있어야 한다.
        await page.evaluate(
            () =>
                new Promise<void>(resolve =>
                    requestAnimationFrame(() =>
                        requestAnimationFrame(() => resolve())
                    )
                )
        );
        await expect(
            page.getByRole('dialog', { name: MORE_MENU_LABEL })
        ).toBeHidden();
        await expect(more).toHaveAttribute('aria-expanded', 'false');
    });

    test('메뉴에서 연 평단 패널을 Esc로 닫으면 포커스가 더보기 버튼으로 돌아온다', async ({
        page,
    }) => {
        await openFromMoreMenu(page, /^평단/, { tap: true });
        const dialog = page.getByRole('dialog', { name: /AAPL 평단 설정/ });
        await expect(dialog).toBeVisible();

        await page.keyboard.press('Escape');

        await expect(dialog).toBeHidden();
        await expect(
            page.getByRole('button', { name: MORE_MENU_LABEL })
        ).toBeFocused();
    });

    test('회원 헤더도 오른쪽 컨트롤은 ☆·메일·더보기 셋이고 이름 칸이 한 줄로 읽힌다', async ({
        page,
    }) => {
        // 평단 칩·공유·분석 설정이 펼쳐져 있던 때는 이름 칸이 12px까지 줄어 "애/플"이 한 글자씩 꺾였다.
        await expect(async () => {
            const header = await measureSymbolHeader(page);
            expect(header.controls).toHaveLength(3);
            expect(header.controls.at(-1)).toBe(MORE_MENU_LABEL);
            expect(header.hits).toEqual([true, true, true]);
            expect(header.nameBlockWidth).toBeGreaterThanOrEqual(120);
            expect(header.scrollWidth).toBeLessThanOrEqual(header.innerWidth);
        }).toPass({ timeout: 15_000 });
    });

    test('시트 밖 앱 트리에 aria-hidden이 붙지 않는다', async ({ page }) => {
        const headerAriaHidden = await page
            .locator('header')
            .first()
            .getAttribute('aria-hidden');

        expect(headerAriaHidden).toBeNull();
    });

    /**
     * 첫 화면은 차트 위에 결론 띠(판정과 가격 세 줄)를 두고, 차트 높이는 줄이지 않는다. 그래서 첫 화면이 띠 높이만큼
     * 길어진다. 초기 스냅에서는 띠 전체와 캔들 차트의 시작이 시트 위에 보이고, 띠 높이만큼 내리면 캔들과 거래량
     * 차트가 모두 시트 위에 온다.
     */
    test('초기 스냅에서 결론 띠가 보이고, 띠 높이만큼 내리면 캔들·거래량 차트가 시트에 가려지지 않는다', async ({
        page,
    }) => {
        const sheet = page.locator('[data-vaul-drawer]');
        const strip = page.locator('[data-conclusion-strip]');
        const candles = page.getByRole('img', { name: /캔들 차트/ });
        const volume = page.getByRole('img', { name: /거래량 차트/ });

        // vaul의 스냅 애니메이션이 끝날 때까지 재시도한다.
        await expect(async () => {
            const sheetBox = await sheet.boundingBox();
            const stripBox = await strip.boundingBox();
            const candleBox = await candles.boundingBox();
            expect(sheetBox).not.toBeNull();
            expect(stripBox).not.toBeNull();
            expect(candleBox).not.toBeNull();
            if (sheetBox === null || stripBox === null || candleBox === null)
                return;
            expect(stripBox.y + stripBox.height).toBeLessThanOrEqual(
                sheetBox.y
            );
            expect(candleBox.y).toBeLessThan(sheetBox.y);
        }).toPass({ timeout: 15_000 });

        const stripHeight = (await strip.boundingBox())?.height ?? 0;
        await page.evaluate(dy => window.scrollBy(0, dy), stripHeight);

        await expect(async () => {
            const sheetBox = await sheet.boundingBox();
            expect(sheetBox).not.toBeNull();
            if (sheetBox === null) return;

            for (const chart of [candles, volume]) {
                const chartBox = await chart.boundingBox();
                expect(chartBox).not.toBeNull();
                if (chartBox === null) return;
                expect(chartBox.y + chartBox.height).toBeLessThanOrEqual(
                    sheetBox.y
                );
            }
        }).toPass({ timeout: 15_000 });
    });
});
