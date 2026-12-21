import type { Locator, Page } from '@playwright/test';
import { koMessage } from '@/shared/test-utils/koMessage';
import { test, expect } from '../support/fixtures';

/**
 * 메일 설정(`/email-report`)과 종목 화면의 알림을 회원으로 끝까지 눌러 본다(`authed` 프로젝트 — 파일 이름이
 * `playwright.config.ts`의 `ACCOUNT_SPECS`에 걸려 시드된 e2e 회원의 세션으로 돈다).
 *
 * - 정기 리포트: 받기 버튼, 스위치, 요일, 시각이 **누르는 즉시** 저장된다(저장 버튼이 없다). 새로 고친 뒤에도 값이
 *   남아 있는 것으로 저장을 확인한다.
 * - 리포트에 담기는 종목의 "상세" 스위치: 끄면 요약으로 저장되고 새로 고쳐도 꺼져 있다.
 * - 종목 헤더의 알림 버튼(종): 패널에서 스위치를 켜면 버튼에 "알림 받는 중" 설명이 붙고(이름은 "알림 받기"
 *   그대로), 메일 설정의 알림 구역에 그 항목이 생긴다. 거기서 끄면 설명이 사라진다.
 * - 종목 공포 탐욕 탭의 카드: 같은 패널을 공포 탐욕 스위치 자리로 열고, 켜면 카드와 헤더 버튼이 함께 받는 중이 된다.
 *
 * 격리: 이 회원의 정기 리포트 설정·AAPL 관심종목·AAPL 알림을 건드리는 스펙은 이것뿐이다. 테스트마다 시작할 때
 * 상태를 맞추고(리포트 꺼짐, AAPL을 관심종목에 담음, AAPL 알림 꺼짐) 끝날 때 켠 것을 끈다. 한 회원의 같은 행을
 * 차례로 바꾸므로 직렬로 돈다.
 *
 * 알림(종 버튼, 공포 탐욕 카드, 알림 구역)은 메일 속 링크를 서명하는 비밀이 서버에 있어야 열린다. 그 값이 없는
 * 환경에서는 패널이 "지금은 신청할 수 없어요"만 보이므로, 그 문구를 보면 그 테스트를 건너뛴다(조용히 통과시키지
 * 않고 건너뛴 이유를 남긴다).
 */
const SETTLE_TIMEOUT_MS = 15_000;
const REPORT_SWITCH = '정기 리포트';
const ENABLE_BUTTON = '정기 리포트 받기';
/** 알림 버튼의 이름. 받는 중이어도 바뀌지 않는다(REACT.md#AX-3). */
const BELL = '알림 받기';
/** 받는 중일 때만 버튼에 붙는 설명(`aria-describedby`). */
const BELL_ON = '알림 받는 중';
/** 종목 알림 패널의 추세·신호 쪽 스위치는 범주 다섯이고, 첫 줄(추세)만 켜도 이 종목의 항목이 켜진다. */
const CATEGORY_SWITCHES: readonly string[] = [
    '추세가 바뀔 때',
    '지지선이나 저항선을 넘을 때',
    '진입 구간이나 흐름이 깨지는 가격에 닿을 때',
    '매수 신호가 나올 때',
    '매도 신호가 나올 때',
];
const SIGNALS_SWITCH = CATEGORY_SWITCHES[0] ?? '';
const FEAR_GREED_SWITCH = '공포 탐욕 구간에 들어설 때';
const ALERTS_UNAVAILABLE = /지금은 신청할 수 없어요/;

function reportRegion(page: Page): Locator {
    return page.getByRole('region', { name: REPORT_SWITCH });
}

function alertsRegion(page: Page): Locator {
    return page.getByRole('region', { name: '알림', exact: true });
}

/** 토스트 한 줄. 화면의 다른 글자와 겹치지 않게 상태 영역 안에서 찾는다. */
function toast(page: Page, text: string): Locator {
    return page.getByRole('status').filter({ hasText: text });
}

