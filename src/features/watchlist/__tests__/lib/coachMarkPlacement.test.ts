// @vitest-environment happy-dom
import {
    COACH_MARK_GAP_PX,
    COACH_MARK_MAX_WIDTH_PX,
    COACH_MARK_SIDE_MIN_VIEWPORT_PX,
    COACH_MARK_START_BOUNDARY_ATTRIBUTE,
    COACH_MARK_START_MIN_WIDTH_PX,
    COACH_MARK_VIEWPORT_MARGIN_PX,
    COACH_MARK_WIDE_MAX_LINES,
    COACH_MARK_WIDE_WIDTH_PX,
    attachCoachMarkPlacement,
    coachMarkHeightPx,
    computeCoachMarkPlacement,
    type CoachMarkAnchorRect,
} from '@/features/watchlist/lib/coachMarkPlacement';

/** 크기 44px(`size-11`) ☆ 버튼의 사각형. */
function star(left: number, top: number): CoachMarkAnchorRect {
    return { left, top, right: left + 44, bottom: top + 44 };
}

/**
 * 휴대폰 배치: ☆는 오른쪽 정렬 컨트롤 줄(☆·알림·더보기, 44px씩 8px 간격, 오른쪽 `px-4`)의 첫 칸이다.
 * 390px 로컬 실측에서 ☆ 왼쪽 끝은 226, 헤더 줄 y 64~108이었다.
 */
const PHONE_STAR = { 390: star(226, 64), 360: star(196, 64) } as const;
/** 짧은 종목명(넷플릭스)과 공포 탐욕 칩 둘째 줄이 끝나는 자리. */
const PHONE_TITLE_END = 106;

/**
 * 헤더 기하(`SymbolLayoutHeader`): ☆(44px, 컨트롤 줄 높이와 같다) 위로 헤더 `py-3`(12), 아래로 `mt-3`(12)
 * 뒤에 탭 줄이 시작한다.
 */
const HEADER_PADDING_ABOVE_STAR_PX = 12;
const TAB_GAP_BELOW_STAR_PX = 12;
const twoLineHeight = coachMarkHeightPx(COACH_MARK_WIDE_MAX_LINES);

/** ☆ 왼쪽에 세로 가운데로 놓인 말풍선이 헤더 줄 위아래 여백 안에 드는가(탭 줄을 덮지 않는가). */
function expectWithinHeaderRow(
    placement: ReturnType<typeof computeCoachMarkPlacement>,
    anchor: CoachMarkAnchorRect
): void {
    expect(placement.side).toBe('start');
    expect(placement.top - twoLineHeight / 2).toBeGreaterThanOrEqual(
        anchor.top - HEADER_PADDING_ABOVE_STAR_PX
    );
    expect(placement.top + twoLineHeight / 2).toBeLessThanOrEqual(
        anchor.bottom + TAB_GAP_BELOW_STAR_PX
    );
}

