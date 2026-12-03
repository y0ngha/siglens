'use client';

import type { ModelId } from '@y0ngha/siglens-core';
import { useTranslations } from 'next-intl';
import { useId, useRef } from 'react';
import { ReasoningToggle } from '@/features/reasoning-toggle/ui/ReasoningToggle';
import { DEFAULT_ANALYSIS_MODEL } from '@/shared/config/analysisDefaultModel';
import { useEscapeKey } from '@/shared/hooks/useEscapeKey';
import { useFocusTrap } from '@/shared/hooks/useFocusTrap';
import { useIsMobileViewport } from '@/shared/hooks/useIsMobileViewport';
import { usePopoverToggle } from '@/shared/hooks/usePopoverToggle';
import { cn } from '@/shared/lib/cn';
import { trackFunnelEvent } from '@/shared/lib/funnel/trackFunnelEvent';
import { getModelDisplay } from '@/shared/lib/modelDisplay';
import { GearIcon } from '@/shared/ui/GearIcon';
import { PopoverSurface } from '@/shared/ui/PopoverSurface';
import { ModelSelector } from './ModelSelector';

interface AnalysisSettingsMenuProps {
    modelId: ModelId;
    allowedModels: readonly ModelId[];
    /** 목록에 남기되 고를 수 없는 모델(`ModelSelector` 참고). */
    unavailableModels?: readonly ModelId[];
    handleModelChange: (model: ModelId) => void;
    reasoning: boolean;
    setReasoning: (value: boolean) => void;
    canUseReasoning: boolean;
    /** 선택된 모델에서 추론 토글이 의미를 갖는지 (`isReasoningToggleable`). */
    isReasoningSupported: boolean;
    openSignupNudge: () => void;
}

/**
 * "분석 설정" gear popover — consolidates the AI model selector and the
 * reasoning ("상세 분석") toggle behind a single trigger so the symbol-page
 * header (`SymbolLayoutHeader`) doesn't need a dedicated wide selector +
 * switch pair sitting directly in its control row.
 *
 * Both children are the SAME `ModelSelector` / `ReasoningToggle` components
 * used elsewhere — this widget only relocates them into an anchored panel,
 * it does not reimplement any of their gating/interaction logic (PRO gate,
 * locked-switch signup nudge, etc. all still flow through the props exactly
 * as before).
 */
export function AnalysisSettingsMenu({
    modelId,
    allowedModels,
    unavailableModels,
    handleModelChange,
    reasoning,
    setReasoning,
    canUseReasoning,
    isReasoningSupported,
    openSignupNudge,
}: AnalysisSettingsMenuProps) {
    const t = useTranslations('widgets.analysis');
    const tSettings = useTranslations('widgets.analysis.settingsMenu');
    const triggerRef = useRef<HTMLButtonElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const titleId = useId();
    const { isOpen, toggle, close } = usePopoverToggle([triggerRef, panelRef]);
    const isMobileViewport = useIsMobileViewport();

    // Mirrors PortfolioChipPopover: a focus trap owns initial focus, Tab
    // cycling, and restoring focus to the trigger on EVERY close path
    // (Escape, click-outside, re-toggle) via its unmount/deactivate cleanup,
    // so we don't hand-roll a partial (Escape-only) restore here.
    // `isMobileViewport`을 rearmKey로 넘긴다 — 뷰포트가 뒤집히면 PopoverSurface가
    // 인라인 렌더 ↔ 포털 사이를 오가며 패널 노드를 교체하는데, ref의 identity는
    // 그대로라 트랩이 새 노드에 다시 무장되지 않는다(기기 회전 시 포커스 유실).
    useFocusTrap(panelRef, isOpen, isMobileViewport);
    useEscapeKey(close, isOpen);

    // Active = a non-default choice is in effect: reasoning turned on, or a
    // model other than the app-wide default free model is selected. Read
    // from the same source of truth `useSelectedModel` and the server fallback
    // use (`DEFAULT_ANALYSIS_MODEL`) rather than hardcoding a model id here.
    const isActive = reasoning || modelId !== DEFAULT_ANALYSIS_MODEL;

    // 잠긴 토글 클릭 = 가입 넛지를 여는 게이트. 모달 노출(`nudge_shown`)은 모달이 따로 센다 —
    // 둘 다 기록되는 것이 의도다(전자는 "눌렀다", 후자는 "모달을 봤다").
    const handleLockedReasoningClick = (): void => {
        trackFunnelEvent('gate_clicked', { gate: 'reasoning_toggle' });
        openSignupNudge();
    };

    // Same source ModelSelector reads its own trigger label from — the gear's
    // accessible name/title surface the active model without widening the
    // header row back out (declutter is intentional; see module doc).
    const modelDisplay = getModelDisplay(modelId);
    const accessibleLabel = isActive
        ? tSettings('ariaChanged', { v0: modelDisplay.label })
        : tSettings('aria', { v0: modelDisplay.label });

    return (
        <div className="relative">
            <button
                ref={triggerRef}
                type="button"
                onClick={toggle}
                aria-haspopup="dialog"
                aria-expanded={isOpen}
                aria-label={accessibleLabel}
                title={accessibleLabel}
                className={cn(
                    'border-border-control text-secondary-300 relative inline-flex size-11 items-center justify-center rounded-lg border',
                    'hover:border-primary-500 hover:bg-secondary-700/30 hover:text-secondary-100',
                    'focus-visible:ring-primary-500 focus-visible:ring-2 focus-visible:outline-none',
                    'touch-manipulation transition-colors'
                )}
            >
                <GearIcon />
                {isActive && (
                    <span
                        aria-hidden="true"
                        className="absolute -top-0.5 -right-0.5 size-1.5 rounded-full bg-primary-500"
                    />
                )}
            </button>

            {isOpen && (
                <PopoverSurface
                    isMobile={isMobileViewport}
                    dialogRef={panelRef}
                    titleId={titleId}
                    desktopClassName="mt-1"
                    onDismiss={close}
                    className={cn(
                        'border-secondary-700 bg-secondary-900 flex flex-col gap-3',
                        'overscroll-contain rounded-lg border p-3 shadow-2xl outline-none'
                    )}
                >
                    <h2
                        id={titleId}
                        className="text-base font-semibold text-secondary-100"
                    >
                        {t('AnalysisSettingsMenu.211258')}
                    </h2>
                    <ModelSelector
                        selectedModel={modelId}
                        onModelChange={handleModelChange}
                        allowedModels={allowedModels}
                        unavailableModels={unavailableModels}
                        className="w-full"
                    />
                    <ReasoningToggle
                        checked={reasoning}
                        onChange={setReasoning}
                        canUse={canUseReasoning}
                        onLockedClick={handleLockedReasoningClick}
                        // `disabled`가 `canUse`보다 우선한다 — 비회원이 토글이 무의미한 모델을
                        // 고른 상태에서 가입 유도를 띄우면 "가입하면 열린다"는
                        // 거짓 약속이 된다. 그런 모델은 가입해도 열리지 않는다.
                        disabled={!isReasoningSupported}
                    />
                </PopoverSurface>
            )}
        </div>
    );
}
