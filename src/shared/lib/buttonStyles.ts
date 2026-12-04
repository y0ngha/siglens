import { cn } from '@/shared/lib/cn';

/**
 * 버튼 클래스 상수. 두 종류다.
 *
 * - **톤 상수**(`BUTTON_PRIMARY`·`BUTTON_DANGER`·`BUTTON_OUTLINE`·`BUTTON_OUTLINE_DANGER`·`BUTTON_GHOST`): 톤만 담는다.
 *   높이·폭·패딩·글자 크기는 자리마다 달라서 호출부가 `cn(BUTTON_PRIMARY, 'h-10 px-4 text-sm')`처럼 덧붙인다.
 * - **컨트롤 상수**(`BUTTON_CHIP`·`BUTTON_CHIP_SELECTED`와 고스트 짝 `BUTTON_ICON_GHOST`·`BUTTON_CHIP_GHOST` 등, 아래쪽):
 *   크기까지 담는다. 헤더 아이콘 줄·칩 줄처럼 나란히 서는 컨트롤이라 크기가 갈리면 줄이 들쭉날쭉해진다. 보이는 크기를 줄여야
 *   하는 자리만 호출부가 `cn()`으로 덮고, 누를 높이는 `TOUCH_TARGET_44`가 44px로 지킨다.
 *
 * `<button>`과 `Link` 양쪽에 같은 값을 쓰려고 컴포넌트가 아니라 문자열이다(DESIGN.md "반복되는 클래스 조합은 상수로").
 *
 * 복제본들이 갈라져 있던 지점은 DESIGN.md 쪽으로 맞췄다 — 채움 hover는 대비가 올라가는
 * `-700`(`-500`은 흰 글자 대비를 3.68:1로 떨어뜨린다), 포커스 링은 `ring-2`,
 * 아웃라인 경계는 3:1을 넘는 `border-control`/`ui-danger`(알파 틴트 금지).
 */
const BUTTON_BASE =
    'inline-flex touch-manipulation items-center justify-center gap-2 rounded-lg transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed motion-reduce:transition-none';

/** 주 액션 채움 버튼. 한 화면에 하나. */
export const BUTTON_PRIMARY = cn(
    BUTTON_BASE,
    'bg-primary-600 font-semibold text-white hover:bg-primary-700 focus-visible:ring-primary-500 active:bg-primary-800 disabled:bg-secondary-700 disabled:text-secondary-500'
);

/** 되돌릴 수 없는 액션(계정 삭제)의 채움 버튼. */
export const BUTTON_DANGER = cn(
    BUTTON_BASE,
    'bg-ui-danger-fill font-semibold text-white hover:bg-ui-danger-fill-hover focus-visible:ring-ui-danger active:bg-ui-danger-fill-active disabled:bg-secondary-700 disabled:text-secondary-500'
);

/**
 * 보조 액션. 경계가 유일한 식별 수단이라 컨트롤 경계 토큰을 쓴다.
 *
 * 호버 면은 반투명(`secondary-700/50`)이라 페이지(900) 위에서도 카드(`.surface-raised`) 위에서도
 * 한 단계 밝아진다. 불투명 `secondary-800`이었을 때는 다크 카드 면(800보다 밝다) 위에서
 * 오히려 어두워졌고, 라이트 카드(윗변 흰색) 위에서는 보이지 않았다.
 */
export const BUTTON_OUTLINE = cn(
    BUTTON_BASE,
    'border border-border-control font-medium text-secondary-200 hover:bg-secondary-700/50 focus-visible:ring-primary-500 disabled:text-secondary-500'
);

/** 삭제 같은 파괴적 보조 액션. */
export const BUTTON_OUTLINE_DANGER = cn(
    BUTTON_BASE,
    'border border-ui-danger font-medium text-ui-danger-text hover:bg-ui-danger/10 focus-visible:ring-ui-danger disabled:border-border-control disabled:text-secondary-500'
);

/**
 * 취소·닫기·접기처럼 경쟁하면 안 되는 3순위 글자 버튼. 경계도 채움도 없고 호버·누름 때만 옅은 면이 깔린다
 * (DESIGN.md#DS-20). 호출부가 패딩을 줘야 면이 글자에 붙지 않는다. `secondary-400` 글자는 다크 8.82(900)·8.41(800), 라이트 7.39(900)·6.89(950)이다.
 */
export const BUTTON_GHOST = cn(
    BUTTON_BASE,
    'text-secondary-400 hover:bg-secondary-700/50 hover:text-secondary-200 focus-visible:ring-primary-500 active:bg-secondary-700 disabled:bg-transparent'
);

