import { cn } from '@/shared/lib/cn';
import type { FaqItem } from '@/shared/lib/seo';
import { splitSitePaths } from '@/shared/lib/splitSitePaths';
import { LocaleLink } from '@/shared/ui/LocaleLink';
import { ChevronDownIcon } from '@/shared/ui/StrokeIcons';

function AnswerWithLinks({ answer }: { readonly answer: string }) {
    return (
        <>
            {splitSitePaths(answer).map((segment, index) =>
                segment.kind === 'path' ? (
                    <LocaleLink
                        // 같은 경로가 한 답변에 반복될 수 있어 위치로 유일성을 보탠다. 세그먼트는 문자열 분할 결과라 재정렬이 없다.
                        // react-doctor-disable-next-line react-doctor/no-array-index-as-key
                        key={`${index}-${segment.value}`}
                        href={segment.value}
                        prefetch={false}
                        className="text-primary-400 underline-offset-4 hover:text-primary-300 hover:underline"
                    >
                        {segment.value}
                    </LocaleLink>
                ) : (
                    segment.value
                )
            )}
        </>
    );
}

interface FaqDisclosureListProps {
    readonly items: readonly FaqItem[];
    /** 목록의 이름이 되는 제목의 id. */
    readonly labelledBy: string;
    /** 처음부터 펼쳐 둘 앞쪽 문항 수. 기본 0(전부 닫힘). */
    readonly defaultOpenCount?: number;
    /**
     * 답변 속 사이트 경로(`/market`, `/NVDA/overall`)를 링크로 그린다. 홈 전용이다.
     *
     * 화면에서만 바꾼다 — 같은 `items`가 `buildFaqJsonLd`로도 가므로 구조화데이터에는
     * 원문 문자열이 그대로 남는다(링크 마크업이 `acceptedAnswer.text`에 섞이지 않는다).
     * 기본값을 끄는 이유는 다른 허브의 답변에 우연히 경로처럼 생긴 글자가 있어도
     * 링크가 되지 않게 하려는 것이다.
     */
    readonly linkifyPaths?: boolean;
    readonly className?: string;
}

/**
 * 접힌 FAQ 문항. 문항마다 네이티브 `<details>`/`<summary>`다(JS 없음). 답변은 닫혀 있어도 서버 HTML에 그대로 있어, 같은
 * `items`로 만든 FAQPage 마크업과 화면의 문답이 늘 같다. 제목은 호출부가 그린다.
 */
export function FaqDisclosureList({
    items,
    labelledBy,
    defaultOpenCount = 0,
    linkifyPaths = false,
    className,
}: FaqDisclosureListProps) {
    return (
        <ul
            aria-labelledby={labelledBy}
            className={cn(
                'divide-y divide-secondary-700 text-sm leading-relaxed text-secondary-400',
                className
            )}
        >
            {items.map(({ question, answer }, index) => (
                <li key={question}>
                    <details open={index < defaultOpenCount} className="group">
                        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded py-2 font-medium text-secondary-300 hover:text-secondary-100 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none [&::-webkit-details-marker]:hidden">
                            <span>{question}</span>
                            <ChevronDownIcon
                                aria-hidden="true"
                                className="size-4 shrink-0 transition-transform group-open:rotate-180"
                            />
                        </summary>
                        <p className="pb-3">
                            {linkifyPaths ? (
                                <AnswerWithLinks answer={answer} />
                            ) : (
                                answer
                            )}
                        </p>
                    </details>
                </li>
            ))}
        </ul>
    );
}
