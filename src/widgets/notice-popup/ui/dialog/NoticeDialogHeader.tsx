/**
 * 공지 다이얼로그의 머리 — 제목.
 *
 * 닫기 버튼은 두지 않는다. 닫는 버튼은 바닥(`NoticeDialogFooter`)의 "닫기" 하나이고, Esc와 배경 클릭으로도
 * 닫힌다(`NoticePopup`).
 */

/** NoticeDialogHeader의 props. */
export interface NoticeDialogHeaderProps {
    /** 다이얼로그 `aria-labelledby`가 가리키는 제목 요소 id. */
    titleId: string;
    title: string;
}

/** 다이얼로그 이름이 되는 제목 한 줄을 그린다. */
export function NoticeDialogHeader({
    titleId,
    title,
}: NoticeDialogHeaderProps) {
    return (
        <h2
            id={titleId}
            className="mb-3 shrink-0 text-base font-bold text-secondary-100"
        >
            {title}
        </h2>
    );
}
