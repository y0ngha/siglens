import { koMessage } from '@/shared/test-utils/koMessage';
import { expect, test } from '../support/fixtures';

/**
 * `/market/issues/[slug]`와 활성 이슈 띠 — 이슈가 하나도 없는 E2E 환경(DB가 비어 있다)의 계약.
 *
 * 이슈는 크론(`market-pulse`)이 만들고 브리프(제목과 요약)가 검증돼야 화면에 오른다. E2E에는 이슈 행이 없으므로 이
 * 스펙은 두 가지를 본다. 첫째, 없는 이슈는 **빈 화면 200이 아니라 404**다(후보, 브리프 미검증, 없는 슬러그, 모양이 틀린
 * 슬러그가 모두 같은 길로 나간다. 행이 있는 경우의 분기는 단위 테스트(`issueRouteGate`)가 본다). 둘째, 이슈가 없을 때
 * `/news`, 홈, `/market`에는 띠도 빈 자리도 없다(띠는 서버가 HTML에 담는 보강이라 비면 아무것도 그리지 않는다).
 * 봇이 보는 것은 하이드레이션 전 SSR HTML이라 `page.request`(raw HTTP)에 봇 UA를 실어 본다.
 */

const GOOGLEBOT_UA =
    'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';

const STRIP_HEADING = koMessage('widgets.market-issues.strip.heading');

test.describe('market issues (crawler-facing, no issues)', () => {
    test.use({ userAgent: GOOGLEBOT_UA });

    test('없는 슬러그는 404이고 이슈 본문을 내지 않는다', async ({ page }) => {
        const response = await page.request.get(
            '/market/issues/no-such-issue-20261210'
        );
        expect(response.status()).toBe(404);
        const html = await response.text();

        expect(html).not.toContain(
            koMessage('views.market-issues.reactionHeading')
        );
        expect(html).not.toContain('"@type":"Article"');
    });

    for (const [label, slug] of [
        ['대문자', 'NO-SUCH-ISSUE'],
        ['밑줄', 'no_such_issue'],
        ['너무 긴 값', `x${'-y'.repeat(60)}`],
    ] as const) {
        test(`모양이 틀린 슬러그(${label})도 404다`, async ({ page }) => {
            const response = await page.request.get(`/market/issues/${slug}`);

            expect(response.status()).toBe(404);
        });
    }

    test('영어 주소의 없는 슬러그도 404다', async ({ page }) => {
        const response = await page.request.get(
            '/en/market/issues/no-such-issue-20261210'
        );

        expect(response.status()).toBe(404);
    });

    test('이슈 주소는 사이트맵에 없다(색인 대상 이슈가 없다)', async ({
        page,
    }) => {
        const response = await page.request.get('/api/sitemap/static');
        expect(response.status()).toBe(200);

        expect(await response.text()).not.toContain('/market/issues/');
    });
});

test.describe('active issues strip (empty)', () => {
    test.use({ userAgent: GOOGLEBOT_UA });

    for (const path of ['/news', '/', '/market']) {
        test(`${path}: 이슈가 없으면 띠도 이슈 링크도 서버 HTML에 없다`, async ({
            page,
        }) => {
            const response = await page.request.get(path);
            expect(response.status()).toBe(200);
            const html = await response.text();

            expect(html).not.toContain(STRIP_HEADING);
            expect(html).not.toContain('href="/market/issues/');
        });
    }
});

test.describe('active issues strip (reader)', () => {
    test('/news에는 띠 영역이 보이지 않고 지역 카드가 첫 화면에 있다', async ({
        page,
    }) => {
        await page.goto('/news');

        await expect(
            page.getByRole('heading', { name: STRIP_HEADING })
        ).toHaveCount(0);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    });
});
