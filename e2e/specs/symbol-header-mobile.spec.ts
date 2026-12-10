import { koMessage } from '@/shared/test-utils/koMessage';
import { test, expect } from '../support/fixtures';
import {
    MORE_MENU_LABEL,
    measureSymbolHeader,
    openFromMoreMenu,
} from '../support/symbolHeader';

/**
 * 모바일 종목 헤더의 폭 예산(DESIGN.md#DS-18·DS-23).
 *
 * sm(640px) 미만 헤더는 `[이름 블록][☆][알림][더보기]`다. 컨트롤이 다섯 개였을 때는 390px 회원 헤더에서 이름 칸이
 * 12px까지 줄어 종목명이 한 글자씩 꺾였다. 가장 좁은 지원 폭(320px)부터 iPhone 14(390px)까지 이름 블록이
 * 120px 이상이고, 가로로 넘치지 않으며, 세 컨트롤이 다른 요소에 덮이지 않고 눌리는지 잰다.
 *
 * 데스크톱 chromium은 뷰포트를 줄여서, webkit(iPhone 14)은 같은 폭들로 줄여서 돈다.
 */
const WIDTHS = [320, 360, 390] as const;

test.describe('@webkit mobile symbol header', () => {
    for (const width of WIDTHS) {
        test(`@webkit ${width}px: 이름 블록 120px 이상, 가로 넘침 없음, 컨트롤 셋이 눌린다`, async ({
            page,
        }) => {
            await page.setViewportSize({ width, height: 664 });
            await page.goto('/AAPL');
            await expect(
                page.getByRole('button', { name: MORE_MENU_LABEL })
            ).toBeVisible();

            // 자산 정보·☆ 하이드레이션이 끝나 컨트롤 줄이 자리 잡을 때까지 다시 잰다.
            await expect(async () => {
                const header = await measureSymbolHeader(page);
                expect(header.controls).toEqual([
                    '관심종목: 애플',
                    '알림 받기',
                    MORE_MENU_LABEL,
                ]);
                expect(header.hits).toEqual([true, true, true]);
                expect(header.nameBlockWidth).toBeGreaterThanOrEqual(120);
                expect(header.scrollWidth).toBeLessThanOrEqual(
                    header.innerWidth
                );
            }).toPass({ timeout: 15_000 });
        });
    }

    test('@webkit 이름은 한 줄이고 둘째 줄에 티커가 보인다', async ({
        page,
    }) => {
        await page.setViewportSize({ width: 320, height: 664 });
        await page.goto('/AAPL');

        const breadcrumb = page.locator('[data-symbol-title-group] nav');
        const name = breadcrumb.getByText('애플', { exact: true });
        await expect(name).toBeVisible();
        // 한 줄(text-base leading-tight = 20px)이다. 두 줄로 꺾이면 40px이 된다.
        await expect(async () => {
            const box = await name.boundingBox();
            expect(box).not.toBeNull();
            expect(box?.height ?? 0).toBeLessThanOrEqual(24);
        }).toPass({ timeout: 15_000 });
        // 이름 줄의 `(AAPL)`은 숨고 둘째 줄 티커가 보인다.
        await expect(breadcrumb.getByText('(AAPL)')).toBeHidden();
        await expect(
            page.locator('[data-symbol-title-group] [translate="no"]')
        ).toHaveText('AAPL');
        await expect(
            page.locator('[data-symbol-title-group] [translate="no"]')
        ).toBeVisible();
    });

    test('@webkit 더보기 메뉴: 비회원은 링크 복사·X에 공유·분석 설정, Esc로 닫으면 포커스가 버튼으로 돌아온다', async ({
        page,
    }) => {
        await page.setViewportSize({ width: 390, height: 664 });
        await page.goto('/AAPL');

        const more = page.getByRole('button', { name: MORE_MENU_LABEL });
        await more.click();
        const menu = page.getByRole('dialog', { name: MORE_MENU_LABEL });
        await expect(menu).toBeVisible();
        await expect(menu.getByRole('button')).toHaveText([
            '분석 링크 복사',
            '분석을 X에 공유',
            '분석 설정',
            '닫기',
        ]);

        await page.keyboard.press('Escape');
        await expect(menu).toBeHidden();
        await expect(more).toBeFocused();
    });

    test('@webkit sm 이상(1280px)은 지금 배치 그대로 공유·분석 설정이 헤더에 있고 더보기가 없다', async ({
        page,
    }) => {
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.goto('/AAPL');

        await expect(
            page.getByRole('button', {
                name: koMessage('widgets.share.ShareButton.281cf1'),
            })
        ).toBeVisible();
        await expect(
            page.getByRole('button', { name: /^분석 설정/ })
        ).toBeVisible();
        await expect(
            page.getByRole('button', { name: MORE_MENU_LABEL })
        ).toBeHidden();
    });

    test('@webkit 메뉴에서 분석 설정을 고르면 메뉴가 닫히고 패널이 열린다', async ({
        page,
    }) => {
        await page.setViewportSize({ width: 360, height: 664 });
        await page.goto('/AAPL');

        await openFromMoreMenu(page, '분석 설정');

        await expect(
            page.getByRole('dialog', { name: '분석 설정' })
        ).toBeVisible();
    });
});
