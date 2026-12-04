'use client';

import { type KeyboardEvent, type Ref } from 'react';
import { BUTTON_CHIP, BUTTON_CHIP_SELECTED } from '@/shared/lib/buttonStyles';
import type { ExpirationTab } from '../../utils/expirationTabs';

// 만기 칩은 봉 주기 칩과 같은 선택형 칩(`BUTTON_CHIP`, 보이는 높이 36px·누르는 높이 44px)이다. 예전 전용 칩은
// 26px라 모바일에서 누르기 어려웠다. 고른 칩은 경계·면·글자색에 더해 굵기(`font-semibold`)로도 구분된다.
interface ExpirationChipProps {
    tab: ExpirationTab;
    active: boolean;
    buttonRef: Ref<HTMLButtonElement>;
    onSelect: () => void;
    onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
}

/** One `role="tab"` chip with roving tabindex. */
export function ExpirationChip({
    tab,
    active,
    buttonRef,
    onSelect,
    onKeyDown,
}: ExpirationChipProps) {
    return (
        <button
            ref={buttonRef}
            role="tab"
            type="button"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={onSelect}
            onKeyDown={onKeyDown}
            className={active ? BUTTON_CHIP_SELECTED : BUTTON_CHIP}
        >
            <span>{tab.label}</span>
            {tab.sub !== undefined && (
                <span className="font-mono text-[10px] text-secondary-500">
                    {tab.sub}
                </span>
            )}
        </button>
    );
}
