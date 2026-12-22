import { expectAskAiDestination } from '../support/askAi';
import { test, expect } from '../support/fixtures';

/**
 * `/[symbol]` no longer hosts its own chatbot — "AI에게 묻기" is a plain link to
 * `ai.siglens.io` with the question and `ask=1` (the AI home sends it once on
 * arrival from a click on the main site, per `aiAskUrl`'s `sendOnArrival`).
 *
 * One button per screen: below `lg` it floats in the bottom-right corner, and from
 * `lg` up the header button (always visible there) takes the same question over, so
 * the floating one is hidden. On the chart tab the link is inline in the AI panel
 * (`symbol-overlays.spec.ts`), so this spec uses the news tab.
 *
 * The AI host (`http://ai.localhost:4300` under `.env.e2e`) comes from
 * `support/askAi.ts`.
 */
const SYMBOL = 'AAPL';
const FLOATING_LINK = '[data-ask-ai-fab]';

// 뉴스 탭의 버튼은 뉴스를 묻는다(`AskAiFab`의 탭별 질문).
const LOCALES = [
    {
        prefix: '',
        label: /^AI에게 묻기/,
        pathname: '/',
        question: '최근 뉴스에서 중요한 것만 정리해줘',
    },
    {
        prefix: '/en',
        label: /^Ask AI/,
        pathname: '/en',
        question: 'Sum up only the important points from recent',
    },
] as const;

test.describe('symbol page → SIGLENS AI: 모바일은 떠 있는 버튼', () => {
    test.use({ viewport: { width: 390, height: 844 } });

    for (const { prefix, label, pathname, question } of LOCALES) {
        test(`${prefix || '/ko'}: 보던 탭의 질문을 싣고 ai 호스트로 간다`, async ({
            page,
        }) => {
            await page.goto(`${prefix}/${SYMBOL}/news`);

            const link = page.locator(FLOATING_LINK);
            await expect(link).toBeVisible();
            await expect(link).toHaveAccessibleName(label);
            await expectAskAiDestination(link, {
                pathname,
                questionFragment: question,
            });
        });
    }
});

test.describe('symbol page → SIGLENS AI: 데스크톱은 헤더 버튼 하나', () => {
    for (const width of [1280, 1600]) {
        test.describe(`${width}px`, () => {
            test.use({ viewport: { width, height: 900 } });

            for (const { prefix, label, pathname, question } of LOCALES) {
                test(`${prefix || '/ko'}: 헤더 버튼이 보던 탭의 질문을 이어받고 떠 있는 버튼은 없다`, async ({
                    page,
                }) => {
                    await page.goto(`${prefix}/${SYMBOL}/news`);

                    const link = page
                        .getByRole('banner')
                        .getByRole('link', { name: label })
                        .filter({ visible: true });
                    await expect(link).toHaveCount(1);
                    await expect(link).toHaveAttribute('target', '_blank');
                    await expectAskAiDestination(link, {
                        pathname,
                        questionFragment: question,
                    });
                    await expect(page.locator(FLOATING_LINK)).toBeHidden();
                });
            }
        });
    }

    test('종목 화면을 떠나면 헤더 버튼은 AI 첫 화면으로 돌아간다', async ({
        page,
    }) => {
        await page.goto(`/${SYMBOL}/news`);
        const link = page
            .getByRole('banner')
            .getByRole('link', { name: /^AI에게 묻기/ })
            .filter({ visible: true });
        await expect(link).toHaveAttribute('href', /[?&]q=/);

        await page
            .getByRole('banner')
            .getByRole('link', { name: '가이드', exact: true })
            .filter({ visible: true })
            .click();
        await page.waitForURL('**/guide');
        await expect(link).not.toHaveAttribute('href', /[?&]q=/);
    });
});
