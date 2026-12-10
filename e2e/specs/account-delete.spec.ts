import { execSync } from 'node:child_process';
import { koMessage } from '@/shared/test-utils/koMessage';
import { test, expect } from '../support/fixtures';
import { signupThrowawayUser } from '../support/signupThrowawayUser';

/**
 * Authed-by-filename Tier 2 spec — exercises the account-deletion flow
 * (features/account-delete/ui/DeleteAccountConfirm.tsx → deleteAccountAction)
 * end to end against the real local Postgres.
 *
 * ISOLATION (critical): the file matches the `authed` project's account-*
 * routing, so it would default to the SHARED storageState (the seeded
 * e2e-auth-user). Deleting that user would break account-api-key,
 * account-auth-smoke, AND the storageState the `setup` project produced. So
 * this file OVERRIDES storageState to anonymous (test.use empty state) and
 * REGISTERS its own throwaway user inside the test via the real 3-phase signup
 * flow — the same proven steps as auth-signup.spec.ts — giving an authenticated
 * session for a user that is safe to permanently delete. The unique
 * Date.now()-suffixed email guarantees no collision across runs/workers, and
 * because the context is anonymous (not the shared user) deleting it cannot
 * affect any other spec.
 *
 * DOM contract (verified against DeleteAccountConfirm.tsx): an email-match input
 * under the "내 이메일" label; the 계정 영구 삭제 submit stays disabled until the
 * typed email equals the account email (case-insensitive, trimmed); a mismatch
 * shows the HINT_MISMATCH text. On a matching submit, deleteAccountAction
 * clears the session cookies and redirects to /.
 */
const COMPOSE = 'docker compose -f docker-compose.e2e.yml';

/** Count users with this email in the e2e Postgres (via the container's psql). */
function userCount(email: string): number {
    // Same container-psql transport as resetOAuthFixtureUser.ts: the Playwright
    // worker has no .env.e2e DATABASE_URL, so we go through the compose sidecar.
    // The email is a fixed-shape e2e address (no quotes), so the single-quoted
    // SQL literal needs no escaping. -tA strips headers/alignment to a bare int.
    const out = execSync(
        `${COMPOSE} exec -T postgres psql -U siglens -d siglens_e2e ` +
            `-v ON_ERROR_STOP=1 -tA ` +
            `-c "SELECT count(*) FROM users WHERE email = '${email}';"`,
        { encoding: 'utf8' }
    );
    return Number(out.trim());
}

test.describe('account delete (isolated throwaway user)', () => {
    // Override the shared storageState → anonymous, so we authenticate as the
    // freshly-signed-up throwaway user instead of the seeded shared user.
    test.use({ storageState: { cookies: [], origins: [] } });

    // Full signup round-trip (3 server actions) + the delete action; give ample
    // headroom over 30s under parallel load on one `next start` server.
    test.describe.configure({ timeout: 90_000 });

    test('wrong email keeps delete disabled; correct email deletes the account', async ({
        page,
    }) => {
        const email = `e2e-delete-${Date.now()}@test.com`;
        const password = 'E2eDelete1!';

        await signupThrowawayUser(page, email, password);
        expect(
            userCount(email),
            'throwaway user should exist after signup'
        ).toBe(1);

        // Drive the deletion confirm page.
        await page.goto('/account/delete');
        const emailInput = page.getByLabel(/내 이메일/);
        await expect(emailInput).toBeVisible({ timeout: 15_000 });

        const deleteButton = page.getByRole('button', {
            name: koMessage(
                'features.account-delete.DeleteAccountConfirm.009e27'
            ),
        });

        // Empty input → disabled (default hint).
        await expect(deleteButton).toBeDisabled();

        // Wrong email → still disabled + mismatch hint.
        await emailInput.fill('not-my-email@test.com');
        await expect(
            page.getByText(koMessage('entities.auth.error.deleteHintMismatch'))
        ).toBeVisible();
        await expect(deleteButton).toBeDisabled();

        // Correct email → enabled.
        await emailInput.fill(email);
        await expect(deleteButton).toBeEnabled();

        // Delete → deleteAccountAction clears cookies and redirects to /.
        await deleteButton.click();
        await page.waitForURL(
            url => url.pathname === '/' && url.search === '',
            {
                timeout: 15_000,
            }
        );

        // The user row is gone from the real DB (cascades cleared its session).
        expect(
            userCount(email),
            'throwaway user should be deleted from Postgres'
        ).toBe(0);

        // Session is no longer authed: the header shows anonymous links, not the
        // 사용자 메뉴 trigger (the auth cookies were cleared on delete).
        await expect(
            page.getByRole('button', { name: /사용자 메뉴/ })
        ).toHaveCount(0);
    });
});
