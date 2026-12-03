import type { Page } from '@playwright/test';
// 이 레포의 spec은 모두 외부 요청 차단 가드가 붙은 `fixtures`의 `expect`를 쓴다.
import { expect } from './fixtures';

/** 모바일(sm 미만) 종목 헤더의 "더보기" 버튼과 메뉴 이름(`views.symbol.SymbolMoreMenu.more`). */
export const MORE_MENU_LABEL = '더보기';

/**
 * 모바일 종목 헤더는 평단·공유·분석 설정을 "더보기" 메뉴로 접는다. 메뉴를 열고 `item` 항목을 눌러 그
 * 패널(또는 공유 흐름)을 시작한다. 메뉴가 닫힌 것까지 확인해 다음 단언이 메뉴를 패널로 착각하지 않게 한다.
 */
export async function openFromMoreMenu(
    page: Page,
    item: string | RegExp,
    { tap = false }: { tap?: boolean } = {}
): Promise<void> {
    const more = page.getByRole('button', { name: MORE_MENU_LABEL });
    if (tap) await more.tap();
    else await more.click();
    const menu = page.getByRole('dialog', { name: MORE_MENU_LABEL });
    await expect(menu).toBeVisible();
    const entry = menu.getByRole('button', { name: item });
    if (tap) await entry.tap();
    else await entry.click();
    await expect(menu).toBeHidden();
}

/** 종목 헤더 첫 줄의 잰 값. */
export interface SymbolHeaderMeasure {
    /** 이름 블록(☆ 왼쪽 그룹) 폭(px). */
    nameBlockWidth: number;
    /** 보이는 헤더 컨트롤(44px 칸)의 접근 가능한 이름. */
    controls: string[];
    /** 각 컨트롤 중심점이 그 컨트롤 자신을 가리키는가(다른 요소에 덮이지 않았는가). */
    hits: boolean[];
    scrollWidth: number;
    innerWidth: number;
}

/**
 * 헤더 이름 블록 폭, 보이는 컨트롤, 컨트롤 히트 테스트, 가로 넘침을 한 번에 잰다. 이름 블록은 ☆ 코치 마크가
 * 기준으로 삼는 표식(`data-coach-mark-start-boundary`)이 붙은 그룹이고, 컨트롤 줄은 그 그룹의 다음 형제다.
 */
export async function measureSymbolHeader(
    page: Page
): Promise<SymbolHeaderMeasure> {
    return page.evaluate(() => {
        const group = document.querySelector<HTMLElement>(
            '[data-coach-mark-start-boundary]'
        );
        const row = group?.nextElementSibling ?? null;
        const visible = (el: Element): boolean => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
        };
        // 코치 마크의 "닫기" 같은 작은 버튼은 컨트롤 칸이 아니다 — 44px 칸만 센다.
        const controls = row
            ? Array.from(row.querySelectorAll('button'))
                  .filter(visible)
                  .filter(b => b.getBoundingClientRect().width >= 40)
            : [];
        return {
            nameBlockWidth: group?.getBoundingClientRect().width ?? 0,
            controls: controls.map(b => b.getAttribute('aria-label') ?? ''),
            hits: controls.map(b => {
                const r = b.getBoundingClientRect();
                const hit = document.elementFromPoint(
                    r.left + r.width / 2,
                    r.top + r.height / 2
                );
                return hit !== null && b.contains(hit);
            }),
            scrollWidth: document.documentElement.scrollWidth,
            innerWidth: window.innerWidth,
        };
    });
}
