/**
 * 목록 한 줄 전체가 링크인 행(홈 "기술적 신호가 잡힌 종목", 신호 페이지 종목 목록, 가이드 "지금 이 신호가 나온 종목").
 *
 * 행 전체를 누를 수 있고 높이는 44px 이상이다(DESIGN.md#DS-23). 누를 수 있다는 표시는 호출부가 행 끝에 넣는
 * 꺾쇠 아이콘(`aria-hidden`)이 맡는다(DS-20의 "파란 글자 + 화살표"를 목록 행에 맞춘 모양). 호버 면은 반투명이라
 * 카드 위에서도 한 단계 밝아진다. 좌우 음수 여백은 호버 면이 글자 가장자리에 붙지 않게 안쪽 여백을 만들면서
 * 글자 줄은 목록 제목과 맞춘다.
 */
export const ROW_LINK_CLASSES =
    '-mx-2 flex min-h-11 touch-manipulation items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-secondary-700/50 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none motion-reduce:transition-none';
