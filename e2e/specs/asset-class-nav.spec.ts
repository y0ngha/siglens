import type { Page } from '@playwright/test';
import { koMessage } from '@/shared/test-utils/koMessage';
import { test, expect } from '../support/fixtures';

/**
 * 3자산군(미국·한국·암호화폐) 동선 — Playwright E2E.
 *
 * 이 스펙이 지키는 것:
 *
 *   - **신규 5개 라우트가 200으로 살아 있고 자기 시장의 h1을 낸다.**
 *     `/news/us` `/news/kr` `/market/kr` `/fear-greed/kr` `/economy/kr`.
 *
 *   - **시장 구역 줄의 지역 전환(`MarketSectionNav`)이 서버 렌더된다.** 활성 지역은 `<span aria-current="page">`,
 *     나머지는 `<a>`다 — 현재 페이지로 가는 링크는 죽은 앵커라 만들지 않는다.
 *
 *   - **모든 지역 페이지로 가는 전역 앵커가 전 페이지 HTML에 있다.** 헤더는
 *     드롭다운 없이 시장·신호 종목·가이드만 걸고, 지역별 앵커는 푸터 사이트맵이 전 페이지에 싣는다.
 *     조건부 렌더로 감추면 크롤러가 신규 지역 페이지를 영영 못 본다.
 *
 *   - **미국 페이지에 한국 데이터가 새지 않는다.** scope 배선이 이 스펙의 핵심 대상이다.
 *
 * E2E 환경 주의: CI는 **FMP 키 없이** 돈다(의도된 설계). 따라서
 *   - `/market/kr`·`/economy/kr`은 degraded 상태로만 렌더될 수 있다 → 데이터 유무가 아니라
 *     **크롬(제목·지역 탭·랜드마크)** 을 단언한다.
 *   - `/fear-greed/kr`은 `e2eFearGreedFixture`가 결정적 종가를 주므로 게이지까지 렌더된다.
 *   - 뉴스는 `FakeMarketNewsClient`가 카테고리 무관 픽스처를 주므로 카드가 렌더된다.
 */

/**
 * 지역 탭을 눌러 다른 지역으로 이동한다.
 *
 * **왜 헬퍼인가**: 활성 지역은 링크가 아니라 `<span aria-current="page">`다. 즉
 * 내비게이션이 시작되는 순간 방금 누른 앵커가 DOM에서 사라진다. Playwright는
 * 클릭 직전 actionability(보임·활성·위치 안정)를 재확인하는데, 그 사이에 요소가
 * detach되면 **클릭이 이미 성사됐는데도** 재시도 루프에 들어가 다시는 나타나지
 * 않을 링크를 기다린다. CI에서 정확히 이 자리가 20초 타임아웃으로 죽었다
 * (실패 스냅샷은 이미 목적지 URL이었다).
 *
 * 그래서 h1이 보일 때까지 기다려 스트리밍·레이아웃이 멎은 뒤에 누른다 —
 * 안정성 판정이 길어질수록 교체 창에 걸릴 확률이 올라가기 때문이다.
 */
async function clickRegionTab(page: Page, region: string) {
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page
        .getByRole('navigation', {
            name: koMessage('shared.ui.MarketSectionNav.regionLabel'),
        })
        .getByRole('link', { name: region })
        .click();
}

const NEW_ROUTES = [
    { path: '/news/us', heading: /미국 시장 뉴스/ },
    { path: '/news/kr', heading: /한국 증시 뉴스/ },
    { path: '/market/kr', heading: /한국 주식 시장/ },
    { path: '/fear-greed/kr', heading: /코스피/ },
    { path: '/fear-greed/crypto', heading: /코인 공포탐욕지수/ },
    { path: '/economy/kr', heading: /한국 경제/ },
] as const;

test.describe('3자산군 신규 라우트', () => {
    for (const { path, heading } of NEW_ROUTES) {
        test(`${path} 가 200으로 자기 시장 h1을 렌더해요 (happy)`, async ({
            page,
        }) => {
            const response = await page.goto(path);
            expect(response?.status()).toBe(200);
            await expect(page.getByRole('heading', { level: 1 })).toHaveText(
                heading
            );
        });
    }

    test('한국 페이지 h1에 "미국"이 들어가지 않아요 (worst)', async ({
        page,
    }) => {
        // 라벨 복사 실수로 한국 페이지가 미국 제목을 쓰면 SEO·UX 양쪽에서 최악이고,
        // 렌더는 정상이라 아무도 모른다.
        for (const path of ['/market/kr', '/fear-greed/kr', '/economy/kr']) {
            await page.goto(path);
            await expect(
                page.getByRole('heading', { level: 1 })
            ).not.toContainText('미국');
        }
    });
});

