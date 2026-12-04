/**
 * ☆ 코치 마크 말풍선의 자리 계산. 말풍선 문구 길이에 묶인 오프셋 없이 뷰포트, 앵커(☆) 사각형,
 * ☆ 왼쪽 헤더 그룹의 내용 오른쪽 끝만으로 정한다(DESIGN.md#DS-6, #DS-8).
 *
 * **아래의 탭 줄을 덮지 않는 것이 먼저다.** ☆ 바로 아래는 차트·종합·뉴스 탭 줄이라, 거기 놓으면
 * 말풍선이 떠 있는 동안 탭을 누를 수 없었다(390px 실측). 그래서 폭이 되면 늘 ☆ 왼쪽, 같은 줄에
 * 세로 가운데로 놓는다. 두 줄 말풍선은 헤더 줄 위아래 여백(`py-3`, `mt-3`) 안에 들어 탭 줄에 닿지 않는다.
 * - 왼쪽 그룹(종목 제목·공포 탐욕 칩)의 내용과 겹치지 않는 폭이 `COACH_MARK_START_MIN_WIDTH_PX` 이상이면
 *   그 폭(최대: 넓은 화면 `COACH_MARK_WIDE_WIDTH_PX`, 그 밖 `COACH_MARK_MAX_WIDTH_PX`)으로 놓는다.
 * - 모자라면(휴대폰, 긴 종목명) 뷰포트 여백까지 넓혀 왼쪽 그룹 위에 겹친다. 그 그룹은 누르는 컨트롤이
 *   아니고(차트 탭의 제목은 링크가 아니며 칩은 `role="img"`), 말풍선은 1회 안내라 닫으면 제목이 돌아온다.
 * - 그래도 최소 폭이 안 나오면(320px 폰, 컨트롤이 많은 회원 헤더) ☆ 아래로 간다. 이때도 말풍선 본문은
 *   누름을 통과시켜(`pointer-events-none`, `WatchlistCoachMark`) 아래 탭을 누를 수 있다.
 * 아래 배치의 가로는 ☆ 오른쪽 끝에 맞추되 양쪽 `COACH_MARK_VIEWPORT_MARGIN_PX` 안으로 clamp한다.
 */

/** 말풍선과 뷰포트 가장자리 사이 최소 여백. */
export const COACH_MARK_VIEWPORT_MARGIN_PX = 8;
/** 말풍선과 ☆(또는 ☆ 왼쪽 그룹의 내용) 사이 간격. */
export const COACH_MARK_GAP_PX = 8;
/** 좁은 화면의 말풍선 최대 폭. */
export const COACH_MARK_MAX_WIDTH_PX = 320;
/** 넓은 화면의 말풍선 최대 폭. 문구 영역은 폭에서 테두리·좌우 패딩·닫기 버튼·간격을 뺀 약 342px이다. */
export const COACH_MARK_WIDE_WIDTH_PX = 400;
/** ☆ 왼쪽 배치(최소 폭 이상)에서 문구가 차지하는 최대 줄 수. */
export const COACH_MARK_WIDE_MAX_LINES = 2;
/** 넓은 화면 최대 폭(`COACH_MARK_WIDE_WIDTH_PX`)을 쓰는 최소 뷰포트 폭(Tailwind `lg`). */
export const COACH_MARK_SIDE_MIN_VIEWPORT_PX = 1024;
/**
 * ☆ 왼쪽에 놓는 최소 폭. 360px 폰(☆ 왼쪽 끝 196)에서도 ☆ 왼쪽에 들어가는 값이다. 이 폭이면 문구 영역이
 * 약 110px이라 네 로케일 문구(가장 긴 en 약 210px)가 두 줄에 끝난다 — 두 줄 높이(`coachMarkHeightPx(2)`,
 * 57px)여야 44px 헤더 줄 위아래 12px 여백 안에 든다. 문구를 늘리면 이 기하가 깨진다.
 */
export const COACH_MARK_START_MIN_WIDTH_PX = 176;

/**
 * 말풍선 세로 치수 — `WatchlistCoachMark`의 `text-xs leading-relaxed`(12px × 1.625), `py-2`, `border`와
 * 같은 값이다(`WatchlistCoachMark.dom-fast.test.tsx`가 클래스를 고정한다).
 */
export const COACH_MARK_LINE_HEIGHT_PX = 19.5;
export const COACH_MARK_PADDING_Y_PX = 8;
export const COACH_MARK_BORDER_PX = 1;

/** 문구가 `lines`줄일 때 말풍선 높이(px). */
export function coachMarkHeightPx(lines: number): number {
    return (
        lines * COACH_MARK_LINE_HEIGHT_PX +
        COACH_MARK_PADDING_Y_PX * 2 +
        COACH_MARK_BORDER_PX * 2
    );
}

/**
 * ☆ 왼쪽 헤더 그룹(종목 제목·공포 탐욕 칩)에 붙는 표식. 말풍선은 폭이 되면 이 그룹의 **내용** 오른쪽
 * 끝보다 오른쪽에 놓아 제목을 가리지 않는다.
 */
export const COACH_MARK_START_BOUNDARY_ATTRIBUTE =
    'data-coach-mark-start-boundary';

export interface CoachMarkAnchorRect {
    left: number;
    top: number;
    right: number;
    bottom: number;
}

/**
 * `start`: ☆ 왼쪽, `top`은 ☆의 세로 가운데(말풍선이 `translateY(-50%)`로 맞춘다).
 * `below`: ☆ 아래, `top`은 말풍선 윗변.
 */
