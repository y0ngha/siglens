/**
 * 푸터 텍스트 링크·버튼(문의 트리거 포함)이 공유하는 클래스.
 *
 * 링크 자체가 44px 높이다(`min-h-11`, DESIGN.md#DS-23). 그래서 줄 간격 없이 쌓아도 누를 자리가 서로 겹치지 않고,
 * 가상 상자로 넓히는 `tap-target`은 필요 없다.
 */
export const FOOTER_LINK_CLASSES =
    'inline-flex min-h-11 items-center rounded text-sm text-secondary-400 transition-colors hover:text-secondary-200 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none';
