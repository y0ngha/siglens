/**
 * 장식용 AI 스파클(큰 다이아몬드 + 작은 다이아몬드)의 채운(fill) 모양. 떠 있는 "AI에게 묻기"·인라인 링크·모바일
 * 헤더의 아이콘 링크가 쓴다. 링크 이름은 옆 텍스트나 링크의 `aria-label`이 맡으므로 `aria-hidden`이다.
 *
 * 선(stroke) 모양은 `StrokeIcons`의 `SparkIcon`이고 에이전트 채팅·소개 화면이 쓴다(경로는 같다). 둘 다 두는 까닭은
 * 링크 안 버튼 아이콘은 채워야 작은 크기에서 또렷하고, 선 모양은 나머지 아이콘 세트와 굵기를 맞추기 때문이다.
 * 별 모양은 "즐겨찾기"로 읽히므로 AI는 스파클로 그린다.
 */
export function AiSparkIcon() {
    return (
        <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="currentColor"
            className="h-5 w-5 shrink-0"
            aria-hidden
        >
            <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z" />
            <path d="M19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7.7-2z" />
        </svg>
    );
}
