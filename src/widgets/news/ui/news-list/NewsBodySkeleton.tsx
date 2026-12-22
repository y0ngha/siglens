/**
 * 카드의 두 줄 요약 자리 표시. 문단과 같은 줄 높이(`text-sm leading-relaxed` ≈ 22.75px)라 글이 도착해도 카드가 자라지
 * 않는다. 텍스트가 없는 장식이고, 로딩 안내는 카드의 분석 스켈레톤 문구가 맡는다.
 */
export function NewsBodySkeleton() {
    return (
        <div className="mt-2">
            <div className="flex h-5.75 items-center">
                <div className="h-3.5 w-full animate-pulse rounded bg-secondary-700/70 motion-reduce:animate-none" />
            </div>
            <div className="flex h-5.75 items-center">
                <div className="h-3.5 w-3/5 animate-pulse rounded bg-secondary-700/70 motion-reduce:animate-none" />
            </div>
        </div>
    );
}
