import type { Locator, Page } from '@playwright/test';
import { test, expect } from '../support/fixtures';

/**
 * Authed Tier 2 spec — exercises the BYOK API-key CRUD on /account
 * (features/api-key-management/ui/ApiKeySection.tsx, which renders one
 * features/api-key-management/ui/ProviderCard.tsx per provider) end to end
 * against the real local Postgres, with REAL AES-256-GCM encryption
 * (LLM_API_KEY_ENCRYPTION_KEY from .env.e2e) running in the save path.
 *
 * Runs in the `authed` Playwright project: the shared storageState
 * (.auth/user.json, the seeded e2e-auth-user) authenticates the request through
 * proxy.ts and account/_components/AccountContent.tsx's getCurrentUser
 * re-check. This spec only read/writes that user's `userApiKeys` rows — it
 * never deletes the user — so it leaves the shared storageState intact for the
 * other account specs.
 *
 * DOM contract (verified against the real ProviderCard.tsx, NOT the mocked
 * integration test): each provider renders a card whose header shows the
 * provider label (Anthropic → "Claude (Anthropic)") plus a 등록 안 됨/등록됨 badge.
 * An unregistered (or 재등록-editing) provider exposes a save form with an
 * `<label>API 키` input ("Claude (Anthropic) API 키") and a 저장 button; a
 * registered provider shows 재등록 + 삭제 buttons. ApiKeySection.tsx keys each
 * card by `${provider}-${isRegistered}`, so saving/deleting (each runs
 * revalidatePath('/account')) remounts the card and flips the badge without a
 * manual reload.
 *
 * Re-runnability: the Task-1 containers persist Postgres across runs, so the
 * Anthropic key may already be 등록됨 from a prior run. beforeEach normalizes the
 * provider back to 등록 안 됨 (UI delete if present) so the test always starts from a
 * known-clean state and the register→delete assertions hold deterministically.
 */
const DUMMY_KEY = 'sk-ant-e2e-dummy';
/** Timeout for the settled badge after revalidatePath remounts the card. */
const BADGE_SETTLE_TIMEOUT_MS = 45_000;
/** Timeout for auxiliary badge/heading assertions that do not involve a network round-trip. */
const BADGE_ASSERT_TIMEOUT_MS = 15_000;

/** The provider card scoped by its label heading's nearest card container. */
function anthropicCard(page: Page): Locator {
    // ProviderCard renders the label in a <span>; the card is its closest
    // rounded container. Filtering the card list by the label text is more
    // robust than positional indexing if provider order ever changes.
    //
    // 반경 클래스로 카드를 집지 않는다. 예전에는 `div.rounded-xl`이었는데
    // 반경 어휘를 세 단계로 통일하면서 `rounded-lg`가 됐고, 셀렉터가 조용히
    // 아무것도 못 찾게 됐다 — 스타일 클래스는 테스트가 기대도 되는 계약이
    // 아니라서, 제품에 전용 앵커를 두고 그걸 쓴다.
    return page.getByTestId('api-key-card-anthropic');
}

/** True once the Anthropic card shows the 등록됨 badge (registered). */
async function isRegistered(page: Page): Promise<boolean> {
    return anthropicCard(page).getByText('등록됨', { exact: true }).isVisible();
}

