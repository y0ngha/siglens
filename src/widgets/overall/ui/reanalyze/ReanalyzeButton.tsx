'use client';

import { useTranslations } from 'next-intl';
import { BUTTON_OUTLINE } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';

interface ReanalyzeButtonProps {
    onClick: () => void;
    /**
     * ui-warning 강조 스타일. 옵션 분석이 실제로 수행됐는데 OI 스냅샷이 stale일 때
     * 사용자에게 "정규장 진입 후 다시 돌리세요"를 자연스럽게 유도하기 위한 시각적 hint.
     */
    highlighted: boolean;
    /** 재분석 요청이 진행 중인지. 진행 중에는 라벨을 바꾸고 클릭을 무시한다. */
    reanalyzing: boolean;
}

/**
 * 분석 done 화면에 항상 노출되는 재분석 CTA. 결과가 이미 보이는 화면이라 주 버튼이 아니다 —
 * 테두리 버튼(`BUTTON_OUTLINE`)이다. 클릭 시 hook이 `reanalyze` **의도**만
 * 보내고, 실제 캐시 우회 여부는 서버가 재분석 쿨다운 획득으로 정한다
 * (`useOverallAnalysis.reanalyze` 참고). 쿨다운 중이면 직전 분석이 그대로 유지된다.
 *
 * 진행 중에는 `disabled`가 아니라 `aria-disabled`를 쓴다 — 포커스를 쥔 채 비활성화되면
 * 포커스가 `body`로 떨어진다.
 */
export function ReanalyzeButton({
    onClick,
    highlighted,
    reanalyzing,
}: ReanalyzeButtonProps) {
    const t = useTranslations('widgets.overall');
    return (
        <div className="flex justify-center pt-2">
            <button
                type="button"
                onClick={reanalyzing ? undefined : onClick}
                aria-disabled={reanalyzing}
                aria-busy={reanalyzing}
                className={cn(
                    BUTTON_OUTLINE,
                    'min-h-11 px-5 text-sm',
                    highlighted &&
                        'border-ui-warning bg-ui-warning/15 text-ui-warning-text hover:bg-ui-warning/25 focus-visible:ring-ui-warning',
                    reanalyzing && 'cursor-not-allowed opacity-60'
                )}
            >
                {reanalyzing
                    ? t('ReanalyzeButton.pending')
                    : t('ReanalyzeButton.1d02c7')}
            </button>
        </div>
    );
}
