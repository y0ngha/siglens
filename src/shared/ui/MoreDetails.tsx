import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

interface MoreDetailsProps {
    /** 접은 줄의 문구. 기본은 "자세히 보기". */
    label?: string;
    children: ReactNode;
}

/**
 * 결론 한 문장 아래에 근거를 접어 두는 "자세히 보기". 닫힌 채로 렌더하지만 내용은 HTML에 그대로 있어 검색 엔진과
 * 페이지 안 찾기가 읽는다. 접기 모양은 `PlainAnalysisSwitch`의 전문가 분석 접기와 같다.
 */
export function MoreDetails({ label, children }: MoreDetailsProps) {
    const t = useTranslations('shared.ui.MoreDetails');
    return (
        <details className="group/more border-t border-secondary-700/70 pt-1">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded text-sm font-medium text-primary-400 transition-colors hover:text-primary-300 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none motion-reduce:transition-none [&::-webkit-details-marker]:hidden">
                {label ?? t('label')}
                <span aria-hidden="true">
                    <span className="group-open/more:hidden">+</span>
                    <span className="hidden group-open/more:inline">−</span>
                </span>
            </summary>
            <div className="mt-3 flex flex-col gap-4">{children}</div>
        </details>
    );
}
