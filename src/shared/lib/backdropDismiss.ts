export interface BackdropClick {
    /** 이 click 앞의 `pointerdown`이 배경 자신에서 시작됐는가. */
    readonly pressedBackdrop: boolean;
    /** `click`의 target이 배경 자신인가. */
    readonly clickedBackdrop: boolean;
    /** `MouseEvent.detail`(포인터 없이 만든 click은 0). */
    readonly detail: number;
}

/**
 * 배경(오버레이)을 눌러 닫을지 정하는 규칙. React 오버레이(`useBackdropDismiss`)와 네이티브 `<dialog>`(`useDialog`)가 함께 쓴다.
 *
 * - 뗀 곳(`click`의 target)이 배경이 아니면 닫지 않는다.
 * - 누른 곳(`pointerdown`)도 배경이어야 닫는다: 패널 안에서 누르고 배경에서 떼면(입력 칸의 글자를 드래그로 고르다 나간 경우)
 *   브라우저가 둘의 공통 조상인 배경에 `click`을 보내기 때문이다.
 * - `detail === 0`은 포인터 없이 만들어진 click이다(스크린리더 활성화, 프로그램 click). 누름 기록이 없어도 닫는다.
 */
export function isBackdropDismissClick(input: BackdropClick): boolean {
    if (!input.clickedBackdrop) return false;
    return input.pressedBackdrop || input.detail === 0;
}
