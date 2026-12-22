/**
 * 떠 있는 "맨 아래로" 버튼의 배치(px). `MessageList`가 이 값으로 버튼을 놓고, `useTranscriptScroll`이 같은 값에서
 * 버튼이 차지하는 아래쪽 띠를 계산한다. 따로 적으면 한쪽만 바뀌어 후속 질문 칩이 버튼에 가려진다.
 *
 * 띠는 읽는 자리에서 빼는 높이라 낮게 둔다. 아래 여백은 바로 밑의 입력창이 이미 비워 두는 여백(`Composer`)에 더하는 값이다.
 */
export const SCROLL_BUTTON_BOTTOM_PX = 4;
export const SCROLL_BUTTON_SIZE_PX = 44;
/** 위 두 값과 같은 Tailwind 클래스(`bottom-1` = 4px, `size-11` = 44px). 테스트가 둘을 맞물려 둔다. */
export const SCROLL_BUTTON_CLASS = 'bottom-1 size-11';
const SCROLL_BUTTON_CLEARANCE_PX = 8;

/** 버튼이 차지하는 아래쪽 띠의 높이: 아래 여백 + 버튼 + 여유. */
export const SCROLL_BUTTON_ZONE_PX =
    SCROLL_BUTTON_BOTTOM_PX +
    SCROLL_BUTTON_SIZE_PX +
    SCROLL_BUTTON_CLEARANCE_PX;

/**
 * 버튼이 떠 있는 동안 스크롤 영역의 `bottom` 클래스 — `SCROLL_BUTTON_ZONE_PX`와 같은 값(`bottom-14` = 56px).
 * 버튼이 글 위에 얹히지 않고 영역 밖 띠에 놓이게 한다. 테스트가 둘을 맞물려 둔다.
 */
export const SCROLL_BUTTON_ZONE_CLASS = 'bottom-14';
/** 버튼 띠를 비운 상태임을 스크롤 영역에 표시하는 속성 — `useTranscriptScroll`이 크기를 되돌려 잴 때 읽는다. */
export const SCROLL_BUTTON_STRIP_ATTR = 'data-scroll-button-strip';
