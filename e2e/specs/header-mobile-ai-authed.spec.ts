import { koMessage } from '@/shared/test-utils/koMessage';
import { HEADER_SEARCH_MIN_WIDTH_PX } from '../support/constants';
import { test, expect } from '../support/fixtures';
import { settlePwaBanner } from '../support/pwaBanner';

/**
 * 회원의 모바일 헤더 한 줄 폭 예산(`Header.tsx` "폭 예산"). 회원은 아바타(40)가 한 줄에 더 서서 360px 미만에서
 * AI 아이콘 링크를 접고, 그 위 폭에서는 아이콘이 서면서도 검색 버튼이 80px 아래로 눌리지 않는다.
 * 비회원 쪽은 `header-mobile-nav.spec.ts`가 잰다.
 */
const AI_ASK_LABEL = koMessage('widgets.layout.HeaderNav.askAi');

test.describe('회원 모바일 헤더 AI 아이콘 폭 예산 (authed-mobile)', () => {
    // 360px 경계는 `Header.tsx`의 `max-[359px]:hidden`과 같은 결정이다(회원은 360px 미만에서 AI 아이콘을 접는다).
    for (const { width, iconVisible } of [
        { width: 360, iconVisible: true },
        { width: 320, iconVisible: false },
    ]) {
        test(`${width}px: AI 아이콘 ${iconVisible ? '표시' : '숨김'}, 검색 버튼 80px 이상, 가로 넘침 없음`, async ({
            page,
        }) => {
            await page.setViewportSize({ width, height: 740 });
            await page.goto('/methodology');
            await settlePwaBanner(page);

            const banner = page.getByRole('banner');
            const icon = banner.locator(`a[aria-label="${AI_ASK_LABEL}"]`);
            if (iconVisible) {
                await expect(icon).toBeVisible();
                const box = await icon.boundingBox();
                expect(box).not.toBeNull();
                expect(
                    (box?.x ?? -1) + (box?.width ?? width + 1)
                ).toBeLessThanOrEqual(width);
            } else {
                await expect(icon).toBeHidden();
            }

            const search = banner.getByRole('button', {
                name: koMessage('features.ticker-search.search.placeholder'),
            });
            await expect(search).toBeVisible();
            expect(
                (await search.boundingBox())?.width ?? 0
            ).toBeGreaterThanOrEqual(HEADER_SEARCH_MIN_WIDTH_PX);

            const scrollWidth = await page.evaluate(
                () => document.documentElement.scrollWidth
            );
            expect(scrollWidth).toBeLessThanOrEqual(width);
        });
    }
});
