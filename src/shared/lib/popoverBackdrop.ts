/**
 * 모바일 `PopoverSurface`가 까는 전체 화면 백드롭 표식. 백드롭은 페이지 전체를 덮는 모달 배경이라
 * 백드롭 **자체**를 누른 `pointerdown`은 아래 페이지에 대한 "바깥 클릭"이 아니다. 닫기는 백드롭이
 * `click`에서 처리한다(`PopoverSurface` 주석) — `useOnClickOutside`가 그 `pointerdown`만 건너뛴다.
 */
export const POPOVER_BACKDROP_ATTRIBUTE = 'data-popover-backdrop';

/**
 * `target`이 `PopoverSurface` 백드롭 요소 **자신**이면 `true`. 백드롭 안의 패널과 그 자손은 아니다 —
 * 패널 안에 든 다른 바깥 클릭 소비자(모델 목록 드롭다운, 고정된 정보 툴팁)는 패널의 다른 곳을 누르면
 * 그대로 닫혀야 하기 때문이다.
 */
export function isPopoverBackdrop(target: EventTarget | null): boolean {
    return (
        target instanceof Element &&
        target.hasAttribute(POPOVER_BACKDROP_ATTRIBUTE)
    );
}