/** 설정 화면을 열고 정기 리포트 구역이 조회를 마칠 때까지(받기 버튼이나 스위치가 보일 때까지) 기다린다. */
async function openSettings(page: Page): Promise<void> {
    await page.goto('/email-report');
    await expect(
        reportRegion(page)
            .getByRole('button', { name: ENABLE_BUTTON })
            .or(reportRegion(page).getByRole('switch', { name: REPORT_SWITCH }))
    ).toBeVisible({ timeout: SETTLE_TIMEOUT_MS });
}

/** 정기 리포트를 꺼진 상태로 맞춘다. */
async function turnReportOff(page: Page): Promise<void> {
    await openSettings(page);
    const toggle = reportRegion(page).getByRole('switch', {
        name: REPORT_SWITCH,
    });
    if (await toggle.isVisible()) {
        await toggle.click();
        await expect(toast(page, '정기 리포트를 껐어요')).toBeVisible();
    }
    await expect(
        reportRegion(page).getByRole('button', { name: ENABLE_BUTTON })
    ).toBeVisible();
}

/** AAPL을 관심종목에 담아 둔다(리포트에 담기는 종목이 한 줄 생긴다). */
async function ensureAaplWatched(page: Page): Promise<void> {
    await page.goto('/AAPL');
    const star = page.getByRole('button', { name: /^관심종목: / });
    await expect(star).toBeEnabled({ timeout: SETTLE_TIMEOUT_MS });
    if ((await star.getAttribute('aria-pressed')) !== 'true') {
        await star.click();
        await expect(star).toHaveAttribute('aria-pressed', 'true');
        // `aria-pressed`는 낙관적 갱신이라 저장 전에 켜진다. 담기 액션은 같은 클릭이 먼저 띄운 서버 액션(메일 알림
        // 제안 조회) 뒤에 줄을 서므로, 여기서 바로 다른 화면으로 가면 담기 요청이 나가지 못하고 버려진다. 저장이
        // 끝나야 뜨는 성공 토스트를 기다린다.
        await expect(toast(page, '관심종목에 담았어요')).toBeVisible({
            timeout: SETTLE_TIMEOUT_MS,
        });
    }
}

/**
 * 종목 알림 패널을 `trigger`로 열고, 스위치 화면이 뜨면 패널을 돌려준다. 서명 비밀이 없는 환경이라 패널이 신청할 수
 * 없다고만 하면 `null`이다.
 */
async function openAlertPanel(
    page: Page,
    trigger: Locator
): Promise<Locator | null> {
    await trigger.click();
    const panel = page.getByRole('dialog', { name: /알림$/ });
    await expect(panel).toBeVisible();
    const firstSwitch = panel.getByRole('switch', { name: SIGNALS_SWITCH });
    await expect(
        firstSwitch.or(panel.getByText(ALERTS_UNAVAILABLE))
    ).toBeVisible({ timeout: SETTLE_TIMEOUT_MS });
    return (await firstSwitch.isVisible()) ? panel : null;
}

/** 패널의 스위치 하나를 원하는 값으로 맞추고 저장 결과가 상태 줄에 뜰 때까지 기다린다. */
async function setPanelSwitch(
    panel: Locator,
    name: string,
    on: boolean
): Promise<void> {
    const toggle = panel.getByRole('switch', { name });
    if ((await toggle.getAttribute('aria-checked')) === String(on)) return;
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', String(on));
    await expect(panel.getByRole('status')).toHaveText(
        on ? '알림을 켰어요' : '알림을 껐어요'
    );
}

/** AAPL의 두 알림을 꺼 둔다. 알림을 쓸 수 없는 환경이면 `false`. */
async function turnAaplAlertsOff(page: Page): Promise<boolean> {
    await page.goto('/AAPL');
    const bell = page.getByRole('button', { name: BELL, exact: true });
    await expect(bell).toBeVisible({ timeout: SETTLE_TIMEOUT_MS });
    const panel = await openAlertPanel(page, bell);
    if (panel === null) return false;
    for (const name of CATEGORY_SWITCHES) {
        await setPanelSwitch(panel, name, false);
    }
    await setPanelSwitch(panel, FEAR_GREED_SWITCH, false);
    await panel.getByRole('button', { name: '닫기' }).click();
    await expect(panel).toBeHidden();
    return true;
}

