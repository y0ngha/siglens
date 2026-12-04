'use client';

import type { ModelId } from '@y0ngha/siglens-core';
import { useTranslations } from 'next-intl';
import { useId, useRef, useState } from 'react';
import { ReasoningToggle } from '@/features/reasoning-toggle/ui/ReasoningToggle';
import { useEscapeKey } from '@/shared/hooks/useEscapeKey';
import { useFocusTrap } from '@/shared/hooks/useFocusTrap';
import { useIsMobileViewport } from '@/shared/hooks/useIsMobileViewport';
import { useOnClickOutside } from '@/shared/hooks/useOnClickOutside';
import { BUTTON_ICON_GHOST } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { trackFunnelEvent } from '@/shared/lib/funnel/trackFunnelEvent';
import { GearIcon } from '@/shared/ui/GearIcon';
import { PopoverSurface } from '@/shared/ui/PopoverSurface';
import { useAnalysisSettingsLabel } from './hooks/useAnalysisSettingsLabel';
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
    /**
     * 제어형 열림. 넘기면 내부 상태 대신 이 값을 쓴다. 모바일 종목 헤더의 "더보기" 메뉴가 "분석 설정"을 고르면
     * 이 값으로 패널을 연다.
     */
    open?: boolean;
    /** 열림이 바뀌어야 할 때(Esc·바깥 누름·톱니바퀴 토글) 부른다. */
    onOpenChange?: (open: boolean) => void;
    /**
     * `false`면 톱니바퀴 없이 패널만 그린다(기본 `true`). 패널을 여는 쪽(더보기 메뉴)이 따로 있을 때 쓴다. 닫히면
     * 포커스 트랩이 패널을 열 때 포커스를 쥔 요소(더보기 버튼)로 포커스를 돌려준다.
     */
    renderTrigger?: boolean;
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
    open,
    onOpenChange,
    renderTrigger = true,
}: AnalysisSettingsMenuProps) {
    const t = useTranslations('widgets.analysis');
    const triggerRef = useRef<HTMLButtonElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const titleId = useId();
    const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
    const isOpen = open ?? uncontrolledOpen;
    const setOpen = (next: boolean): void => {
        if (open === undefined) setUncontrolledOpen(next);
        onOpenChange?.(next);
    };
    const close = (): void => setOpen(false);
    const toggle = (): void => setOpen(!isOpen);
    useOnClickOutside([triggerRef, panelRef], close, { enabled: isOpen });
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

    // Active = a non-default choice is in effect (reasoning on, or a model
    // other than the app-wide default free model). The gear's accessible
    // name/title surfaces the active model without widening the header row.
    // Shared with the mobile "더보기" menu item so both say the same thing.
    const { isActive, accessibleLabel } = useAnalysisSettingsLabel(
        modelId,
        reasoning
    );

    // 잠긴 토글 클릭 = 가입 넛지를 여는 게이트. 모달 노출(`nudge_shown`)은 모달이 따로 센다 —
    // 둘 다 기록되는 것이 의도다(전자는 "눌렀다", 후자는 "모달을 봤다").
    const handleLockedReasoningClick = (): void => {
        trackFunnelEvent('gate_clicked', { gate: 'reasoning_toggle' });
        openSignupNudge();
    };

    return (
        <div className={cn('relative', !renderTrigger && 'contents')}>
            {renderTrigger && (
                <button
                    ref={triggerRef}
                    type="button"
                    onClick={toggle}
                    aria-haspopup="dialog"
                    aria-expanded={isOpen}
                    aria-label={accessibleLabel}
                    title={accessibleLabel}
                    className={BUTTON_ICON_GHOST}
                >
                    <GearIcon />
                    {isActive && (
                        <span
                            aria-hidden="true"
                            className="absolute -top-0.5 -right-0.5 size-1.5 rounded-full bg-primary-500"
                        />
                    )}
                </button>
            )}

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
