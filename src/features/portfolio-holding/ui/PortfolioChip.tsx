'use client';

import dynamic from 'next/dynamic';
import { useRef, useState } from 'react';
import { useIsMobileViewport } from '@/shared/hooks/useIsMobileViewport';
import {
    BUTTON_CHIP_GHOST,
    BUTTON_CHIP_GHOST_SELECTED,
} from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { SURFACE_NESTED } from '@/shared/lib/surfaceStyles';
import { useHoldingChipLabel } from '../hooks/useHoldingChipLabel';
import { useSymbolHolding } from '../hooks/useSymbolHolding';

// Code-split: the popover pulls in the holding form + mutation code, which
// only members who actually open it should download. Guests (and members who
// never click the chip) never fetch this bundle.
const PortfolioChipPopover = dynamic(
    () => import('./PortfolioChipPopover').then(m => m.PortfolioChipPopover),
    { ssr: false }
);

export interface PortfolioChipProps {
    symbol: string;
    /**
     * 제어형 열림. 넘기면 내부 상태 대신 이 값을 쓴다. 모바일 종목 헤더의 "더보기" 메뉴가 항목을 고르면
     * 이 값으로 패널을 연다.
     */
    open?: boolean;
    /** 열림이 바뀌어야 할 때(닫기·트리거 토글) 부른다. 제어형이면 호출부가 `open`을 바꾼다. */
    onOpenChange?: (open: boolean) => void;
    /**
     * `false`면 트리거 칩 없이 패널만 그린다(기본 `true`). 패널을 여는 쪽(더보기 메뉴)이 따로 있을 때 쓴다.
     * 이때 패널은 늘 마운트돼 있는 이 컴포넌트가 뷰포트 값을 미리 읽어 두므로 처음부터 모바일 배치로 열린다.
     */
    renderTrigger?: boolean;
}

/**
 * Header chip that shows/sets the current symbol's holding without leaving
 * the symbol page. Visually mirrors ReasoningToggle/ModelSelector's control
 * language (rounded-lg border) so it reads as part of the same cluster; the
 * trigger is sized to a min-h-11 (44px) mobile touch target rather than a
 * fixed h-9 to meet WCAG 2.5.8 target size.
 *
 * Keep this component free of mount-time side effects for parity with the
 * dual-mounted fear-greed chip and to stay safe if the header layout later
 * duplicates this cluster.
 *
 * Owns the `useIsMobileViewport()` read (rather than letting
 * `PortfolioChipPopover` read it itself) so the value is already resolved by
 * the time the user can even tap the trigger — this component is mounted
 * from page load and gated on `isHydrated` below, so its viewport effect has
 * long since run before `isOpen` can flip. `PortfolioChipPopover` is
 * `next/dynamic({ ssr: false })` and only mounts ON open, so if IT read the
 * hook internally, every open would start from `false` and only resolve
 * after ITS OWN effect ran — flipping `PopoverSurface` from a Fragment to a
 * Portal after mount (different fiber types at the same position), which
 * silently disarms `useFocusTrap` (stable `[active, ref]` deps never re-run)
 * and paints one frame of the anchored, potentially off-screen desktop
 * layout. Reading it here and passing it down as a prop means
 * `PortfolioChipPopover` never observes that transition.
 */
export function PortfolioChip({
    symbol,
    open,
    onOpenChange,
    renderTrigger = true,
}: PortfolioChipProps) {
    const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
    const isOpen = open ?? uncontrolledOpen;
    const triggerRef = useRef<HTMLButtonElement>(null);
    const isMobileViewport = useIsMobileViewport();
    const { holding, isHydrated, isLoading, isError, save } =
        useSymbolHolding(symbol);
    const label = useHoldingChipLabel(symbol, holding);

    const setOpen = (next: boolean): void => {
        if (open === undefined) setUncontrolledOpen(next);
        onOpenChange?.(next);
    };

    // Rendering during hydration risks an SSR/CSR text mismatch (the holdings
    // query is client-only and gated on isHydrated itself). Before hydration we
    // render nothing at all so SSR and the first client paint stay identical (no
    // hydration mismatch). Once hydrated, a member with the holdings query still
    // loading gets a fixed-size placeholder so the resolved chip doesn't
    // pop into the flex-wrap header cluster and shift its siblings (CLS). On
    // error we still hide entirely: rendering the "설정" (unset) button would
    // falsely tell a member with existing holdings that nothing is set yet.
    if (!isHydrated) return null;
    if (isError) return null;
    // 트리거가 없으면 자리 잡을 칩도 없다. 메뉴는 보유를 읽은 뒤에만 항목을 보인다.
    if (isLoading && !renderTrigger) return null;
    if (isLoading) {
        return (
            <span
                className={cn(
                    SURFACE_NESTED,
                    'inline-flex min-h-11 w-24 animate-pulse'
                )}
                aria-hidden="true"
            />
        );
    }

    const popover = isOpen && (
        <PortfolioChipPopover
            symbol={symbol}
            holding={holding}
            save={save}
            triggerRef={triggerRef}
            onClose={() => setOpen(false)}
            isMobile={isMobileViewport}
        />
    );

    if (!renderTrigger) return popover;

    return (
        <div className="relative inline-block">
            {/* 보유가 있으면 켜진 칩(평단이 설정됨), 없으면 꺼진 칩이다 — 상태를 칩 모양에 싣는다. 높이는
                헤더의 다른 아이콘 버튼과 같은 44px이다. */}
            <button
                ref={triggerRef}
                type="button"
                aria-haspopup="dialog"
                aria-expanded={isOpen}
                onClick={() => setOpen(!isOpen)}
                className={cn(
                    holding === null
                        ? BUTTON_CHIP_GHOST
                        : BUTTON_CHIP_GHOST_SELECTED,
                    'h-11 px-2.5 text-xs tabular-nums'
                )}
            >
                {label}
            </button>
            {popover}
        </div>
    );
}