test.describe('메일 설정과 종목 알림 (authed)', () => {
    test.describe.configure({ mode: 'serial', timeout: 90_000 });

    test('정기 리포트는 받기 버튼·스위치·요일·시각을 누르는 즉시 저장한다(저장 버튼 없음)', async ({
        page,
    }) => {
        await turnReportOff(page);
        const region = reportRegion(page);
        await expect(
            page.getByRole('heading', {
                level: 1,
                name: koMessage('features.mail-alert.manage'),
            })
        ).toBeVisible();
        await expect(page.getByRole('button', { name: /저장/ })).toHaveCount(0);

        // 받기 버튼 → 켜짐. 버튼이 스위치로 바뀌고 요일·시각이 열린다.
        await region.getByRole('button', { name: ENABLE_BUTTON }).click();
        await expect(toast(page, '정기 리포트를 켰어요')).toBeVisible();
        const toggle = region.getByRole('switch', { name: REPORT_SWITCH });
        await expect(toggle).toBeChecked();
        await expect(page.getByLabel('받을 시각')).toBeEnabled();

        // 시각과 요일도 바꾸는 즉시 저장된다.
        await page.getByLabel('받을 시각').selectOption('21');
        await expect(toast(page, '저장했어요')).toBeVisible();
        const friday = region.getByRole('checkbox', { name: '금' });
        const hadFriday = await friday.isChecked();
        // 체크박스는 시각적으로 숨겨져 있고 라벨 칩이 누를 자리다.
        await region.locator('label').filter({ hasText: /^금$/ }).click();
        await expect(friday).toBeChecked({ checked: !hadFriday });

        // 저장 버튼을 누른 적이 없는데 새로 고쳐도 값이 남아 있다.
        await openSettings(page);
        await expect(
            reportRegion(page).getByRole('switch', { name: REPORT_SWITCH })
        ).toBeChecked();
        await expect(page.getByLabel('받을 시각')).toHaveValue('21');
        await expect(
            reportRegion(page).getByRole('checkbox', { name: '금' })
        ).toBeChecked({ checked: !hadFriday });

        // 되돌려 둔다: 요일, 시각, 수신.
        await reportRegion(page)
            .locator('label')
            .filter({ hasText: /^금$/ })
            .click();
        await expect(
            reportRegion(page).getByRole('checkbox', { name: '금' })
        ).toBeChecked({ checked: hadFriday });
        await page.getByLabel('받을 시각').selectOption('8');
        await expect(page.getByLabel('받을 시각')).toHaveValue('8');
        await turnReportOff(page);
    });

    test('리포트에 담기는 종목의 상세 스위치는 끄면 요약으로 저장되고 새로 고쳐도 남는다', async ({
        page,
    }) => {
        await ensureAaplWatched(page);
        await openSettings(page);
        const detail = reportRegion(page).getByRole('switch', {
            name: /상세로 받기$/,
        });
        await expect(detail).toHaveCount(1, { timeout: SETTLE_TIMEOUT_MS });
        // 앞 실행이 요약으로 남겨 뒀을 수 있다 — 상세에서 시작한다.
        if (!(await detail.isChecked())) {
            await detail.click();
            await expect(detail).toBeChecked();
        }

        await detail.click();
        await expect(toast(page, '저장했어요')).toBeVisible();
        await expect(detail).not.toBeChecked();

        await openSettings(page);
        const reloaded = reportRegion(page).getByRole('switch', {
            name: /상세로 받기$/,
        });
        await expect(reloaded).not.toBeChecked({ timeout: SETTLE_TIMEOUT_MS });

        // 되돌려 둔다.
        await reloaded.click();
        await expect(reloaded).toBeChecked();
    });

    test('종목 헤더의 알림 버튼은 스위치를 켜면 받는 중이 되고, 메일 설정의 알림 구역에서 끄면 돌아온다', async ({
        page,
    }) => {
        const available = await turnAaplAlertsOff(page);
        test.skip(
            !available,
            '알림 서명 비밀이 없는 환경이라 종목 알림을 열 수 없다'
        );

        const bell = page.getByRole('button', { name: BELL, exact: true });
        await expect(bell).toHaveAccessibleDescription('');
        const panel = await openAlertPanel(page, bell);
        if (panel === null) throw new Error('알림 패널이 열리지 않았다');
        await setPanelSwitch(panel, SIGNALS_SWITCH, true);
        await panel.getByRole('button', { name: '닫기' }).click();

        // 상태가 버튼에 보인다 — 새로 고친 뒤에도.
        await expect(bell).toHaveAccessibleDescription(BELL_ON);
        await page.reload();
        await expect(bell).toHaveAccessibleDescription(BELL_ON, {
            timeout: SETTLE_TIMEOUT_MS,
        });

        // 메일 설정의 알림 구역에 그 항목이 켜진 스위치로 있고, 거기서 끄면 바로 저장된다.
        await page.goto('/email-report');
        const topic = alertsRegion(page).getByRole('switch', {
            name: /추세와 신호$/,
        });
        await expect(topic).toBeChecked({ timeout: SETTLE_TIMEOUT_MS });
        await topic.click();
        await expect(toast(page, '알림을 껐어요')).toBeVisible();
        await expect(topic).not.toBeChecked();

        await page.goto('/AAPL');
        // 받는 중 설명이 사라진다 — 상태를 읽어 온 뒤에 판정하도록 버튼이 보인 다음 잰다.
        await expect(bell).toBeVisible({ timeout: SETTLE_TIMEOUT_MS });
        await expect(bell).toHaveAccessibleDescription('', {
            timeout: SETTLE_TIMEOUT_MS,
        });
    });

    test('종목 공포 탐욕 탭의 카드는 공포 탐욕 알림을 켜고, 카드와 헤더 버튼이 함께 받는 중이 된다', async ({
        page,
    }) => {
        const available = await turnAaplAlertsOff(page);
        test.skip(
            !available,
            '알림 서명 비밀이 없는 환경이라 종목 알림을 열 수 없다'
        );

        await page.goto('/AAPL/fear-greed');
        // 헤더의 알림 버튼도 같은 이름이라 본문(main) 안의 카드 버튼으로 좁힌다.
        const card = page.getByRole('main').getByRole('button', {
            name: BELL,
            exact: true,
        });
        await expect(card).toHaveAccessibleDescription('', {
            timeout: SETTLE_TIMEOUT_MS,
        });
        const panel = await openAlertPanel(page, card);
        if (panel === null) throw new Error('알림 패널이 열리지 않았다');
        await setPanelSwitch(panel, FEAR_GREED_SWITCH, true);
        // 추세·신호 스위치는 건드리지 않았다.
        await expect(
            panel.getByRole('switch', { name: SIGNALS_SWITCH })
        ).not.toBeChecked();
        await panel.getByRole('button', { name: '닫기' }).click();

        await expect(card).toHaveAccessibleDescription(BELL_ON);
        await expect(
            page.getByRole('button', { name: BELL, exact: true })
        ).toHaveCount(2);
        for (const button of await page
            .getByRole('button', { name: BELL, exact: true })
            .all()) {
            await expect(button).toHaveAccessibleDescription(BELL_ON);
        }

        // 메일 설정에는 종목 공포 탐욕 항목이 따로 한 줄로 있다.
        await page.goto('/email-report');
        await expect(
            alertsRegion(page).getByRole('switch', { name: /공포 탐욕$/ })
        ).toBeChecked({ timeout: SETTLE_TIMEOUT_MS });

        // 되돌려 둔다.
        expect(await turnAaplAlertsOff(page)).toBe(true);
    });
});
