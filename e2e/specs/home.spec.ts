import { koMessage } from '@/shared/test-utils/koMessage';
import { test, expect } from '../support/fixtures';

/**
 * Home page (`/`) — Tier 3 render + search-nav outcomes.
 *
 * Asserts the stable, data-independent markers the landing page emits from RSC:
 *   - the hero h1 (marketing copy, no FMP/LLM dependency);
 *   - the always-present header ticker search (scoped to the banner landmark —
 *     the same combobox is also rendered in the hero panel, so an unscoped query
 *     would be a strict-mode violation; see smoke.spec.ts);
 *   - searching a symbol lands on the server-rendered symbol page (search
 *     short-circuits to the seeded AAPL row under E2E, never a real API);
 *   - the hero has no quick-link row; the former destinations stay reachable
 *     from the header nav and footer (no orphaned pages).
 *
 * Chromium-only (no @webkit tag): a desktop render/search check. The mobile PWA
 * banner is covered by pwa-install.spec.ts.
 */
test.describe('home page', () => {
    // 홈에서는 히어로 검색이 주인공이라 헤더 검색을 CSS로 숨긴다(`globals.css`의 `[data-header-search]`).
    // 그래서 홈의 검색은 히어로(`#search`)에서 찾는다.
    test('renders the hero and the hero ticker search', async ({ page }) => {
        await page.goto('/');

        await expect(
            page.getByRole('heading', {
                level: 1,
                name: /종목 하나를 넣으면 지켜볼 가격대를 정리해 드려요\s*시그렌즈\(SIGLENS\)/,
            })
        ).toBeVisible();

        await expect(
            page.locator('#search').getByRole('combobox', {
                name: koMessage(
                    'features.ticker-search.TickerAutocomplete.30cf1e'
                ),
            })
        ).toBeVisible();
    });

    /**
     * 문서에 `data-home-hero-search` 표식이 있으면 헤더 검색은 숨고, 오른쪽 묶음(내비·계정)은 오른쪽 끝에 남는다.
     * 규칙은 `globals.css`의 `body:has()` 한 줄이라 jsdom으로는 볼 수 없어 실제 브라우저에서 본다.
     */
    test('hides the header search on home and keeps the right-hand group', async ({
        page,
    }) => {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto('/');
        // 표식은 홈 히어로의 검색 래퍼가 서버 HTML에 단다.
        await expect(page.locator('[data-home-hero-search]')).toHaveCount(1);

        const banner = page.getByRole('banner');
        await expect(
            banner.getByRole('combobox', {
                name: koMessage(
                    'features.ticker-search.TickerAutocomplete.30cf1e'
                ),
            })
        ).toBeHidden();
        const nav = banner.getByRole('navigation', {
            name: koMessage('widgets.layout.HeaderNav.5281d7'),
        });
        await expect(nav).toBeVisible();
        // 검색이 사라져도 내비는 로고 쪽으로 무너지지 않는다(오른쪽 묶음의 `ml-auto`).
        const box = await nav.boundingBox();
        expect(box?.x ?? 0).toBeGreaterThan(1440 / 2);
    });

    test('searching a symbol navigates to its rendered symbol page', async ({
        page,
    }) => {
        await page.goto('/');

        const search = page.locator('#search').getByRole('combobox', {
            name: koMessage('features.ticker-search.TickerAutocomplete.30cf1e'),
        });
        await search.fill('aapl');
        await search.press('Enter');

        await page.waitForURL('**/AAPL');
        await expect(
            page.getByRole('heading', { level: 1, name: /AAPL/ })
        ).toBeVisible();
    });

    /**
     * 히어로 빠른 이동 줄을 없앤 뒤에도 그 목적지(시장, 공포 탐욕, 뉴스, 경제)가 홈에서 링크로 이어져야
     * 고아 페이지가 되지 않는다. 헤더 내비는 드롭다운이라 서버 HTML의 링크를 푸터에서 센다.
     */
    test('히어로 빠른 이동 줄을 없애도 주요 목적지는 푸터 링크로 남는다', async ({
        page,
    }) => {
        await page.goto('/');

        for (const href of [
            '/market',
            '/market/kr',
            '/fear-greed',
            '/news/us',
            '/economy',
        ]) {
            await expect(
                page.getByRole('contentinfo').locator(`a[href="${href}"]`),
                `푸터에 ${href} 링크가 하나 있어야 한다`
            ).toHaveCount(1);
        }
    });

    /**
     * 처음 온 사람이 스크롤하기 전에 실제 결과 한 장을 본다 — 제목, 검색 다음에 종목 카드가 첫 화면 안에 다 들어온다.
     * 390x664는 iPhone 13·14의 Safari에서 주소창이 보일 때의 화면이다.
     */
    test('모바일 첫 화면에 종목 카드 한 장이 다 들어온다', async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 664 });
        await page.goto('/');
        await page.evaluate(() => document.fonts.ready);

        const card = page
            .getByRole('region', {
                name: koMessage('app.home.analysisCards.heading'),
            })
            .getByRole('link')
            .first();
        await expect(card).toBeVisible();
        const box = await card.boundingBox();
        expect(box).not.toBeNull();
        expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(664);
    });

    /**
     * 카드는 보이는 장수만큼 묶어서 넘어가고, 보이는 카드의 이름표를 모두 짚는다. PC에서 세 장이 보이는데 이름표 하나만 짚고 한 장씩
     * 밀면 그 카드만 보는 중인 것처럼 읽힌다(2026-12-22 운영자 요청). 카드 폭과 이름표의 분기는 CSS라 단위 테스트가 보지 못한다.
     */
    for (const { name, width, height, shown } of [
        { name: '모바일', width: 390, height: 664, shown: 1 },
        { name: '태블릿', width: 820, height: 1180, shown: 2 },
        { name: 'PC', width: 1440, height: 900, shown: 3 },
    ]) {
        test(`${name}: 종목 카드가 ${shown}장씩 보이고 그 이름표를 함께 짚는다`, async ({
            page,
        }) => {
            await page.setViewportSize({ width, height });
            await page.goto('/');
            const region = page.getByRole('region', {
                name: koMessage('app.home.analysisCards.heading'),
            });
            // 저절로 넘어가면 세는 동안 바뀐다. 먼저 멈춘다.
            await region
                .getByRole('button', {
                    name: koMessage(
                        'widgets.home.HomeCardCarousel.autoAdvance'
                    ),
                })
                .click();
            /** 화면 안에 다 들어온 카드와 짚인 이름표의 순번. */
            const read = () =>
                region.evaluate(section => {
                    const [chips, cards] = section.querySelectorAll('ul');
                    const positions = (
                        list: Element | undefined,
                        matches: (item: Element) => boolean
                    ) =>
                        [...(list?.children ?? [])].flatMap((item, index) =>
                            matches(item) ? [index] : []
                        );
                    return {
                        cards: positions(cards, item => {
                            const { left, right } =
                                item.getBoundingClientRect();
                            return left >= 0 && right <= window.innerWidth;
                        }),
                        chips: positions(chips, item => {
                            const chip = item.querySelector('button');
                            return (
                                chip !== null &&
                                getComputedStyle(chip).fontWeight === '600'
                            );
                        }),
                    };
                });
            const first = Array.from({ length: shown }, (_, index) => index);
            await expect.poll(read).toEqual({ cards: first, chips: first });

            // 아직 보이지 않는 첫 이름표를 누르면 그 카드부터 한 묶음이 보인다.
            await region
                .getByRole('list', {
                    name: koMessage('widgets.home.HomeCardCarousel.stocks'),
                })
                .getByRole('button')
                .nth(shown)
                .click();
            const second = first.map(index => index + shown);
            await expect.poll(read).toEqual({ cards: second, chips: second });
        });
    }

    /**
     * 인기 종목은 접힌 줄 안에서 시장 탭 하나로 묶여 있다. 기본은 미국 주식이고, 탭을 바꾸면 한국 종목이 보이고
     * 미국 종목은 숨는다(둘 다 서버 HTML에는 있다 — 단위 테스트가 링크 집합을 고정한다).
     */
    test('인기 종목 탭을 한국 주식으로 바꾸면 한국 종목이 보이고 미국 종목은 숨는다', async ({
        page,
    }) => {
        await page.goto('/');
        const popular = page.locator('#popular');

        await expect(popular.locator('a[href="/AAPL"]')).toBeHidden();
        await popular.locator('summary').click();
        await expect(popular.locator('a[href="/AAPL"]')).toBeVisible();
        await popular
            .getByRole('tab', {
                name: koMessage('app.home.todayMarket.marketKr'),
            })
            .click();

        await expect(popular.locator('a[href="/005930.KS"]')).toBeVisible();
        await expect(popular.locator('a[href="/AAPL"]')).toBeHidden();
    });

    test('모바일에서 "모든 업종 보기"를 누르면 접힌 업종 카드가 펼쳐진다', async ({
        page,
    }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto('/');
        const popular = page.locator('#popular');
        const titles = popular.locator(
            '[role="tabpanel"]:not([hidden]) h3:visible'
        );

        await popular.locator('summary').click();
        await expect(titles).toHaveCount(3);
        const button = popular.getByRole('button', {
            name: koMessage('widgets.home.PopularTickers.expand'),
        });
        await button.click();

        await expect(button).toHaveCount(0);
        await expect(
            popular.getByRole('button', { name: '접기' })
        ).toHaveAttribute('aria-expanded', 'true');
        // 접힌 PC 화면이 보이는 6장보다 많다 — 숨은 업종이 모두 펼쳐졌다.
        expect(await titles.count()).toBeGreaterThan(6);
    });

    /** FAQ 줄을 펼치면 첫 문항(브랜드 소개 답변)만 열려 있고, 나머지는 누르면 열린다. */
    test('FAQ 줄을 펼치면 첫 문항만 열려 있고 세 번째 문항은 눌러서 연다', async ({
        page,
    }) => {
        await page.goto('/');
        const items = page.locator('ul[aria-labelledby="faq-heading"] details');

        await expect(items.first()).toBeHidden();
        await page.locator('#faq-heading').click();
        await expect(items.first()).toBeVisible();
        await expect(items.first()).toHaveJSProperty('open', true);
        await expect(items.nth(2)).toHaveJSProperty('open', false);

        await items.nth(2).locator('summary').click();
        await expect(items.nth(2)).toHaveJSProperty('open', true);
    });

    /**
     * 페이지 길이 소프트 상한 — 섹션이 다시 부풀어 오르는 것을 잡는다.
     *
     * 상한은 WP-25 목표치(메일 카드 꺼짐 기준 모바일 5,500px, 데스크톱 3,600px)다. E2E 픽스처에는 오늘의
     * 신호가 없어 실제보다 짧게 나온다. CI가 첫 실측값을 보고하면 그 값 + 15%로 조인다(측정값은 아래
     * `console.log`와 테스트 첨부에 남는다).
     *
     * 2026-12-12 운영자 결정: 홈 "시황" 구역은 시장마다 최근 3세션의 장 시작 전·장 마감 글을 모두 싣고(시장당 최대 6줄),
     * 종목 레이더 카드는 홈에서 빼 헤더 시황 메뉴로 옮긴다. 직전 CI 실측은 모바일 5,666px·데스크톱 3,728px였다.
     *
     * 실제 홈은 시황 구역이 최대 12줄까지 늘어나지만 E2E 픽스처에는 발행된 글이 한 편뿐이라(`support/marketDailySeed.ts`)
     * CI 실측은 그보다 짧다. 운영자 요청은 상한을 늘리는 쪽이어서 낮추지 않고 직전 값(모바일 5,700px·데스크톱 3,740px)을
     * 그대로 둔다. 더 풍성해진 구역을 위한 여유로 의도한 값이다.
     *
     * 2026-12-22 운영자 요청: 예시 카드 한 장을 넘겨 보는 종목 카드 10장으로 바꾸고, 찾아볼 때만 읽는 구역(지난 시황, 가격대
     * 산정 방식, 기법 목록, 인기 종목, FAQ)을 접힌 줄로 모았다. 로컬 실측 모바일 2,930px·데스크톱 2,363px에 15%를 더해 조인다.
     */
    for (const { name, width, height, ceiling } of [
        { name: 'mobile 390x844', width: 390, height: 844, ceiling: 3400 },
        { name: 'desktop 1440x900', width: 1440, height: 900, ceiling: 2750 },
    ]) {
        test(`페이지 길이가 ${name}에서 상한 이하다`, async ({
            page,
        }, testInfo) => {
            await page.setViewportSize({ width, height });
            await page.goto('/');
            await page.evaluate(() => document.fonts.ready);
            const total = await page.evaluate(
                () => document.documentElement.scrollHeight
            );

            console.log(
                `[home length] ${name}: ${total}px (ceiling ${ceiling})`
            );
            await testInfo.attach('home-length', {
                body: `${name}: ${total}px (ceiling ${ceiling})`,
                contentType: 'text/plain',
            });
            expect(total).toBeLessThanOrEqual(ceiling);
        });
    }
});

