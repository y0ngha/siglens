import type { ReactNode } from 'react';
import { HEADING_SECTION } from '@/shared/lib/typographyStyles';
import { ChevronDownIcon } from '@/shared/ui/StrokeIcons';

interface ExpectationSectionProps {
    readonly id: string;
    readonly heading: string;
    /** 이 구역 값의 기준 시각 문구("12월 10일 14시 05분 기준"). */
    readonly asOfLabel: string;
    /** 처음부터 펼쳐 둘지. 접어도 본문은 서버 HTML에 그대로 있다(검색엔진이 읽는다). */
    readonly defaultOpen: boolean;
    readonly children: ReactNode;
}

/**
 * 시장 기대 한 구역. JS 없이 열고 닫는 네이티브 `<details>`다 — 덜 중요한 구역은 접어 화면을 가볍게 하되 내용은
 * HTML에 남긴다(`UX.md#UX-6`). 제목(h2)은 `<summary>` 안에 두어 접힌 채로도 구역 이름이 읽힌다.
 */
export function ExpectationSection({
    id,
    heading,
    asOfLabel,
    defaultOpen,
    children,
}: ExpectationSectionProps) {
    return (
        <details
            id={id}
            open={defaultOpen}
            className="group mt-8 border-t border-secondary-700 pt-4"
        >
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none [&::-webkit-details-marker]:hidden">
                <div className="min-w-0">
                    <h2 className={HEADING_SECTION}>{heading}</h2>
                    <span className="block text-xs text-secondary-400">
                        {asOfLabel}
                    </span>
                </div>
                <ChevronDownIcon className="size-4 shrink-0 text-secondary-400 transition-transform group-open:rotate-180" />
            </summary>
            {children}
        </details>
    );
}
