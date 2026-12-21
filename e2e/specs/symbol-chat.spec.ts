import { expectAskAiDestination } from '../support/askAi';
import { test, expect } from '../support/fixtures';

/**
 * `/[symbol]` no longer hosts its own chatbot — the floating button in the
 * bottom-right corner is now a plain link to `ai.siglens.io` with the
 * question and `ask=1` (the AI home sends it once on arrival from a click on
 * the main site, per `aiAskUrl`'s `sendOnArrival`). This spec
 * replaces the old `symbol-chat.spec.ts`, which drove a full chat round-trip
 * against `chatAction`/`FloatingChatButton` — both deleted.
 *
 * The link floats on every symbol tab except the chart tab, where the same link is
 * inline in the AI panel and the floating one is hidden (`symbol-overlays.spec.ts`), so
 * this spec uses the news tab.
 *
 * The label is the same short "AI에게 묻기" / "Ask AI" at every width (the
 * chart's AI link and the question chips use the same name). The 1600×900
 * tests pin that a wide screen shows that same label.
 *
 * The AI host (`http://ai.localhost:4300` under `.env.e2e`) comes from
 * `support/askAi.ts`.
 */
const SYMBOL = 'AAPL';
// 헤더에도 같은 이름의 "AI에게 묻기"가 있어 떠 있는 링크는 표식으로 고른다.
const FLOATING_LINK = '[data-ask-ai-fab]';
const WIDE_VIEWPORT = { width: 1600, height: 900 };

// 뉴스 탭의 떠 있는 버튼은 뉴스를 묻는다(`AskAiFab`의 탭별 질문).
const KO_QUESTION = '최근 뉴스에서 중요한 것만 정리해줘';
const EN_QUESTION = 'Sum up only the important points from recent';

test.describe('symbol page → SIGLENS AI floating link (default viewport)', () => {
    test('기본 로케일(ko)에서 ai 호스트로 질문이 미리 채워진 링크를 낸다', async ({
        page,
    }) => {
        await page.goto(`/${SYMBOL}/news`);

        const link = page.locator(FLOATING_LINK);
        await expect(link).toBeVisible();
        await expect(link).toHaveAccessibleName(/^AI에게 묻기/);
        await expectAskAiDestination(link, {
            pathname: '/',
            questionFragment: KO_QUESTION,
        });
    });

    test('비기본 로케일(en)에서는 ai 호스트 경로에도 로케일 접두사가 붙는다', async ({
        page,
    }) => {
        await page.goto(`/en/${SYMBOL}/news`);

        const link = page.locator(FLOATING_LINK);
        await expect(link).toBeVisible();
        await expect(link).toHaveAccessibleName(/^Ask AI/);
        await expectAskAiDestination(link, {
            pathname: '/en',
            questionFragment: EN_QUESTION,
        });
    });
});

test.describe('symbol page → SIGLENS AI floating link (1600px, same label)', () => {
    test.use({ viewport: WIDE_VIEWPORT });

    test('ko: 1536px 이상에서도 같은 "AI에게 묻기"가 접근성 이름이다', async ({
        page,
    }) => {
        await page.goto(`/${SYMBOL}/news`);

        const link = page.locator(FLOATING_LINK);
        await expect(link).toBeVisible();
        await expect(link).toHaveAccessibleName(/^AI에게 묻기/);
        await expectAskAiDestination(link, {
            pathname: '/',
            questionFragment: KO_QUESTION,
        });
    });

    test('en: 1536px 이상에서도 같은 "Ask AI"가 접근성 이름이다', async ({
        page,
    }) => {
        await page.goto(`/en/${SYMBOL}/news`);

        const link = page.locator(FLOATING_LINK);
        await expect(link).toBeVisible();
        await expect(link).toHaveAccessibleName(/^Ask AI/);
        await expectAskAiDestination(link, {
            pathname: '/en',
            questionFragment: EN_QUESTION,
        });
    });
});
