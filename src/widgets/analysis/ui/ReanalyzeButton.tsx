'use client';

/**
 * 패널 맨 아래 "다시 분석하기" — 분석 중·쿨다운 동안 문구를 바꾸고 누를 수 없게 한다.
 *
 * 분석을 다 읽은 사람이 다음에 할 일은 종합 분석이나 시그렌즈 AI로 가는 것이라(호출부의 `endActions`)
 * 이 버튼은 채움이 아니라 본문 흐름의 대안 액션인 테두리 버튼(`BUTTON_OUTLINE`, DESIGN.md#DS-20)이다. 분석 중·쿨다운
 * 중에는 경계와 호버 면을 거두고 흐린 글자로 바꿔 버튼처럼 보이지 않는 안내 문장("29초 뒤에 다시 분석할 수 있어요")이 된다.
 */
import { useTranslations } from 'next-intl';
import { BUTTON_OUTLINE } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { RefreshIcon } from '@/shared/ui/StrokeIcons';
import { useCountdownMs } from '../hooks/useCountdownMs';
import {
    selectReanalyzeLabelKind,
    splitCooldown,
    type ReanalyzeLabelKind,
} from '../utils/reanalyzeLabel';

interface ReanalyzeButtonProps {
    isAnalyzing: boolean;
    /** 쿨다운이 끝나는 시각(epoch ms). 0이면 없음. 남은 시간은 이 버튼만 센다. */
    reanalyzeCooldownUntil: number;
    onReanalyze: () => void;
    /** 포인터가 올라가거나 포커스가 갈 때 — 누르기 직전의 의도 신호. */
    onIntent?: () => void;
}

/**
 * 비활성은 `disabled`가 아니라 `aria-disabled`로 표현한다(REACT.md#AX-3) — 포커스를
 * 받는 순간(`onIntent`가 쿨다운을 읽어 옴) 또는 누른 직후(분석 시작) 비활성으로
 * 바뀌는데, `disabled`면 포커스가 `body`로 떨어져 키보드 사용자가 위치를 잃는다.
 * 같은 이유로 쿨다운 안내도 요소를 바꾸지 않고 같은 `<button>`의 글자만 바꾼다. 클릭은 핸들러에서 막는다.
 */
export function ReanalyzeButton({
    isAnalyzing,
    reanalyzeCooldownUntil,
    onReanalyze,
    onIntent,
}: ReanalyzeButtonProps) {
    const t = useTranslations('widgets.analysis');
    const tPanel = useTranslations('widgets.analysis.panel');
    const reanalyzeCooldownMs = useCountdownMs(reanalyzeCooldownUntil);
    const kind = selectReanalyzeLabelKind(isAnalyzing, reanalyzeCooldownMs);
    const isDisabled = kind !== 'idle';
    // 키를 이 파일의 리터럴 호출로 둔다 — extract.mjs가 클라이언트 키로 정적 수집한다.
    const labelByKind: Record<ReanalyzeLabelKind, () => string> = {
        analyzing: () => tPanel('analyzing'),
        cooldown: () => {
            const { minutes, seconds } = splitCooldown(reanalyzeCooldownMs);
            return tPanel('reanalyzeCooldown', { minutes, seconds });
        },
        idle: () => tPanel('reanalyze'),
    };
    return (
        <button
            type="button"
            onClick={() => {
                if (!isDisabled) onReanalyze();
            }}
            onPointerEnter={onIntent}
            onFocus={onIntent}
            aria-disabled={isDisabled}
            title={kind === 'cooldown' ? t('AnalysisPanel.550fe5') : undefined}
            className={cn(
                BUTTON_OUTLINE,
                'min-h-11 w-full px-4 text-sm tabular-nums',
                isDisabled &&
                    'cursor-not-allowed border-transparent font-normal text-secondary-400 hover:bg-transparent'
            )}
        >
            {kind === 'idle' && <RefreshIcon className="size-4" />}
            {labelByKind[kind]()}
        </button>
    );
}
