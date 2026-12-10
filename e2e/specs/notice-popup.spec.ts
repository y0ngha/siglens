import type { Page } from '@playwright/test';
import { koMessage } from '@/shared/test-utils/koMessage';
import { test, expect } from '../support/fixtures';
import { seedNotices } from '../support/noticeSeeder';

/**
 * 공지 팝업 (`NoticePopup`) E2E — Tier 3 클라이언트 행동.
 *
 * `notices` 테이블 행을 per-test로 직접 시딩하고 afterEach에서 삭제해
 * 테스트 간 독립성을 보장한다. localStorage(siglens_dismissed_notices_v1)는
 * beforeEach에서 초기화해 dismiss 상태 누출을 차단한다.
 *
 * NoticePopup 동작 요약:
 *   - 마운트 시 `GET /api/notices?locale=` 호출 → 경로 매칭 + dismiss 필터 후 큐
 *   - "닫기" 버튼 / Esc / 배경 클릭 = 임시 닫기(머리의 X 버튼은 없앴다 — 닫는 버튼은 하나)
 *     (localStorage에 저장되지 않으므로 다음 방문 시 재노출)
 *   - "다시 보지 않기" = id를 localStorage(`siglens_dismissed_notices_v1`)에 영구 저장
 *     → 다음 방문에서도 표시 안 됨
 *   - pathPattern = null이면 전역(모든 경로), '/market'이면 해당 경로에서만 표시
 *
 * 관련 테스트 ID:
 *   - notice-modal-content  (data-testid)
 *   - notice-modal-backdrop (data-testid)
 */

/** 테스트 UUID — 실제 공지와 충돌하지 않을 임의 고정값. */
const GLOBAL_NOTICE_ID = '11111111-e2e1-4000-8000-000000000001';
const PATH_NOTICE_ID = '22222222-e2e2-4000-8000-000000000002';
const LONG_NOTICE_ID = '66666666-e2e6-4000-8000-000000000006';

/** 시드 공지를 실 공지보다 항상 먼저 띄우기 위한 높은 우선순위. */
const E2E_HIGH_PRIORITY = 99;
/** 85dvh를 확실히 초과시키는 섹션 수 — 본문이 모달 높이를 넘겨 회귀를 재현할 만큼 길어야 한다. */
const LONG_BODY_SECTION_COUNT = 40;
/**
 * 모달 높이가 뷰포트 대비 이 비율 이하인지 본다. CSS 제약은 `max-h-[85dvh]`(0.85)이지만,
 * `dvh`(동적 뷰포트)와 `window.innerHeight`의 의미가 모바일에서 달라(주소창 노출 시 dvh <
 * innerHeight) 0.85로 단언하면 거짓 실패가 날 수 있다. 약간의 버퍼(0.87)로 "뷰포트를 넘지
 * 않는다"는 본질을 안정적으로 검증한다.
 */
const VIEWPORT_FIT_RATIO = 0.87;
/** scrollHeight > clientHeight 판정 시 서브픽셀 반올림 오차를 흡수하는 임계값(px). */
const SCROLL_THRESHOLD_PX = 5;

/**
 * 85dvh를 확실히 초과하도록 충분히 긴 마크다운 본문(헤딩/단락/리스트/코드 반복).
 * 이 길이가 핵심 — 본문이 모달 높이를 넘겨 푸터가 밀려나는 회귀를 재현할 수 있어야 한다.
 */
const LONG_BODY = Array.from(
    { length: LONG_BODY_SECTION_COUNT },
    (_, i) =>
        `### 섹션 ${i + 1}\n\n매우 긴 공지 본문의 ${i + 1}번째 문단입니다. 본문만 스크롤되고 푸터 버튼은 고정되어야 합니다.\n\n- 항목 A-${i + 1}\n- 항목 B-${i + 1}\n\n\`code-${i + 1}\``
).join('\n\n');

/**
 * Matches DISMISSED_NOTICES_STORAGE_KEY in src/widgets/notice-popup/utils/noticeStorage.ts.
 * Playwright 스펙은 src의 server-only 체인을 import할 수 없어 리터럴을 복제한다.
 * noticeStorage.ts에서 키를 바꾸면 이 값도 함께 갱신할 것 (update both if changed).
 *
 * 저장 키에 포맷 버전이 들어간다(src/widgets/notice-popup/utils/noticeStorage.ts).
 * 값은 `{ v: 1, ids: [...] }` 형태이며, 버전 없는 구 키는 읽기만 지원한다.
 */
const DISMISSED_KEY = 'siglens_dismissed_notices_v1';
const LEGACY_DISMISSED_KEY = 'siglens_dismissed_notices';

