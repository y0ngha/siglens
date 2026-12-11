/**
 * 보강 대기 중인 카드의 요약 자리표시자.
 */

/**
 * aria-hidden=true — 스크린리더는 본문 로딩 중 스켈레톤 줄을 읽지 않는다.
 *
 * 보강이 끝나면 `CardSummarySection`으로 바뀐다. 높이를 px로 베껴 두면 그쪽 타이포가 바뀔 때 어긋나므로, 각 줄에 실제
 * 섹션과 같은 텍스트 클래스(`text-xs` 소제목, `text-sm leading-relaxed` 본문)를 주고 보이지 않는 한 글자(`&nbsp;`)로 줄
 * 높이를 만든다. 막대는 그 위에 겹쳐 그린다. 요약은 보통 두세 줄이라 세 줄을 잡는다 — 두 줄짜리 막대만 두면 교체 순간
 * 카드가 한 번에 커져(모바일 CLS 0.24) 아래 카드가 밀린다. 한 줄·네 줄 요약은 어쩔 수 없이 한 줄 차이가 난다.
 */
const LINE_SPACER = (
    <span className="invisible w-0 overflow-hidden">&nbsp;</span>
);

export function SummarySkeletonLine() {
    return (
        <div
            aria-hidden="true"
            className="mt-3 border-t border-secondary-700/70 pt-3"
        >
            <div className="mb-1 flex items-center text-xs font-medium">
                <div className="h-3 w-16 animate-pulse rounded bg-secondary-700/70 motion-reduce:animate-none" />
                {LINE_SPACER}
            </div>
            <div className="flex items-center text-sm leading-relaxed">
                <div className="h-3.5 w-full animate-pulse rounded bg-secondary-700/70 motion-reduce:animate-none" />
                {LINE_SPACER}
            </div>
            <div className="flex items-center text-sm leading-relaxed">
                <div className="h-3.5 w-full animate-pulse rounded bg-secondary-700/70 motion-reduce:animate-none" />
                {LINE_SPACER}
            </div>
            <div className="flex items-center text-sm leading-relaxed">
                <div className="h-3.5 w-4/5 animate-pulse rounded bg-secondary-700/70 motion-reduce:animate-none" />
                {LINE_SPACER}
            </div>
        </div>
    );
}