/**
 * Click a state-changing button (저장/삭제) and wait for the card to reach its
 * settled outcome, identified by the expected badge text (등록됨 / 등록 안 됨).
 *
 * Waiting on the OUTCOME badge rather than the transient disabled-button
 * lifecycle ("저장 중…"/"삭제 중…") eliminates two CI failure modes:
 *   (a) Fast action: the disabled button may never become visible before it
 *       disappears (the old 10 s `waitFor visible` could time out).
 *   (b) Slow RSC stream: under CI parallel DB-write load,
 *       `revalidatePath('/account')` can take >30 s to remount the card,
 *       causing the old `waitFor detached` to time out.
 * The badge is the state the caller actually cares about and is stable once
 * the RSC re-render commits — making it robust to both extremes.
 *
 * Reload fallback: if the automatic RSC remount via revalidatePath does not
 * flip the badge within BADGE_SETTLE_TIMEOUT_MS (CI revalidate latency can
 * exceed 45 s under parallel DB-write load), we fall back to a full page
 * reload and re-assert. The server action has already committed at this point,
 * so the reload reads the authoritative DB state — this only papers over
 * UI-refresh latency, NOT data correctness. A genuinely failed save/delete
 * would still show the wrong badge after reload and cause the test to fail.
 */
async function clickAndAwaitActionSettle(
    page: Page,
    card: Locator,
    button: Locator,
    expectedBadge: string
): Promise<void> {
    await button.click();
    try {
        await expect(
            card.getByText(expectedBadge, { exact: true })
        ).toBeVisible({
            timeout: BADGE_SETTLE_TIMEOUT_MS,
        });
    } catch {
        // revalidatePath UI-refresh timed out — reload to read committed state.
        await page.reload();
        await expect(
            card.getByText(expectedBadge, { exact: true })
        ).toBeVisible({
            timeout: BADGE_SETTLE_TIMEOUT_MS,
        });
    }
}

/** Delete the Anthropic key through the UI and wait for the 등록 안 됨 badge. */
async function deleteAnthropicKey(page: Page): Promise<void> {
    const card = anthropicCard(page);
    await clickAndAwaitActionSettle(
        page,
        card,
        card.getByRole('button', { name: '삭제', exact: true }),
        '등록 안 됨'
    );
}

test.describe('account API key CRUD (authed storageState)', () => {
    // Two server-action round-trips (save w/ AES encrypt, delete) plus the
    // revalidate-driven remount; give headroom over 30s under parallel load.
    test.describe.configure({ timeout: 60_000 });

    test.beforeEach(async ({ page }) => {
        await page.goto('/account');
        await expect(
            page.getByRole('heading', { level: 1, name: '계정 설정' })
        ).toBeVisible({ timeout: BADGE_ASSERT_TIMEOUT_MS });

        // Normalize to 등록 안 됨 so register→delete starts from a clean slate even
        // if a prior run (persistent DB) left the Anthropic key registered.
        if (await isRegistered(page)) {
            await deleteAnthropicKey(page);
        }
    });

    test('register an Anthropic key (등록됨) then delete it (등록 안 됨)', async ({
        page,
    }) => {
        const card = anthropicCard(page);

        // Precondition from beforeEach: starts unregistered.
        await expect(
            card.getByText('등록 안 됨', { exact: true })
        ).toBeVisible();

        // --- Register: 등록하기 opens the collapsed row, then fill + 저장. ---
        await card.getByRole('button', { name: /등록하기/ }).click();
        // The input is labelled "Claude (Anthropic) API 키" (aria-label).
        // Target the textbox role specifically: the show/hide toggle button's
        // aria-label ("API 키 보이기") also matches a bare /API 키/ pattern.
        await card.getByRole('textbox', { name: /API 키/ }).fill(DUMMY_KEY);
        // Wait for the settled 등록됨 badge — robust to both fast actions
        // (pending button never observed) and slow RSC streams under CI load.
        await clickAndAwaitActionSettle(
            page,
            card,
            card.getByRole('button', { name: '저장', exact: true }),
            '등록됨'
        );

        // revalidatePath('/account') flips the badge after the (real AES
        // encryption) save resolves; the card key change remounts it as
        // registered.
        await expect(card.getByText('등록 안 됨', { exact: true })).toHaveCount(
            0
        );

        // --- Delete: 삭제 → back to 등록 안 됨. ---
        await deleteAnthropicKey(page);
        await expect(card.getByText('등록됨', { exact: true })).toHaveCount(0);
    });
});