/** 하이드레이션 전에 쏜 이벤트는 리스너가 없어 사라진다 — 그 창을 덮을 만큼 반복한다. */
const REVEAL_DISPATCH_ATTEMPTS = 15;
const REVEAL_DISPATCH_INTERVAL_MS = 200;

/**
 * 공지 팝업은 **첫 상호작용**(pointerdown·keydown·scroll·pointermove·touchstart·wheel)
 * 에야 마운트된다(`useDeferredReveal`) — 검색 유입의 첫 화면을 가리는 인터스티셜이 되지
 * 않기 위해서다(2026-09 구글 정책 감사 L21). 상호작용이 전혀 없으면 30초 뒤 유휴 시점에
 * 뜨는데(`NOTICE_IDLE_FALLBACK_MS`, Lighthouse 측정 창 밖), E2E가 그걸 기다리면
 * 테스트마다 30초를 버리고 "표시되지 않는다" 단언은 지연 때문에 통과해 버린다.
 * 그래서 상호작용을 명시적으로 만들어 준다.
 *
 * 한 번만 쏘면 안 된다 — 리스너는 하이드레이션 뒤 effect에서 붙으므로 `goto`가 끝난
 * 직후에 쏜 이벤트는 사라질 수 있다. 예전엔 8초 폴백이 그 유실을 덮었지만 이제
 * 폴백이 30초라, 리스너가 붙을 때까지 짧은 간격으로 반복한다(모달이 뜨면 즉시 멈춘다).
 */
async function gotoAndReveal(page: Page, path: string): Promise<void> {
    await page.goto(path);
    await reveal(page);
}

/** 새로고침 뒤처럼 이미 도착한 페이지에서 첫 상호작용을 만든다(`gotoAndReveal` JSDoc). */
async function reveal(page: Page): Promise<void> {
    // waitForFunction이 간격마다 predicate를 다시 돌리므로 이벤트가 반복해서 나간다.
    // 모달이 안 뜨는 시나리오에서는 timeout이 정상 종료다.
    await page
        .waitForFunction(
            () => {
                window.dispatchEvent(new Event('pointerdown'));
                return (
                    document.querySelector(
                        '[data-testid="notice-modal-content"]'
                    ) !== null
                );
            },
            undefined,
            {
                polling: REVEAL_DISPATCH_INTERVAL_MS,
                timeout: REVEAL_DISPATCH_ATTEMPTS * REVEAL_DISPATCH_INTERVAL_MS,
            }
        )
        .catch(() => undefined);
}