/**
 * 홈 공유 카드는 `(home)/opengraph-image.tsx` 파일 컨벤션이 낸다. 메타데이터가 옛 공용
 * `/og-image.png`를 함께 선언하면 `og:image`가 둘이 되어 크롤러가 어느 쪽을 고를지 모른다 —
 * 단위 테스트는 `generateMetadata` 반환값만 보므로, 빌드된 HTML에서 한 장인지 확인한다.
 */
test.describe('home share card', () => {
    /*
     * 이미지 URL 모양은 Next 소스에서 정했다. 파일이 `(home)` 라우트 그룹 아래라
     * `getMetadataRouteSuffix`(next/dist/lib/metadata/get-metadata-route.js)가 부모 경로
     * 해시를 붙여 `opengraph-image-xxxxxx`가 되고, twitter 카드는 별도 라우트
     * `twitter-image-yyyyyy`다. 동적 이미지라 캐시 무효화용 `?hash` 쿼리가 붙을 수 있다.
     * ko는 접두사가 없는 로케일이지만 Next가 매칭된 라우트 경로(`/ko/…`)로 URL을 만든다
     * (src/proxy.ts의 메타데이터 이미지 주석). 소스만으로 ko 모양을 확정할 수 없어
     * `/…`와 `/ko/…` 두 모양을 모두 받는다.
     */
    for (const { path, prefix } of [
        { path: '/', prefix: '(/ko)?' },
        { path: '/en', prefix: '/en' },
    ]) {
        const card = (name: string) =>
            new RegExp(`^https?://[^/]+${prefix}/${name}-[0-9a-z]+(\\?.*)?$`);

        test(`${path}: og:image와 twitter:image가 홈 카드 하나씩이다`, async ({
            page,
        }) => {
            await page.goto(path);

            const og = page.locator('meta[property="og:image"]');
            const twitter = page.locator('meta[name="twitter:image"]');
            await expect(og).toHaveCount(1);
            await expect(twitter).toHaveCount(1);
            await expect(og).toHaveAttribute(
                'content',
                card('opengraph-image')
            );
            await expect(twitter).toHaveAttribute(
                'content',
                card('twitter-image')
            );
            await expect(og).not.toHaveAttribute('content', /og-image\.png/);
            await expect(
                page.locator('meta[property="og:image:type"]')
            ).toHaveAttribute('content', 'image/png');
        });
    }

    test('다른 페이지는 공용 og-image.png를 그대로 쓴다', async ({ page }) => {
        await page.goto('/about');

        await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
            'content',
            /\/og-image\.png/
        );
    });
});
