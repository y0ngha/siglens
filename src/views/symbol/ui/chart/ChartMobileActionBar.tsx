'use client';

import { useTranslations } from 'next-intl';
import type { MouseEvent, ReactNode } from 'react';
import { BUTTON_PRIMARY } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { FunnelPathArea } from '@/shared/ui/FunnelPathArea';
import { useChartActionBarVisible } from '../../hooks/useChartActionBarVisible';

interface ChartMobileActionBarProps {
    /** 분석 영역의 `id`. 채움 링크의 목적지다. */
    targetId: string;
    /** 화면에 닿으면 바를 거두는 요소의 `id`. 분석 바로 위의 광고 자리다. 바가 광고를 덮거나 버튼이 광고에 붙지 않게 한다. */
    hideAtId: string;
    /** 테두리 링크 "AI에게 묻기"(`AskAiInlineLink`). */
    askAiLink?: ReactNode;
}

/**
 * 모바일 차트 탭 화면 아래의 액션 바 — 채움 "분석 전체 보기"와 테두리 "AI에게 묻기".
 *
 * 분석 영역(바로 위의 광고 자리 포함)이 화면에 닿으면 사라진다. 그 영역에는 자기 채움 버튼이 있어 한 화면에 채움이 둘이 되지 않게 한다
 * (`UX.md#UX-1`). 사라질 때는 DOM에서 빠지므로 포커스도 닿지 않는다. `z-40`이라 팝오버와 모달 시트 아래다.
 */
export function ChartMobileActionBar({
    targetId,
    hideAtId,
    askAiLink,
}: ChartMobileActionBarProps) {
    const t = useTranslations('views.symbol');
    const visible = useChartActionBarVisible(hideAtId);

    if (!visible) return null;

    const handleClick = (event: MouseEvent<HTMLAnchorElement>): void => {
        const target = document.getElementById(targetId);
        if (target === null) return;
        event.preventDefault();
        // 분석 영역으로 가면 이 바가 DOM에서 빠진다. 포커스를 먼저 옮겨 화면 읽기 프로그램과 키보드가 자리를 잃지 않게 한다.
        target.focus({ preventScroll: true });
        const allowsMotion = window.matchMedia(
            '(prefers-reduced-motion: no-preference)'
        ).matches;
        target.scrollIntoView({ behavior: allowsMotion ? 'smooth' : 'auto' });
    };

    return (
        <div
            data-chart-action-bar=""
            className="fixed inset-x-0 bottom-0 z-40 grid auto-cols-fr grid-flow-col gap-2 border-t border-secondary-700 bg-secondary-900 px-4 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] md:hidden"
        >
            <a
                href={`#${targetId}`}
                onClick={handleClick}
                className={cn(BUTTON_PRIMARY, 'min-h-11 px-4 text-sm')}
            >
                {t('ChartMobileActionBar.open')}
            </a>
            {askAiLink !== undefined && (
                <div className="min-w-0">
                    <FunnelPathArea path="symbol_ai">
                        {askAiLink}
                    </FunnelPathArea>
                </div>
            )}
        </div>
    );
}