test.describe('공지 팝업', () => {
    // localStorage를 초기화해 이전 테스트의 dismiss 상태가 남지 않도록 함.
    test.beforeEach(async ({ page }) => {
        await page.goto('/');
        await page.evaluate(
            keys => {
                for (const key of keys) localStorage.removeItem(key);
            },
            [DISMISSED_KEY, LEGACY_DISMISSED_KEY]
        );
    });

    /**
     * 1. 활성 전역 공지 시딩 → `notice-modal-content` 표시
     */
    test.describe('활성 공지 표시', () => {
        let cleanup: () => Promise<void>;

        test.beforeEach(async () => {
            cleanup = await seedNotices([
                {
                    id: GLOBAL_NOTICE_ID,
                    title: 'E2E 공지 테스트 제목',
                    body: 'E2E 공지 본문입니다.',
                    pathPattern: null, // 전역
                    priority: E2E_HIGH_PRIORITY,
                },
            ]);
        });

        test.afterEach(async () => {
            await cleanup?.();
        });

        test('활성 공지가 시딩되면 / 방문 시 모달이 표시된다', async ({
            page,
        }) => {
            await gotoAndReveal(page, '/');

            const modal = page.getByTestId('notice-modal-content');
            await expect(modal).toBeVisible();
            await expect(modal).toContainText('E2E 공지 테스트 제목');
        });
    });

    /**
     * 2. "다시 보지 않기" → localStorage에 저장 → 새로고침 후 미표시
     */
    test.describe('다시 보지 않기 영구 dismiss', () => {
        let cleanup: () => Promise<void>;

        test.beforeEach(async () => {
            cleanup = await seedNotices([
                {
                    id: GLOBAL_NOTICE_ID,
                    title: 'E2E 공지 테스트 제목',
                    body: 'E2E 공지 본문입니다.',
                    pathPattern: null,
                    priority: E2E_HIGH_PRIORITY,
                },
            ]);
        });

        test.afterEach(async () => {
            await cleanup?.();
        });

        test('"다시 보지 않기" 클릭 시 모달이 닫히고, 새로고침 후 재표시되지 않는다', async ({
            page,
        }) => {
            await gotoAndReveal(page, '/');

            const modal = page.getByTestId('notice-modal-content');
            await expect(modal).toBeVisible();

            await page
                .getByRole('button', {
                    name: koMessage('widgets.notice-popup.NoticePopup.e83def'),
                })
                .click();

            await expect(modal).not.toBeVisible();

            // localStorage에 ID가 저장됐는지 확인
            const stored = await page.evaluate(
                key => localStorage.getItem(key),
                DISMISSED_KEY
            );
            expect(stored).not.toBeNull();
            const parsed = JSON.parse(stored!) as { v: number; ids: string[] };
            expect(parsed.v).toBe(1);
            expect(parsed.ids).toContain(GLOBAL_NOTICE_ID);

            // 새로고침 후에도 모달이 나타나지 않아야 함
            await page.reload();
            await expect(
                page.getByTestId('notice-modal-content')
            ).not.toBeVisible();
        });
    });

    /**
     * 3. "닫기" 임시 닫기 → 새로고침 후 재표시
     */
    test.describe('닫기 임시 dismiss', () => {
        let cleanup: () => Promise<void>;

        test.beforeEach(async () => {
            cleanup = await seedNotices([
                {
                    id: GLOBAL_NOTICE_ID,
                    title: 'E2E 공지 테스트 제목',
                    body: 'E2E 공지 본문입니다.',
                    pathPattern: null,
                    priority: E2E_HIGH_PRIORITY,
                },
            ]);
        });

        test.afterEach(async () => {
            await cleanup?.();
        });

        test('"닫기" 클릭 시 모달이 닫히고, 새로고침 후 다시 표시된다', async ({
            page,
        }) => {
            await gotoAndReveal(page, '/');

            const modal = page.getByTestId('notice-modal-content');
            await expect(modal).toBeVisible();

            // Playwright의 name은 기본 부분 일치라 "닫기"를 품은 다른 이름까지 잡힐 수 있다.
            // 하단 "닫기" 버튼만 겨냥하도록 exact 매칭을 쓴다.
            await page
                .getByRole('button', { name: '닫기', exact: true })
                .click();

            await expect(modal).not.toBeVisible();

            // 임시 닫기는 localStorage에 절대 기록하지 않는다.
            const stored = await page.evaluate(
                key => localStorage.getItem(key),
                DISMISSED_KEY
            );
            expect(stored).toBeNull();

            // 새로고침 후 (첫 상호작용이 오면) 모달이 다시 표시됨
            await page.reload();
            await reveal(page);
            await expect(
                page.getByTestId('notice-modal-content')
            ).toBeVisible();
        });
    });

    /**
     * 4. 경로 타겟팅 — pathPattern='/market'인 공지는
     *    `/`에서 표시 안 되고, `/market`에서만 표시됨
     */
    test.describe('경로 타겟팅', () => {
        let cleanup: () => Promise<void>;

        test.beforeEach(async () => {
            cleanup = await seedNotices([
                {
                    id: PATH_NOTICE_ID,
                    title: 'E2E 마켓 전용 공지',
                    body: '마켓 페이지에서만 보이는 공지입니다.',
                    pathPattern: '/market',
                    priority: E2E_HIGH_PRIORITY,
                },
            ]);
        });

        test.afterEach(async () => {
            await cleanup?.();
        });

        test('pathPattern="/market" 공지는 / 에서 표시되지 않는다', async ({
            page,
        }) => {
            await gotoAndReveal(page, '/');
            await expect(
                page.getByTestId('notice-modal-content')
            ).not.toBeVisible();
        });

        test('pathPattern="/market" 공지는 /market 에서 표시된다', async ({
            page,
        }) => {
            await gotoAndReveal(page, '/market');

            const modal = page.getByTestId('notice-modal-content');
            await expect(modal).toBeVisible();
            await expect(modal).toContainText('E2E 마켓 전용 공지');
        });
    });

    /**
     * 5. 비노출 조건 — is_active=false / starts_at 미래 / ends_at 과거인 공지는
     *    DB에 존재하더라도 클라이언트에 노출되지 않아야 한다.
     */
    test.describe('비노출 조건', () => {
        // 각 테스트가 고유 UUID를 사용해 기존 GLOBAL/PATH id와 충돌하지 않도록 한다.
        const INACTIVE_ID = '33333333-e2e3-4000-8000-000000000003';
        const FUTURE_ID = '44444444-e2e4-4000-8000-000000000004';
        const EXPIRED_ID = '55555555-e2e5-4000-8000-000000000005';

        let cleanup: () => Promise<void>;

        test.afterEach(async () => {
            await cleanup?.();
        });

        test('is_active=false 공지는 / 에서 표시되지 않는다', async ({
            page,
        }) => {
            cleanup = await seedNotices([
                {
                    id: INACTIVE_ID,
                    title: 'E2E 비활성 공지',
                    body: '비활성 공지입니다.',
                    pathPattern: null,
                    priority: E2E_HIGH_PRIORITY,
                    isActive: false,
                },
            ]);

            await gotoAndReveal(page, '/');
            await expect(
                page.getByTestId('notice-modal-content')
            ).not.toBeVisible();
        });

        test('starts_at이 미래인 공지는 / 에서 표시되지 않는다', async ({
            page,
        }) => {
            cleanup = await seedNotices([
                {
                    id: FUTURE_ID,
                    title: 'E2E 미래 시작 공지',
                    body: '아직 시작 전인 공지입니다.',
                    pathPattern: null,
                    priority: E2E_HIGH_PRIORITY,
                    startsAt: new Date(Date.now() + 86400000).toISOString(),
                },
            ]);

            await gotoAndReveal(page, '/');
            await expect(
                page.getByTestId('notice-modal-content')
            ).not.toBeVisible();
        });

        test('ends_at이 과거인 공지는 / 에서 표시되지 않는다', async ({
            page,
        }) => {
            cleanup = await seedNotices([
                {
                    id: EXPIRED_ID,
                    title: 'E2E 만료된 공지',
                    body: '이미 종료된 공지입니다.',
                    pathPattern: null,
                    priority: E2E_HIGH_PRIORITY,
                    endsAt: new Date(Date.now() - 86400000).toISOString(),
                },
            ]);

            await gotoAndReveal(page, '/');
            await expect(
                page.getByTestId('notice-modal-content')
            ).not.toBeVisible();
        });
    });

    /**
     * 6. 긴 본문 오버플로우 — 본문이 모달 높이를 초과해도 모달은 뷰포트(85dvh)를 넘지 않고,
     *    본문(notice-body-scroller)만 내부 스크롤되며, 푸터("닫기") 버튼은 화면 밖으로
     *    밀리지 않고 뷰포트 안에 남아야 한다(PR #562 회귀 가드).
     *    jsdom은 레이아웃/overflow를 측정하지 못하므로 이 시각적 동작은 여기(Playwright)에서만
     *    검증된다 — 단위 테스트(NoticePopup.test.tsx)는 구조 불변식만 단언한다.
     */
    test.describe('@webkit 긴 본문 오버플로우 — 본문만 스크롤, 푸터 버튼 고정', () => {
        let cleanup: () => Promise<void>;

        test.beforeEach(async () => {
            cleanup = await seedNotices([
                {
                    id: LONG_NOTICE_ID,
                    title: 'E2E 긴 공지',
                    body: LONG_BODY,
                    pathPattern: null,
                    priority: E2E_HIGH_PRIORITY,
                },
            ]);
        });

        test.afterEach(async () => {
            await cleanup?.();
        });

        // @webkit은 describe와 test 제목 양쪽에 둔다 — webkit 프로젝트가 grep: /@webkit/로
        // 전체 제목을 매칭하기 때문(데스크톱 Chrome + iPhone14 모바일 Safari 양쪽 실행).
        test('@webkit 긴 본문 공지에서 모달은 뷰포트를 넘지 않고, 본문만 스크롤되며, "닫기" 버튼이 뷰포트 안에 보인다', async ({
            page,
        }) => {
            await gotoAndReveal(page, '/');

            const modal = page.getByTestId('notice-modal-content');
            await expect(modal).toBeVisible();

            // 1) 본문이 아무리 길어도 모달은 뷰포트(85dvh 제약)를 넘지 않는다.
            const fitsViewport = await modal.evaluate((el, ratio) => {
                const r = el.getBoundingClientRect();
                return (
                    r.height <= window.innerHeight * ratio &&
                    r.top >= -1 &&
                    r.bottom <= window.innerHeight + 1
                );
            }, VIEWPORT_FIT_RATIO);
            expect(fitsViewport).toBe(true);

            // 2) 본문 스크롤 영역이 내부적으로 스크롤 가능하다(콘텐츠가 잘리지 않고 스크롤로 접근).
            const scroller = page.getByTestId('notice-body-scroller');
            const canScrollBody = await scroller.evaluate(
                (el, threshold) =>
                    el.scrollHeight > el.clientHeight + threshold,
                SCROLL_THRESHOLD_PX
            );
            expect(canScrollBody).toBe(true);

            // 3) 핵심 회귀: 긴 본문이 푸터를 밀어내지 않아 "닫기" 버튼이 뷰포트 안에 보인다.
            //    name 부분일치를 피하려고 exact로 하단 버튼만 겨냥.
            await expect(
                page.getByRole('button', { name: '닫기', exact: true })
            ).toBeInViewport();
        });
    });
});
