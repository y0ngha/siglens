import { koMessage } from '@/shared/test-utils/koMessage';
import { test, expect } from '../support/fixtures';

/**
 * Contact dialog — Tier 3 interactive outcome.
 *
 * Contact is NOT a route: the Footer renders a "문의하기" trigger (ContactDialog)
 * that opens a role="dialog" containing the ContactForm (title/email/content).
 * The submit action (submitContactAction) persists via DrizzleContactRepository
 * to the LOCAL e2e Postgres — no external service, so nothing extra to fake. A
 * successful submit swaps the form for the SuccessNotice panel (success text +
 * the submit button gone), which we assert as the user outcome — plus that an
 * invalid (empty) submit does NOT succeed (the form stays open).
 *
 * Chromium-only: a desktop interaction check.
 */
test.describe('contact dialog', () => {
    test('submitting the contact form shows the success notice', async ({
        page,
    }) => {
        await page.goto('/');

        await page
            .getByRole('button', { name: koMessage('shared.ui.misc.contact') })
            .click();

        const dialog = page.getByRole('dialog');
        await expect(dialog).toBeVisible();

        await dialog.getByLabel('제목').fill('E2E 문의 제목');
        await dialog.getByLabel('이메일').fill('e2e-contact@test.com');
        await dialog
            .getByLabel('문의 내용')
            .fill('E2E 자동화 문의 내용입니다.');

        await dialog
            .getByRole('button', {
                name: koMessage('features.contact-form.ContactForm.4de00c'),
            })
            .click();

        await expect(
            page.getByText(
                koMessage('features.contact-form.ContactSubmittedNotice.820d69')
            )
        ).toBeVisible();
        // 성공 안내가 오버레이가 아니라 form을 실제로 대체했음을 보장.
        await expect(
            dialog.getByRole('button', {
                name: koMessage('features.contact-form.ContactForm.4de00c'),
            })
        ).toHaveCount(0);
    });

    test('an empty submit does not succeed', async ({ page }) => {
        await page.goto('/');

        await page
            .getByRole('button', { name: koMessage('shared.ui.misc.contact') })
            .click();

        const dialog = page.getByRole('dialog');
        await expect(dialog).toBeVisible();

        await dialog
            .getByRole('button', {
                name: koMessage('features.contact-form.ContactForm.4de00c'),
            })
            .click();

        await expect(
            page.getByText(
                koMessage('features.contact-form.ContactSubmittedNotice.820d69')
            )
        ).toHaveCount(0);
        await expect(
            dialog.getByRole('button', {
                name: koMessage('features.contact-form.ContactForm.4de00c'),
            })
        ).toBeVisible();
    });
});
