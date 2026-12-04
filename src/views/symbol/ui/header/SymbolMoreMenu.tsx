'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode, useId, useRef, useState } from 'react';
import { useCurrentUser } from '@/entities/auth/hooks/useCurrentUser';
import { useHoldingChipLabel } from '@/features/portfolio-holding/hooks/useHoldingChipLabel';
import { useSymbolHolding } from '@/features/portfolio-holding/hooks/useSymbolHolding';
import { PortfolioChipMounted } from '@/features/portfolio-holding/ui/PortfolioChipMounted';
import { useShareFlow } from '@/features/share/hooks/useShareFlow';
import type { ShareIntent } from '@/features/share/lib/deliverShare';
import { useEscapeKey } from '@/shared/hooks/useEscapeKey';
import { useFocusTrap } from '@/shared/hooks/useFocusTrap';
import { useIsMobileViewport } from '@/shared/hooks/useIsMobileViewport';
import { useOnClickOutside } from '@/shared/hooks/useOnClickOutside';
import { BUTTON_GHOST, BUTTON_ICON_GHOST } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { GearIcon } from '@/shared/ui/GearIcon';
import { PopoverSurface } from '@/shared/ui/PopoverSurface';
import { Spinner } from '@/shared/ui/Spinner';
import { LinkIcon, MoreIcon, PortfolioIcon } from '@/shared/ui/StrokeIcons';
import { AnalysisSettingsMenu } from '@/widgets/analysis/AnalysisSettingsMenu';
import { useAnalysisSettingsLabel } from '@/widgets/analysis/hooks/useAnalysisSettingsLabel';
import { XLogoIcon } from '@/widgets/share/ui/icons/shareIcons';
import {
    preloadShareDialogs,
    ShareFlowLayers,
} from '@/widgets/share/ui/ShareFlowLayers';
import type { AnalysisSettings, SymbolMorePanel } from './types';

/** 메뉴 한 줄. 글자 버튼(`BUTTON_GHOST`)을 줄 전체 폭 44px 행으로 편다. */
const MENU_ITEM = cn(
    BUTTON_GHOST,
    'min-h-11 w-full justify-start gap-3 px-3 text-left text-sm text-secondary-200 hover:bg-secondary-700/50 hover:text-secondary-100'
);

interface MenuItemProps {
    icon: ReactNode;
    label: string;
    /** 보이는 글자보다 더 말해야 할 때의 접근 가능한 이름. 보이는 글자로 시작해야 한다(REACT.md#AX-1). */
    ariaLabel?: string;
    onSelect: () => void;
}

function MenuItem({ icon, label, ariaLabel, onSelect }: MenuItemProps) {
    return (
        <li>
            <button
                type="button"
                aria-label={ariaLabel}
                onClick={onSelect}
                className={MENU_ITEM}
            >
                <span
                    aria-hidden="true"
                    className="inline-flex size-5 shrink-0 items-center justify-center text-secondary-400"
                >
                    {icon}
                </span>
                <span className="min-w-0 truncate tabular-nums">{label}</span>
            </button>
        </li>
    );
}

interface SymbolMoreMenuProps {
    /** 대문자 티커. */
    ticker: string;
    /** "분석 설정" 패널 상태. */
    settings: AnalysisSettings;
}

/**
 * 모바일(`sm` 미만) 종목 헤더의 "더보기". 데스크톱 헤더가 한 줄에 펼쳐 두는 평단 칩·공유·분석 설정을 메뉴 하나로
 * 접어, 좁은 화면에서도 종목명이 한 줄로 읽히게 한다(헤더 오른쪽은 ☆·메일·더보기 셋).
 *
 * 항목을 고르면 메뉴를 닫고 그 패널을 연다. 패널은 트리거 없이 열리는 제어형(`renderTrigger={false}`)이라
 * 이 컴포넌트가 늘 마운트해 둔다 — 뷰포트 값을 미리 읽어 둬야 패널이 처음부터 모바일 배치(포털)로 열린다
 * (`PopoverSurface` JSDoc). 포커스는 메뉴 버튼으로 먼저 옮긴 뒤 패널을 열어, 패널의 포커스 트랩이 닫힐 때
 * 이 버튼으로 돌려주게 한다. 공유 흐름의 대화상자·시트도 같은 버튼(`flow.buttonRef`)으로 포커스를 돌린다.
 *
 * "링크 복사"·"X에 공유"는 공유 버튼과 같은 흐름(`useShareFlow`)을 타되 끝에서 링크를 복사하거나 X 게시
 * 화면을 연다. 분석이 아직 없으면 공유 버튼처럼 확인·준비 단계를 거친다.
 */