test.describe('지역 탭', () => {
    test('활성 지역은 링크가 아니라 aria-current 텍스트예요 (happy)', async ({
        page,
    }) => {
        await page.goto('/market/kr');

        const nav = page.getByRole('navigation', {
            name: koMessage('shared.ui.MarketSectionNav.regionLabel'),
        });
        await expect(nav).toBeVisible();
        // 현재 지역은 링크가 아니다.
        await expect(nav.getByRole('link', { name: '한국' })).toHaveCount(0);
        await expect(nav.locator('[aria-current="page"]')).toHaveText('한국');
        // 다른 지역은 링크다.
        await expect(nav.getByRole('link', { name: '미국' })).toHaveAttribute(
            'href',
            '/market'
        );
    });

    test('탭으로 지역을 오갈 수 있어요 (happy)', async ({ page }) => {
        await page.goto('/market');
        await clickRegionTab(page, '한국');
        await expect(page).toHaveURL(/\/market\/kr$/);

        await clickRegionTab(page, '미국');
        await expect(page).toHaveURL(/\/market$/);
    });

    test('코인 지역은 같은 항목으로, 코인에 없는 항목은 코인 뉴스로 가요 (happy)', async ({
        page,
    }) => {
        await page.goto('/news/us');
        await expect(
            page
                .getByRole('navigation', {
                    name: koMessage('shared.ui.MarketSectionNav.regionLabel'),
                })
                .getByRole('link', {
                    name: koMessage('shared.ui.MarketSectionNav.regionCrypto'),
                })
        ).toHaveAttribute('href', '/news/crypto');

        await page.goto('/fear-greed');
        await expect(
            page
                .getByRole('navigation', {
                    name: koMessage('shared.ui.MarketSectionNav.regionLabel'),
                })
                .getByRole('link', {
                    name: koMessage('shared.ui.MarketSectionNav.regionCrypto'),
                })
        ).toHaveAttribute('href', '/fear-greed/crypto');

        await page.goto('/market');
        await expect(
            page
                .getByRole('navigation', {
                    name: koMessage('shared.ui.MarketSectionNav.regionLabel'),
                })
                .getByRole('link', {
                    name: koMessage('shared.ui.MarketSectionNav.regionCrypto'),
                })
        ).toHaveAttribute('href', '/news/crypto');
    });
});

test.describe('시장 항목 줄 넘침 표시', () => {
    const itemRail = (page: Page) =>
        page.getByRole('navigation', {
            name: koMessage('shared.ui.MarketSectionNav.label'),
        });

    test('좁은 화면에서는 오른쪽 끝이 흐려지고 끝까지 밀면 사라져요 (happy)', async ({
        page,
    }) => {
        await page.setViewportSize({ width: 390, height: 800 });
        await page.goto('/market');

        const rail = itemRail(page);
        await expect(rail).toHaveAttribute('data-overflow-end', '');
        await rail.evaluate(el => {
            el.scrollLeft = el.scrollWidth;
        });
        await expect(rail).not.toHaveAttribute('data-overflow-end');
        await expect(rail).toHaveAttribute('data-overflow-start', '');
    });

    test('넓은 화면에서는 아무 쪽도 흐려지지 않아요 (happy)', async ({
        page,
    }) => {
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.goto('/market');

        const rail = itemRail(page);
        await expect(rail).toBeVisible();
        await expect(rail).not.toHaveAttribute('data-overflow-end');
        await expect(rail).not.toHaveAttribute('data-overflow-start');
    });
});

test.describe('헤더 내비와 전역 지역 링크', () => {
    test('모든 지역 링크가 전 페이지 HTML에 있어요 (happy)', async ({
        page,
    }) => {
        // 크롤러가 보는 것이 이 마크업이다 — 헤더에는 드롭다운이 없어 푸터 사이트맵이 이 앵커를 싣는다.
        await page.goto('/');

        for (const href of [
            '/market/kr',
            '/fear-greed/kr',
            '/fear-greed/crypto',
            '/news/kr',
            '/news/crypto',
            '/economy/kr',
            // 미국 뉴스 카테고리 — 헤더 드롭다운 대신 푸터 뉴스 열이 싣는다.
            '/news/stock',
            '/news/forex',
        ]) {
            await expect(page.locator(`a[href="${href}"]`).first()).toHaveCount(
                1
            );
        }
    });

    test('헤더 "시장" 링크로 시장 화면에 가요 (happy)', async ({ page }) => {
        await page.goto('/methodology');

        await page
            .getByRole('banner')
            .getByRole('navigation', {
                name: koMessage('widgets.layout.HeaderNav.5281d7'),
            })
            .getByRole('link', {
                name: koMessage('widgets.layout.HeaderNav.market'),
                exact: true,
            })
            .click();
        await expect(page).toHaveURL(/\/market$/);
    });

    test('헤더 "신호 종목"은 시장 화면의 신호 구역을 가리키고, 시장 구역에서는 "시장"이 켜져요 (happy)', async ({
        page,
    }) => {
        await page.goto('/market/kr');

        const nav = page.getByRole('banner').getByRole('navigation', {
            name: koMessage('widgets.layout.HeaderNav.5281d7'),
        });
        await expect(
            nav.getByRole('link', {
                name: koMessage('widgets.layout.HeaderNav.signals'),
            })
        ).toHaveAttribute('href', '/market#market-signals');
        await expect(
            nav.getByRole('link', {
                name: koMessage('widgets.layout.HeaderNav.market'),
                exact: true,
            })
        ).toHaveAttribute('aria-current', 'page');
        // 드롭다운 트리거(버튼)는 없다.
        await expect(nav.getByRole('button')).toHaveCount(0);
    });
});

test.describe('시장 격리', () => {
    test('한국 페이지를 본 뒤에도 미국 페이지가 미국 데이터를 보여줘요 (worst)', async ({
        page,
    }) => {
        // 두 페이지가 같은 클라이언트 캐시를 공유하므로, 쿼리 키에 scope가 없으면
        // 이동 후에도 이전 시장의 시세가 그대로 남는다.
        await page.goto('/market/kr');
        await expect(page.getByRole('heading', { level: 1 })).toContainText(
            '한국'
        );

        await page.goto('/market');
        await expect(page.getByRole('heading', { level: 1 })).toContainText(
            '미국'
        );
        await expect(page.locator('main')).not.toContainText('코스피');
    });
});
