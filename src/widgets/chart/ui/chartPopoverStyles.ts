/**
 * 차트 헤더 띠(`StockChart`의 h-8 줄)의 팝오버 패널 공통 클래스 — "보조지표"(`IndicatorMenu`)·"차트 작도"(`ChartOverlayMenu`)·
 * 톱니바퀴 "차트 설정"(`ChartSettingsMenu`)이 `ChartPopoverPanel`로 같은 표면을 쓴다.
 * 좌표(`top`·`left`·`width`·`maxHeight`)는 `ChartPopoverPanel`이 인라인으로 정한다 — 여기에는 모양만 둔다.
 * `z-60`은 차트 액션 바(z-40)와 헤더(z-50) 위다. Tailwind가 클래스를 찾도록 리터럴로 둔다.
 */
export const CHART_POPOVER_PANEL =
    'fixed z-60 flex flex-col overflow-y-auto overscroll-contain rounded-lg border border-secondary-700 bg-secondary-900 p-1.5 shadow-2xl outline-none';

/**
 * 헤더 띠 트리거의 크기. 모양(글자·호버 면)은 고스트 `BUTTON_CHIP_GHOST`(글자 트리거)·`BUTTON_ICON_GHOST`(톱니바퀴)가
 * 정한다 — 차트 안 툴바라 경계를 두지 않는다(DESIGN.md#DS-20). 여기서는
 * 32px 띠(`h-8`)에 맞춰 보이는 높이만 `h-7`로 줄인다. 두 상수의 `TOUCH_TARGET_44`가 세로로 넓히지만
 * 실제로 눌리는 높이는 띠 전체(32px)까지다 — 위는 봉 주기 칩의 누름 영역, 아래는 차트 캔버스가 먼저 잡는다
 * (390×664 실측: 트리거 261~292px, 캔버스 윗변 293px부터 0~8px는 모두 캔버스). 44px를 내려면 캔버스를 가로채야
 * 해서 넓히지 않는다. 가로는 상자 폭 그대로라 이웃 트리거를 가로채지 않는다(DESIGN.md#DS-23).
 * 띠 높이를 키우면 그만큼 캔버스가 줄어든다. 메뉴가 열린 동안의 틴트 면(DESIGN.md#DS-22)은 고스트 상수가
 * `aria-expanded`로 함께 담는다 — 헤더의 더보기·톱니바퀴와 같은 모양이다.
 */
export const CHART_TRIGGER_SIZE = 'h-7';

/** 글자 트리거(보조지표·차트 작도)의 간격 — 모바일(sm 미만)은 좌우 여백을 줄여 세 메뉴가 320px 띠에 들어가게 한다. */
export const CHART_MENU_TRIGGER_LAYOUT = 'min-w-0 gap-1 px-1 text-xs sm:px-2';

/** 톱니바퀴 "차트 설정" — 띠에 맞춘 28px 정사각. */
export const CHART_ICON_TRIGGER_SIZE = 'size-7';