describe('computeCoachMarkPlacement', () => {
    describe('휴대폰 폭', () => {
        it.each([390, 360] as const)(
            '%ipx: ☆ 왼쪽 같은 줄에 놓아 아래 탭 줄을 덮지 않는다',
            viewport => {
                const anchor = PHONE_STAR[viewport];
                const placement = computeCoachMarkPlacement(
                    anchor,
                    viewport,
                    PHONE_TITLE_END
                );

                expectWithinHeaderRow(placement, anchor);
                expect(placement.left + placement.width).toBe(
                    anchor.left - COACH_MARK_GAP_PX
                );
                expect(placement.left).toBeGreaterThanOrEqual(
                    COACH_MARK_VIEWPORT_MARGIN_PX
                );
                expect(placement.width).toBeGreaterThanOrEqual(
                    COACH_MARK_START_MIN_WIDTH_PX
                );
            }
        );

        it('제목 옆 자리가 모자라면 뷰포트 여백까지 넓혀 제목 위에 겹친다', () => {
            const placement = computeCoachMarkPlacement(
                PHONE_STAR[390],
                390,
                PHONE_TITLE_END
            );

            expect(placement.left).toBe(COACH_MARK_VIEWPORT_MARGIN_PX);
            expect(placement.left).toBeLessThan(PHONE_TITLE_END);
        });

        it('최소 폭도 안 나오면(320px, 컨트롤이 많은 회원 헤더) ☆ 아래에서 양쪽 여백 안에 둔다', () => {
            for (const anchor of [star(156, 64), star(10, 64)]) {
                const placement = computeCoachMarkPlacement(anchor, 320);

                expect(placement.side).toBe('below');
                expect(placement.top).toBe(anchor.bottom + COACH_MARK_GAP_PX);
                expect(placement.left).toBeGreaterThanOrEqual(
                    COACH_MARK_VIEWPORT_MARGIN_PX
                );
                expect(placement.left + placement.width).toBeLessThanOrEqual(
                    320 - COACH_MARK_VIEWPORT_MARGIN_PX
                );
            }
        });
    });

    describe('넓은 화면', () => {
        // 1280px 운영 실측: ☆ 오른쪽 끝 1108, 헤더 줄 y 64~108.
        const desktopStar = star(1064, 64);
        // 짧은 종목명 + 공포 탐욕 칩이 끝나는 자리(☆ 왼쪽 그룹의 내용 오른쪽 끝).
        const SHORT_TITLE_END = 320;

        it('1280px: 왼쪽 그룹 내용과 겹치지 않는 최대 폭으로 ☆ 왼쪽에 세로 가운데로 놓는다', () => {
            const placement = computeCoachMarkPlacement(
                desktopStar,
                1280,
                SHORT_TITLE_END
            );

            expectWithinHeaderRow(placement, desktopStar);
            expect(placement.width).toBe(COACH_MARK_WIDE_WIDTH_PX);
            expect(placement.left + placement.width).toBe(
                desktopStar.left - COACH_MARK_GAP_PX
            );
            expect(placement.left).toBeGreaterThanOrEqual(
                SHORT_TITLE_END + COACH_MARK_GAP_PX
            );
        });

        it('1024px 회원 헤더: 제목 옆 자리가 최대 폭보다 좁으면 그 폭으로 줄여 제목을 가리지 않는다', () => {
            // 컨트롤이 많은 회원 헤더: ☆가 1024 − 16 − (5칸×44 + 4×8) = 756.
            const memberStar = star(756, 64);
            const placement = computeCoachMarkPlacement(memberStar, 1024, 500);

            expectWithinHeaderRow(placement, memberStar);
            expect(placement.left).toBe(500 + COACH_MARK_GAP_PX);
            expect(placement.width).toBeLessThan(COACH_MARK_WIDE_WIDTH_PX);
        });

        it('긴 종목명이 ☆ 바로 옆까지 오면 아래로 내려가지 않고 제목 위에 겹친다', () => {
            const memberStar = star(756, 64);
            const placement = computeCoachMarkPlacement(memberStar, 1024, 700);

            expectWithinHeaderRow(placement, memberStar);
            expect(placement.width).toBe(COACH_MARK_WIDE_WIDTH_PX);
        });

        it('왼쪽 그룹을 모르면(표식 없음) 뷰포트 여백만 본다', () => {
            const anchor = star(
                COACH_MARK_WIDE_WIDTH_PX +
                    COACH_MARK_GAP_PX +
                    COACH_MARK_VIEWPORT_MARGIN_PX,
                64
            );

            expect(computeCoachMarkPlacement(anchor, 1280)).toMatchObject({
                side: 'start',
                left: COACH_MARK_VIEWPORT_MARGIN_PX,
            });
        });
    });

    it('lg 경계에서 최대 폭만 바뀐다(좁은 화면 320, 넓은 화면 400)', () => {
        const below = COACH_MARK_SIDE_MIN_VIEWPORT_PX - 1;
        expect(
            computeCoachMarkPlacement(star(below - 500, 64), below, 0).width
        ).toBe(COACH_MARK_MAX_WIDTH_PX);
        expect(
            computeCoachMarkPlacement(
                star(COACH_MARK_SIDE_MIN_VIEWPORT_PX - 500, 64),
                COACH_MARK_SIDE_MIN_VIEWPORT_PX,
                0
            ).width
        ).toBe(COACH_MARK_WIDE_WIDTH_PX);
    });
});