export type CoachMarkSide = 'start' | 'below';

/** 뷰포트 좌표의 말풍선 자리. */
export interface CoachMarkPlacement {
    side: CoachMarkSide;
    left: number;
    top: number;
    width: number;
}

function clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), max);
}

/**
 * @param startBoundary ☆ 왼쪽 그룹의 내용 오른쪽 끝(뷰포트 x). 모르면 생략하고, 그때는 뷰포트
 *   여백만 본다.
 */
export function computeCoachMarkPlacement(
    anchor: CoachMarkAnchorRect,
    viewportWidth: number,
    startBoundary?: number
): CoachMarkPlacement {
    const isWide = viewportWidth >= COACH_MARK_SIDE_MIN_VIEWPORT_PX;
    const maxWidth = Math.min(
        isWide ? COACH_MARK_WIDE_WIDTH_PX : COACH_MARK_MAX_WIDTH_PX,
        viewportWidth - COACH_MARK_VIEWPORT_MARGIN_PX * 2
    );
    const startRight = anchor.left - COACH_MARK_GAP_PX;
    const clearLeft = Math.max(
        COACH_MARK_VIEWPORT_MARGIN_PX,
        startBoundary === undefined ? 0 : startBoundary + COACH_MARK_GAP_PX
    );
    const clearWidth = startRight - clearLeft;
    const startWidth = Math.min(
        maxWidth,
        clearWidth >= COACH_MARK_START_MIN_WIDTH_PX
            ? clearWidth
            : startRight - COACH_MARK_VIEWPORT_MARGIN_PX
    );
    if (startWidth >= COACH_MARK_START_MIN_WIDTH_PX) {
        return {
            side: 'start',
            left: startRight - startWidth,
            top: (anchor.top + anchor.bottom) / 2,
            width: startWidth,
        };
    }
    return {
        side: 'below',
        left: clamp(
            anchor.right - maxWidth,
            COACH_MARK_VIEWPORT_MARGIN_PX,
            viewportWidth - COACH_MARK_VIEWPORT_MARGIN_PX - maxWidth
        ),
        top: anchor.bottom + COACH_MARK_GAP_PX,
        width: maxWidth,
    };
}

/**
 * 표식이 붙은 ☆ 왼쪽 그룹의 **내용** 오른쪽 끝. 그룹 상자는 `flex-1`이라 ☆까지 늘어나므로 상자가
 * 아니라 내용 범위(Range)를 잰다. 말줄임으로 잘린 제목은 잘리기 전 폭으로 잡혀 넉넉한 쪽으로
 * 틀린다(제목 옆 자리가 모자란 것으로 보고 제목 위에 겹쳐 놓는다). 표식이 없으면 `undefined`.
 */
function measureStartBoundary(): number | undefined {
    const group = document.querySelector(
        `[${COACH_MARK_START_BOUNDARY_ATTRIBUTE}]`
    );
    if (group === null) return undefined;
    const range = document.createRange();
    range.selectNodeContents(group);
    return range.getBoundingClientRect().right;
}

/**
 * 말풍선(`bubble`)을 그 부모(☆를 감싼 `relative` 앵커)를 기준으로 놓고, 뷰포트 크기나 ☆ 줄의
 * 배치가 바뀌면 다시 놓는다. 값은 CSS 변수와 `data-side`로만 쓴다(REACT.md#TW-1) — 말풍선은
 * `data-side`가 생길 때까지 `invisible`이라 자리 잡기 전의 위치로 그려지지 않는다(DS-6).
 * 반환값은 리스너 해제 함수다(React 19 ref 콜백 cleanup). 붙일 앵커가 없으면 아무것도 하지 않는다.
 */
export function attachCoachMarkPlacement(
    bubble: HTMLElement | null
): (() => void) | undefined {
    // React 19는 cleanup을 돌려주는 ref 콜백을 해제 때 null로 다시 부르지 않지만, 타입상 null이 온다.
    const anchor = bubble?.parentElement ?? null;
    if (bubble === null || anchor === null) return undefined;

    const place = (): void => {
        const rect = anchor.getBoundingClientRect();
        // 스크롤바 폭을 뺀 실제 보이는 폭.
        const viewportWidth = document.documentElement.clientWidth;
        const placement = computeCoachMarkPlacement(
            rect,
            viewportWidth,
            measureStartBoundary()
        );
        bubble.style.setProperty(
            '--coach-left',
            `${placement.left - rect.left}px`
        );
        bubble.style.setProperty(
            '--coach-top',
            `${placement.top - rect.top}px`
        );
        bubble.style.setProperty('--coach-width', `${placement.width}px`);
        bubble.dataset.side = placement.side;
    };

    place();
    window.addEventListener('resize', place);
    // ☆는 오른쪽 정렬 컨트롤 줄의 첫 칸이라, 뒤 칸(평단 칩 등)이 늦게 나타나면 크기 변화 없이
    // 왼쪽으로 밀린다. 그 줄(앵커의 부모)의 크기 변화로 다시 놓는다.
    const observer =
        typeof ResizeObserver === 'undefined'
            ? null
            : new ResizeObserver(place);
    observer?.observe(anchor);
    if (anchor.parentElement !== null) observer?.observe(anchor.parentElement);

    return () => {
        window.removeEventListener('resize', place);
        observer?.disconnect();
    };
}