export function SymbolMoreMenu({ ticker, settings }: SymbolMoreMenuProps) {
    const t = useTranslations('views.symbol.SymbolMoreMenu');
    const tShare = useTranslations('widgets.share');
    const tSettings = useTranslations('widgets.analysis');
    const titleId = useId();
    const panelRef = useRef<HTMLDivElement>(null);
    const flow = useShareFlow();
    const {
        buttonRef: moreButtonRef,
        isMutating,
        unavailableVisible,
        describedById,
        onClick: startShare,
        sheetOpen,
        onSheetClose,
    } = flow;
    const [menuOpen, setMenuOpen] = useState(false);
    const [panel, setPanel] = useState<SymbolMorePanel>(null);
    const isMobile = useIsMobileViewport();
    const { data: currentUser } = useCurrentUser();
    const { holding, isHydrated, isLoading, isError } =
        useSymbolHolding(ticker);
    const holdingLabel = useHoldingChipLabel(ticker, holding);
    // 데스크톱 톱니바퀴와 같은 상태: 기본값이 아닌 모델·상세 분석이 걸려 있으면 더보기 버튼에 점을 찍고,
    // 메뉴의 "분석 설정" 항목 이름이 현재 모델을 말한다.
    const settingsLabel = useAnalysisSettingsLabel(
        settings.modelId,
        settings.reasoning
    );
    // 평단 칩과 같은 조건이다: 회원이고 보유를 읽었을 때만. 읽기 실패 때 "평단 설정"을 보이면 보유가 있는
    // 회원에게 아무것도 설정되지 않았다고 말하게 된다.
    const showHolding =
        Boolean(currentUser) && isHydrated && !isLoading && !isError;

    const closeMenu = (): void => setMenuOpen(false);
    useFocusTrap(panelRef, menuOpen, isMobile);
    useEscapeKey(closeMenu, menuOpen);
    useOnClickOutside([panelRef, moreButtonRef], closeMenu, {
        enabled: menuOpen,
    });

    const choose = (next: () => void) => (): void => {
        moreButtonRef.current?.focus();
        setMenuOpen(false);
        next();
    };
    const share = (intent: ShareIntent) => choose(() => startShare(intent));
    const closePanel = (open: boolean): void => {
        if (!open) setPanel(null);
    };
    // 공유 시트는 이 버튼에 붙어 있고 바깥 누름 판정에서 이 버튼을 뺀다(`useShareSheet`). 그래서 시트가 열린 채
    // 누르면 시트가 남고 메뉴가 그 위에 열렸다. 공유 버튼과 같이 이 누름은 시트만 닫고 메뉴는 열지 않는다 —
    // 메뉴가 필요하면 한 번 더 누른다.
    const handleMoreClick = (): void => {
        if (sheetOpen) {
            onSheetClose();
            return;
        }
        setMenuOpen(open => !open);
    };

    return (
        <div className="relative">
            <button
                ref={moreButtonRef}
                type="button"
                aria-label={t('more')}
                aria-haspopup="dialog"
                aria-expanded={menuOpen}
                aria-busy={isMutating || undefined}
                aria-describedby={
                    unavailableVisible ? describedById : undefined
                }
                onClick={handleMoreClick}
                onPointerEnter={preloadShareDialogs}
                onFocus={preloadShareDialogs}
                className={BUTTON_ICON_GHOST}
            >
                {isMutating ? (
                    <Spinner size="lg" />
                ) : (
                    <MoreIcon className="size-5" />
                )}
                {settingsLabel.isActive && (
                    <span
                        aria-hidden="true"
                        className="absolute -top-0.5 -right-0.5 size-1.5 rounded-full bg-primary-500"
                    />
                )}
            </button>

            {menuOpen && (
                <PopoverSurface
                    isMobile={isMobile}
                    dialogRef={panelRef}
                    titleId={titleId}
                    desktopClassName="mt-2"
                    onDismiss={closeMenu}
                    // 모바일에서는 화면 아래의 액션 시트다 — 가운데 모달은 트리거에서 멀고 닫을 자리가 없었다.
                    mobilePlacement="sheet"
                    className="overscroll-contain rounded-lg border border-secondary-700 bg-secondary-900 p-2 shadow-2xl outline-none"
                >
                    <h2 id={titleId} className="sr-only">
                        {t('more')}
                    </h2>
                    <ul className="flex flex-col">
                        {showHolding && (
                            <MenuItem
                                icon={<PortfolioIcon className="size-5" />}
                                label={holdingLabel}
                                onSelect={choose(() => setPanel('holding'))}
                            />
                        )}
                        <MenuItem
                            icon={<LinkIcon className="size-5" />}
                            label={tShare('ShareSheet.01660a')}
                            onSelect={share('copy')}
                        />
                        <MenuItem
                            icon={<XLogoIcon className="size-4" />}
                            label={tShare('ShareSheet.4cb3cd')}
                            onSelect={share('x')}
                        />
                        <MenuItem
                            icon={<GearIcon className="size-5" />}
                            label={tSettings('AnalysisSettingsMenu.211258')}
                            ariaLabel={settingsLabel.accessibleLabel}
                            onSelect={choose(() => setPanel('settings'))}
                        />
                        {/* 시트의 3순위 닫기. 바깥 누름·Esc도 닫지만 눈에 보이는 출구가 있어야 한다. */}
                        <li className="mt-1 border-t border-secondary-700 pt-1">
                            <button
                                type="button"
                                onClick={closeMenu}
                                className={cn(
                                    MENU_ITEM,
                                    'justify-center text-secondary-400'
                                )}
                            >
                                {t('close')}
                            </button>
                        </li>
                    </ul>
                </PopoverSurface>
            )}

            <ShareFlowLayers flow={flow} />
            <PortfolioChipMounted
                symbol={ticker}
                renderTrigger={false}
                open={panel === 'holding'}
                onOpenChange={closePanel}
            />
            <AnalysisSettingsMenu
                modelId={settings.modelId}
                allowedModels={settings.allowedModels}
                unavailableModels={settings.unavailableModels}
                handleModelChange={settings.handleModelChange}
                reasoning={settings.reasoning}
                setReasoning={settings.setReasoning}
                canUseReasoning={settings.canUseReasoning}
                isReasoningSupported={settings.isReasoningSupported}
                openSignupNudge={settings.openSignupNudge}
                renderTrigger={false}
                open={panel === 'settings'}
                onOpenChange={closePanel}
            />
        </div>
    );
}