/**
 * 보이는 크기와 상관없이 누를 수 있는 높이를 44px로 맞춘다(DESIGN.md#DS-23). 버튼 상자는 그대로 두고 흐름 밖의
 * `::after`만 세로로 늘린다. 가로는 상자 폭 그대로다. 띠 간격이 2~4px인 줄에서 옆으로 넓히면 이웃 컨트롤의
 * 가장자리 탭을 가로챈다. 상자를 키우면 차트처럼 세로가 빠듯한 줄이 높아지므로 이 방식만 쓴다.
 */
export const TOUCH_TARGET_44 =
    "relative after:absolute after:inset-x-0 after:top-1/2 after:h-11 after:-translate-y-1/2 after:content-['']";

/**
 * 홀로 선 작은 아이콘(ⓘ 툴팁 트리거처럼 24px)의 누를 영역을 가로세로 44px로 넓힌다(DESIGN.md#DS-23). 상자는 그대로 두고
 * `::after`만 가운데에서 넓힌다. 2~4px 간격으로 붙은 컨트롤 줄에서는 이웃의 탭을 가로채므로 `TOUCH_TARGET_44`를 쓴다.
 */
export const TOUCH_TARGET_44_SQUARE =
    "relative after:absolute after:top-1/2 after:left-1/2 after:size-11 after:-translate-1/2 after:content-['']";

/**
 * 테두리 컨트롤 상수(`BUTTON_CHIP`·`BUTTON_CHIP_SELECTED`)의 비활성 모양. 진행 중에 포커스를 지키려고 `aria-disabled`를 쓰는
 * 자리(REACT.md#AX-3)도 같은 모양이 되게 두 변형을 함께 적는다.
 */
const CONTROL_DISABLED =
    'disabled:border-border-control disabled:bg-transparent disabled:text-secondary-500 aria-disabled:cursor-not-allowed aria-disabled:border-border-control aria-disabled:bg-transparent aria-disabled:text-secondary-500';

/** 꺼진 컨트롤의 경계·글자·호버. 경계가 유일한 식별 수단이라 3:1을 넘는 `border-control`이다. */
const CONTROL_IDLE =
    'border border-border-control text-secondary-300 hover:bg-secondary-700/50 hover:text-secondary-100 focus-visible:ring-primary-500';

/**
 * 켜진 컨트롤. 옅은 면(`primary-500/15`) 위 `primary-300` 글자는 다크 7.96:1(카드)~9.85:1(인셋),
 * 라이트 7.28:1(인셋)~8.16:1(카드)이다. 호버는 면을 `/10`으로 옅게 해 대비를 올린다. `primary-500` 경계는 4.71:1(다크 카드) 이상이다.
 */
const CONTROL_ON =
    'border border-primary-500 bg-primary-500/15 text-primary-300 hover:bg-primary-500/10 focus-visible:ring-primary-500';

/**
 * 여럿 중 하나를 고르는 칩(봉 주기, 만기, 정렬). 보이는 높이 36px, 누를 높이 44px. 고른 칩은
 * `BUTTON_CHIP_SELECTED`로 바꾸고 `aria-pressed`·`aria-checked` 같은 상태 속성을 함께 단다.
 */
export const BUTTON_CHIP = cn(
    BUTTON_BASE,
    TOUCH_TARGET_44,
    'h-9 min-w-11 gap-1 px-3 text-sm font-medium whitespace-nowrap',
    CONTROL_IDLE,
    CONTROL_DISABLED
);

/** 고른 칩. 크기는 `BUTTON_CHIP`과 같고 굵기로도 구분한다(색만으로 상태를 알리지 않는다). */
export const BUTTON_CHIP_SELECTED = cn(
    BUTTON_BASE,
    TOUCH_TARGET_44,
    'h-9 min-w-11 gap-1 px-3 text-sm font-semibold whitespace-nowrap',
    CONTROL_ON,
    CONTROL_DISABLED
);

/**
 * 고스트 컨트롤의 바탕(DESIGN.md#DS-20). 경계가 없고, 맥락(차트 캔버스·툴바·헤더 아이콘 줄)이 이미 "여기는 조작부"라고
 * 말하는 자리에 쓴다. 누를 수 있음은 호버·포커스·누름 때 깔리는 옅은 면(`secondary-700/50`, 누름은 불투명 700)과 포커스
 * 링으로 알린다. 글자 대비(다크 900 페이지 / 800 카드 / 950 인셋, 라이트 같은 순서):
 * - 기본 `secondary-300`: 다크 11.81 / 11.26 / 12.08, 라이트 9.34 / 9.93 / 8.71
 * - 호버 `secondary-100` on `700/50`: 다크 14.81 / 14.31 / 15.11, 라이트 13.96 / 14.45 / 13.47 · 누름(700) 12.14 / 12.96
 * - 비활성 `secondary-500`: 다크 6.84 / 6.53 / 7.01, 라이트 6.34 / 6.73 / 5.91
 * - 포커스 링 `primary-500`(비텍스트 3:1): 다크 5.16 이상, 라이트 5.88 이상
 */
