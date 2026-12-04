// @vitest-environment happy-dom
import {
    COACH_MARK_MAX_WIDTH_PX,
    COACH_MARK_VIEWPORT_MARGIN_PX,
    attachCoachMarkPlacement,
    computeCoachMarkMaxWidth,
} from '@/features/watchlist/lib/coachMarkPlacement';

/**
 * 휴대폰 배치: ☆는 오른쪽 정렬 컨트롤 줄(☆·알림·더보기, 44px씩 8px 간격, 오른쪽 `px-4`)의 첫 칸이다.
 * ☆ 오른쪽 끝 = 뷰포트 폭 − 16 − 44 − 8 − 44 − 8.
 */
const starRight = (viewport: number): number => viewport - 16 - 104;

describe('computeCoachMarkMaxWidth', () => {
    it.each([360, 390, 430, 1280])(
        '%ipx: 상한 220px가 ☆ 오른쪽 끝부터 왼쪽 여백 안에 들어간다',
        viewport => {
            const right = starRight(viewport);
            const width = computeCoachMarkMaxWidth(right);
            expect(width).toBe(COACH_MARK_MAX_WIDTH_PX);
            expect(right - width).toBeGreaterThanOrEqual(
                COACH_MARK_VIEWPORT_MARGIN_PX
            );
        }
    );

    it('☆ 왼쪽 자리가 상한보다 좁으면(320px 회원 헤더) 왼쪽 여백까지로 줄인다', () => {
        expect(computeCoachMarkMaxWidth(150)).toBe(
            150 - COACH_MARK_VIEWPORT_MARGIN_PX
        );
    });

    it('자리가 없으면 음수가 아니라 0이다', () => {
        expect(computeCoachMarkMaxWidth(4)).toBe(0);
    });
});

describe('attachCoachMarkPlacement', () => {
    function mountBubble(right: () => number) {
        const anchor = document.createElement('div');
        anchor.getBoundingClientRect = () =>
            ({
                left: right() - 44,
                right: right(),
                top: 64,
                bottom: 108,
                width: 44,
                height: 44,
                x: right() - 44,
                y: 64,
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

    it('폭 상한을 CSS 변수로 쓰고, 정한 뒤에 data-placed를 단다', () => {
        const { bubble } = mountBubble(() => 240);

        const detach = attachCoachMarkPlacement(bubble);

        expect(bubble.style.getPropertyValue('--coach-max-width')).toBe(
            `${computeCoachMarkMaxWidth(240)}px`
        );
        expect(bubble.hasAttribute('data-placed')).toBe(true);
        detach?.();
    });

    it('뷰포트 크기가 바뀌면 다시 정하고, 해제 뒤에는 따라가지 않는다', () => {
        let right = 150;
        const { bubble } = mountBubble(() => right);
        const detach = attachCoachMarkPlacement(bubble);
        expect(bubble.style.getPropertyValue('--coach-max-width')).toBe(
            '142px'
        );

        right = 300;
        window.dispatchEvent(new Event('resize'));
        expect(bubble.style.getPropertyValue('--coach-max-width')).toBe(
            '220px'
        );

        detach?.();
        right = 150;
        window.dispatchEvent(new Event('resize'));
        expect(bubble.style.getPropertyValue('--coach-max-width')).toBe(
            '220px'
        );
    });

    it('부모가 없으면 아무것도 하지 않는다', () => {
        expect(attachCoachMarkPlacement(document.createElement('div'))).toBe(
            undefined
        );
        expect(attachCoachMarkPlacement(null)).toBe(undefined);
    });
});
