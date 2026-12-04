/**
 * ☆ 코치 마크 툴팁의 폭 계산. 말풍선은 ☆ 바로 아래에 ☆ 오른쪽 끝에 맞춰 놓이고(CSS `right-0 top-full`), 꼬리가
 * ☆ 가운데를 가리킨다. 오른쪽에 맞춰 왼쪽으로 자라므로 넘칠 수 있는 쪽은 왼쪽뿐이다 — 그래서 자리는 CSS가 정하고
 * 여기서는 폭 상한만 정한다: `COACH_MARK_MAX_WIDTH_PX`와 "☆ 오른쪽 끝에서 뷰포트 왼쪽 여백까지" 중 작은 값이다
 * (DESIGN.md#DS-6, #DS-8 — 문구 길이에 묶인 오프셋이 없다). 360px 폰에서 ☆ 오른쪽 끝은 240이라 상한 220px가
 * 그대로 들어가고, 문구는 한 줄로 끝난다.
 *
 * 말풍선은 자기 누름을 받아 닫히기만 한다(`WatchlistCoachMark`) — 걸친 탭 줄 자리를 눌러도 그 탭은 열리지 않고,
 * 말풍선 밖의 탭 줄은 그대로 눌린다.
 */

/** 말풍선과 뷰포트 가장자리 사이 최소 여백. */
export const COACH_MARK_VIEWPORT_MARGIN_PX = 8;
/** 말풍선 최대 폭. 네 로케일 문구가 한 줄에 드는 폭이다. */
export const COACH_MARK_MAX_WIDTH_PX = 220;

/** ☆ 오른쪽 끝(뷰포트 x)에 맞춰 왼쪽으로 자라는 말풍선의 폭 상한(px). */
export function computeCoachMarkMaxWidth(anchorRight: number): number {
    return Math.max(
        0,
        Math.min(
            COACH_MARK_MAX_WIDTH_PX,
            anchorRight - COACH_MARK_VIEWPORT_MARGIN_PX
        )
    );
}

/**
 * 말풍선(`bubble`)의 폭 상한을 그 부모(☆를 감싼 `relative` 앵커) 기준으로 정하고, 뷰포트 크기나 ☆ 줄의 배치가
 * 바뀌면 다시 정한다. 값은 CSS 변수와 `data-placed`로만 쓴다(REACT.md#TW-1) — 말풍선은 `data-placed`가 생길
 * 때까지 `invisible`이라 상한을 정하기 전의 폭으로 그려지지 않는다(DS-6).
 * 반환값은 리스너 해제 함수다(React 19 ref 콜백 cleanup). 붙일 앵커가 없으면 아무것도 하지 않는다.
 */
export function attachCoachMarkPlacement(
    bubble: HTMLElement | null
): (() => void) | undefined {
    // React 19는 cleanup을 돌려주는 ref 콜백을 해제 때 null로 다시 부르지 않지만, 타입상 null이 온다.
    const anchor = bubble?.parentElement ?? null;
    if (bubble === null || anchor === null) return undefined;

    const place = (): void => {
        const maxWidth = computeCoachMarkMaxWidth(
            anchor.getBoundingClientRect().right
        );
        bubble.style.setProperty('--coach-max-width', `${maxWidth}px`);
        bubble.dataset.placed = '';
    };

    place();
    window.addEventListener('resize', place);
    // ☆는 오른쪽 정렬 컨트롤 줄의 첫 칸이라, 뒤 칸(평단 칩 등)이 늦게 나타나면 크기 변화 없이
    // 왼쪽으로 밀린다. 그 줄(앵커의 부모)의 크기 변화로 다시 정한다.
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