const GHOST_IDLE =
    'text-secondary-300 hover:bg-secondary-700/50 hover:text-secondary-100 focus-visible:bg-secondary-700/50 focus-visible:text-secondary-100 focus-visible:ring-primary-500 active:bg-secondary-700';

/**
 * 켜진(고른) 고스트 컨트롤. 경계 대신 옅은 틴트 면(`primary-500/15`)이 깔린다. 색만으로 알리지 않도록 칩은 굵기를,
 * 아이콘은 채운 아이콘을 함께 바꾼다(DESIGN.md#DS-22). `primary-300` 글자는 다크 9.55(900) / 8.92(800) / 9.85(950),
 * 라이트 7.71 / 8.16 / 7.28이고, 호버는 면을 `/10`으로 옅게 해 대비가 오른다(다크 9.53 이상, 라이트 7.84 이상).
 */
const GHOST_ON =
    'bg-primary-500/15 text-primary-300 hover:bg-primary-500/10 focus-visible:ring-primary-500';

/**
 * 메뉴·패널을 연 고스트 트리거(`aria-expanded="true"`)는 켜진 모양의 틴트 면을 쓴다 — 어느 메뉴가 열렸는지 트리거에
 * 보인다(DESIGN.md#DS-22). 굵기는 바꾸지 않는다(트리거 폭이 늘면 줄의 이웃이 밀린다).
 */
const GHOST_EXPANDED =
    'aria-expanded:bg-primary-500/15 aria-expanded:text-primary-300 aria-expanded:hover:bg-primary-500/10';

/** 고스트 컨트롤의 비활성 모양. 진행 중 포커스를 지키는 `aria-disabled`(REACT.md#AX-3)도 같은 모양이다. 면이 깔리지 않는다. */
const GHOST_DISABLED =
    'disabled:bg-transparent disabled:text-secondary-500 aria-disabled:cursor-not-allowed aria-disabled:bg-transparent aria-disabled:text-secondary-500';

/**
 * 아이콘만 있는 44px 정사각 고스트 버튼(헤더 ☆·알림·더보기·공유·설정, 차트 띠 톱니바퀴). 이름은 `aria-label`로 준다.
 * 보이는 크기를 줄이는 자리(차트 띠의 `size-7`)도 `TOUCH_TARGET_44`로 누를 높이는 44px로 남는다.
 */
export const BUTTON_ICON_GHOST = cn(
    BUTTON_BASE,
    TOUCH_TARGET_44,
    'size-11 shrink-0',
    GHOST_IDLE,
    GHOST_EXPANDED,
    GHOST_DISABLED
);

/** 켜진 `BUTTON_ICON_GHOST`(관심종목에 담김, 알림 받는 중). 아이콘도 채운 모양으로 바꾸고 `aria-pressed`로도 알린다. */
export const BUTTON_ICON_GHOST_ON = cn(
    BUTTON_BASE,
    TOUCH_TARGET_44,
    'size-11 shrink-0',
    GHOST_ON,
    GHOST_DISABLED
);

/** 차트 띠·헤더 툴바 안의 고스트 칩(봉 주기, 차트 메뉴 트리거, 평단). 크기는 `BUTTON_CHIP`과 같다. */
export const BUTTON_CHIP_GHOST = cn(
    BUTTON_BASE,
    TOUCH_TARGET_44,
    'h-9 min-w-11 gap-1 px-3 text-sm font-medium whitespace-nowrap',
    GHOST_IDLE,
    GHOST_EXPANDED,
    GHOST_DISABLED
);

/** 고른 고스트 칩. 틴트 면에 굵기를 더한다(색만으로 상태를 알리지 않는다). */
export const BUTTON_CHIP_GHOST_SELECTED = cn(
    BUTTON_BASE,
    TOUCH_TARGET_44,
    'h-9 min-w-11 gap-1 px-3 text-sm font-semibold whitespace-nowrap',
    GHOST_ON,
    GHOST_DISABLED
);

/**
 * "전체 보기"처럼 다른 화면으로 가는 글자 링크. 파란 글자와 호출부가 붙이는 화살표 아이콘(`aria-hidden`)으로
 * 누를 수 있음을 알린다. `primary-300`은 다크 9.60:1(카드) 이상, 라이트 9.09:1(인셋) 이상이다.
 */
export const LINK_ACTION =
    'inline-flex min-h-11 touch-manipulation items-center gap-1 rounded-lg text-sm font-medium text-primary-300 underline-offset-4 transition-colors hover:underline focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none motion-reduce:transition-none';
