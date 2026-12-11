import type { ReactNode } from 'react';
import { HEADING_SECTION } from '@/shared/lib/typographyStyles';
import { ChevronDownIcon } from '@/shared/ui/StrokeIcons';

interface ExpectationSectionProps {
    readonly id: string;
    readonly heading: string;
    /** 이 구역 값의 기준 시각 문구("12월 10일 14시 05분 기준"). */
    readonly asOfLabel: string;
    readonly children: ReactNode;
}

/**
 * 시장 기대 한 구역. JS 없이 열고 닫는 네이티브 `<details>`이고 항상 접힌 채로 시작한다 — 표가 한 화면에 쏟아지지 않게
 * 핵심 카드 아래에 제목만 보이고, 내용은 접어도 HTML에 남긴다(`UX.md#UX-6`). 주소 해시로 여는 일은 `OpenSectionOnHash`가 한다. 제목(h2)은 `<summary>` 안에 두어 접힌 채로도 구역 이름이 읽힌다.
 */
export function ExpectationSection({
    id,
    heading,
    asOfLabel,
    children,
}: ExpectationSectionProps) {
    return (
        <details
            id={id}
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