describe('attachCoachMarkPlacement', () => {
    function mountBubble(anchorRect: CoachMarkAnchorRect) {
        const anchor = document.createElement('div');
        anchor.getBoundingClientRect = () =>
            ({
                ...anchorRect,
                width: anchorRect.right - anchorRect.left,
                height: anchorRect.bottom - anchorRect.top,
                x: anchorRect.left,
                y: anchorRect.top,
                toJSON: () => ({}),
            }) as DOMRect;
        const bubble = document.createElement('div');
        anchor.appendChild(bubble);
        document.body.appendChild(anchor);
        return { anchor, bubble };
    }

    afterEach(() => {
        document.body.innerHTML = '';
    });

    it('앵커 기준 상대 좌표와 폭을 CSS 변수로, 배치를 data-side로 쓴다', () => {
        vi.spyOn(
            document.documentElement,
            'clientWidth',
            'get'
        ).mockReturnValue(390);
        const anchorRect = star(226, 64);
        const { bubble } = mountBubble(anchorRect);

        const detach = attachCoachMarkPlacement(bubble);
        const expected = computeCoachMarkPlacement(anchorRect, 390);

        expect(bubble.dataset.side).toBe('start');
        expect(bubble.style.getPropertyValue('--coach-left')).toBe(
            `${expected.left - anchorRect.left}px`
        );
        expect(bubble.style.getPropertyValue('--coach-top')).toBe(
            `${expected.top - anchorRect.top}px`
        );
        expect(bubble.style.getPropertyValue('--coach-width')).toBe(
            `${expected.width}px`
        );
        detach?.();
        vi.restoreAllMocks();
    });

    it('뷰포트 크기가 바뀌면 다시 놓고, 해제 뒤에는 따라가지 않는다', () => {
        const width = vi
            .spyOn(document.documentElement, 'clientWidth', 'get')
            .mockReturnValue(190);
        // ☆ 왼쪽 폭 184: 190px 뷰포트에서는 최대 폭(174)이 최소 폭보다 작아 아래, 390px에서는 왼쪽.
        const { bubble } = mountBubble(star(200, 64));
        const detach = attachCoachMarkPlacement(bubble);
        expect(bubble.dataset.side).toBe('below');

        width.mockReturnValue(390);
        window.dispatchEvent(new Event('resize'));
        expect(bubble.dataset.side).toBe('start');

        detach?.();
        width.mockReturnValue(190);
        window.dispatchEvent(new Event('resize'));
        expect(bubble.dataset.side).toBe('start');
        vi.restoreAllMocks();
    });

    it('☆ 왼쪽 그룹 표식의 내용 끝을 재서, 자리가 있으면 그 내용과 겹치지 않게 놓는다', () => {
        vi.spyOn(
            document.documentElement,
            'clientWidth',
            'get'
        ).mockReturnValue(1280);
        const group = document.createElement('div');
        group.setAttribute(COACH_MARK_START_BOUNDARY_ATTRIBUTE, '');
        document.body.appendChild(group);
        const contentEnd = vi.fn(() => 900);
        vi.spyOn(document, 'createRange').mockReturnValue({
            selectNodeContents: vi.fn(),
            getBoundingClientRect: () => ({ right: contentEnd() }) as DOMRect,
        } as unknown as Range);
        const { bubble } = mountBubble(star(1064, 64));

        const detach = attachCoachMarkPlacement(bubble);

        expect(contentEnd).toHaveBeenCalled();
        // 제목 옆 자리(1056 − 908 = 148)가 최소 폭보다 좁다 → 최대 폭으로 제목 위에 겹친다.
        expect(bubble.style.getPropertyValue('--coach-width')).toBe(
            `${COACH_MARK_WIDE_WIDTH_PX}px`
        );

        contentEnd.mockReturnValue(800);
        window.dispatchEvent(new Event('resize'));
        // 1056 − 808 = 248: 제목 옆 폭으로 줄인다.
        expect(bubble.style.getPropertyValue('--coach-width')).toBe('248px');
        expect(bubble.dataset.side).toBe('start');
        detach?.();
        vi.restoreAllMocks();
    });
});
