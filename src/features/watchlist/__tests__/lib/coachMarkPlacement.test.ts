// @vitest-environment happy-dom
import {
    COACH_MARK_GAP_PX,
    COACH_MARK_MAX_WIDTH_PX,
    COACH_MARK_SIDE_MIN_VIEWPORT_PX,
    COACH_MARK_START_BOUNDARY_ATTRIBUTE,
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
 * 휴대폰 실측 배치: ☆는 오른쪽 정렬 컨트롤 줄의 첫 칸이라 뒤에 공유·설정(비회원) 또는 평단 칩까지
 * 붙는다. 390px 운영 실측에서 ☆ 오른쪽 끝은 231px였다(옛 240px 말풍선의 왼쪽이 -9).
 */
const PHONE_CASES = [
    { viewport: 320, anchor: star(117, 64) },
    { viewport: 360, anchor: star(157, 64) },
    { viewport: 390, anchor: star(187, 64) },
    // ☆가 거의 왼쪽 끝까지 밀린 경우(회원: 메일·평단 칩까지 있는 줄).
    { viewport: 320, anchor: star(10, 64) },
] as const;

describe('computeCoachMarkPlacement', () => {
    describe('휴대폰 폭(320/360/390)', () => {
        it.each(PHONE_CASES)(
            '$viewport px, ☆ x=$anchor.left: 말풍선 전체가 양쪽 여백 안에 들어온다',
            ({ viewport, anchor }) => {
                const placement = computeCoachMarkPlacement(anchor, viewport);

                expect(placement.left).toBeGreaterThanOrEqual(
                    COACH_MARK_VIEWPORT_MARGIN_PX
                );
                expect(placement.left + placement.width).toBeLessThanOrEqual(
                    viewport - COACH_MARK_VIEWPORT_MARGIN_PX
                );
            }
        );

        it.each(PHONE_CASES)(
            '$viewport px, ☆ x=$anchor.left: ☆ 바로 아래에 놓인다',
            ({ viewport, anchor }) => {
                const placement = computeCoachMarkPlacement(anchor, viewport);

                expect(placement.side).toBe('below');
                expect(placement.top).toBe(anchor.bottom + COACH_MARK_GAP_PX);
            }
        );

        it('폭은 뷰포트에서 양쪽 여백만 뺀 만큼으로 넓혀 줄 수를 줄인다', () => {
            const placement = computeCoachMarkPlacement(star(187, 64), 390);

            expect(placement.width).toBe(
                Math.min(
                    COACH_MARK_MAX_WIDTH_PX,
                    390 - COACH_MARK_VIEWPORT_MARGIN_PX * 2
                )
            );
        });

        it('오른쪽 끝이 ☆ 오른쪽 끝에 맞을 수 있으면 그 자리에 둔다', () => {
            // 600px: ☆ 오른쪽 끝 560, 폭 320 → 왼쪽 240(여백 안).
            const anchor = star(516, 64);
            const placement = computeCoachMarkPlacement(anchor, 600);

            expect(placement.left + placement.width).toBe(anchor.right);
        });

        it('☆ 오른쪽 끝에 맞추면 오른쪽 여백을 넘을 때 오른쪽 여백 안으로 당긴다', () => {
            // ☆가 오른쪽 끝에 붙은 가상의 배치.
            const placement = computeCoachMarkPlacement(star(380, 64), 390);

            expect(placement.left + placement.width).toBe(
                390 - COACH_MARK_VIEWPORT_MARGIN_PX
            );
        });
    });

    describe('넓은 화면', () => {
        // 1280px 운영 실측: ☆ 오른쪽 끝 1108, 헤더 줄 y 64~108.
        const desktopStar = star(1064, 64);
        // 짧은 종목명 + 공포 탐욕 칩이 끝나는 자리(☆ 왼쪽 그룹의 내용 오른쪽 끝).
        const SHORT_TITLE_END = 320;

        /**
         * 헤더 기하(`SymbolLayoutHeader`): ☆(44px, 컨트롤 줄 높이와 같다) 아래로 `mt-3`(12) + 탭 줄
         * `h-11`(44) + `border-b`(1) + 헤더 `py-3` 아래(12)를 지나면 타임프레임 줄이 시작한다.
         * 위로는 헤더 `py-3` 위(12)가 있다.
         */
        const TIMEFRAME_ROW_BELOW_STAR_PX = 12 + 44 + 1 + 12;
        const HEADER_PADDING_ABOVE_STAR_PX = 12;
        const TAB_GAP_BELOW_STAR_PX = 12;
        const wideHeight = coachMarkHeightPx(COACH_MARK_WIDE_MAX_LINES);

        it('1280px: 왼쪽 그룹 내용과 겹치지 않으면 ☆ 왼쪽에 세로 가운데로 놓는다', () => {
            const placement = computeCoachMarkPlacement(
                desktopStar,
                1280,
                SHORT_TITLE_END
            );

            expect(placement.side).toBe('start');
            expect(placement.width).toBe(COACH_MARK_WIDE_WIDTH_PX);
            expect(placement.left + placement.width).toBe(
                desktopStar.left - COACH_MARK_GAP_PX
            );
            expect(placement.left).toBeGreaterThanOrEqual(
                SHORT_TITLE_END + COACH_MARK_GAP_PX
            );
            expect(placement.top).toBe(
                (desktopStar.top + desktopStar.bottom) / 2
            );
        });

        it('☆ 왼쪽에 놓인 두 줄 말풍선은 헤더 위 여백과 탭 줄 사이 간격 안에 든다', () => {
            const placement = computeCoachMarkPlacement(
                desktopStar,
                1280,
                SHORT_TITLE_END
            );
            const top = placement.top - wideHeight / 2;
            const bottom = placement.top + wideHeight / 2;

            expect(top).toBeGreaterThanOrEqual(
                desktopStar.top - HEADER_PADDING_ABOVE_STAR_PX
            );
            expect(bottom).toBeLessThanOrEqual(
                desktopStar.bottom + TAB_GAP_BELOW_STAR_PX
            );
        });

        it('1024px 회원 헤더: 긴 종목명·칩이 말풍선 자리까지 오면 ☆ 아래로 간다', () => {
            // 컨트롤이 많은 회원 헤더: ☆가 1024 − 16 − (5칸×44 + 4×8) = 756.
            const memberStar = star(756, 64);
            const longTitleEnd = 500;
            const placement = computeCoachMarkPlacement(
                memberStar,
                1024,
                longTitleEnd
            );

            expect(placement.side).toBe('below');
        });

        it('같은 1024px 회원 헤더라도 왼쪽 그룹 내용이 짧으면 ☆ 왼쪽에 놓는다', () => {
            const memberStar = star(756, 64);
            const placement = computeCoachMarkPlacement(memberStar, 1024, 300);

            expect(placement.side).toBe('start');
            expect(placement.left).toBeGreaterThanOrEqual(
                300 + COACH_MARK_GAP_PX
            );
        });

        it('☆ 아래로 간 두 줄 말풍선은 타임프레임 줄에 닿지 않고 뷰포트 여백 안에 든다', () => {
            const memberStar = star(756, 64);
            const placement = computeCoachMarkPlacement(memberStar, 1024, 700);

            expect(placement.side).toBe('below');
            expect(placement.width).toBe(COACH_MARK_WIDE_WIDTH_PX);
            expect(placement.top + wideHeight).toBeLessThanOrEqual(
                memberStar.bottom + TIMEFRAME_ROW_BELOW_STAR_PX
            );
            expect(placement.left).toBeGreaterThanOrEqual(
                COACH_MARK_VIEWPORT_MARGIN_PX
            );
            expect(placement.left + placement.width).toBeLessThanOrEqual(
                1024 - COACH_MARK_VIEWPORT_MARGIN_PX
            );
        });

        it('lg 경계 바로 아래 폭에서는 ☆ 왼쪽이 비어 있어도 아래에 놓는다(왼쪽은 종목 제목)', () => {
            const viewport = COACH_MARK_SIDE_MIN_VIEWPORT_PX - 1;
            const placement = computeCoachMarkPlacement(
                star(viewport - 300, 64),
                viewport,
                0
            );

            expect(placement.side).toBe('below');
        });

        it('왼쪽 그룹을 모르면(표식 없음) 뷰포트 여백만 본다', () => {
            const anchor = star(
                COACH_MARK_WIDE_WIDTH_PX +
                    COACH_MARK_GAP_PX +
                    COACH_MARK_VIEWPORT_MARGIN_PX,
                64
            );

            expect(computeCoachMarkPlacement(anchor, 1280).side).toBe('start');
            expect(
                computeCoachMarkPlacement(
                    {
                        ...anchor,
                        left: anchor.left - 1,
                        right: anchor.right - 1,
                    },
                    1280
                ).side
            ).toBe('below');
        });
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
        const anchorRect = star(187, 64);
        const { bubble } = mountBubble(anchorRect);

        const detach = attachCoachMarkPlacement(bubble);
        const expected = computeCoachMarkPlacement(anchorRect, 390);

        expect(bubble.dataset.side).toBe('below');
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
            .mockReturnValue(390);
        const { bubble } = mountBubble(star(1064, 64));
        const detach = attachCoachMarkPlacement(bubble);
        expect(bubble.dataset.side).toBe('below');

        width.mockReturnValue(1280);
        window.dispatchEvent(new Event('resize'));
        expect(bubble.dataset.side).toBe('start');

        detach?.();
        width.mockReturnValue(390);
        window.dispatchEvent(new Event('resize'));
        expect(bubble.dataset.side).toBe('start');
        vi.restoreAllMocks();
    });

    it('☆ 왼쪽 그룹 표식의 내용 끝을 재서, 자리가 없으면 넓은 화면에서도 ☆ 아래에 놓는다', () => {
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
        expect(bubble.dataset.side).toBe('below');

        contentEnd.mockReturnValue(300);
        window.dispatchEvent(new Event('resize'));
        expect(bubble.dataset.side).toBe('start');
        detach?.();
        vi.restoreAllMocks();
    });
});
