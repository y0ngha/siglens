'use client';

import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/cn';
import { ChevronDownIcon } from '@/shared/ui/StrokeIcons';

interface PreferenceRowItemProps {
    readonly icon: ReactNode;
    readonly label: string;
    /** 줄 오른쪽에 보이는 현재 선택(“한국어”, “시스템 설정”). */
    readonly value: string;
    readonly isOpen: boolean;
    readonly onToggle: () => void;
    readonly rowId: string;
    readonly panelId: string;
    readonly children: ReactNode;
}

/**
 * 설정 한 줄 — "아이콘 · 이름 · 현재 값 · ⌄". 누르면 그 아래에 선택지(`children`)가 펼쳐진다.
 * `PreferencesSection`의 언어·테마 두 줄이 쓴다(회원 아바타 메뉴와 비회원 모바일 드로어가 같은 두 줄을 그린다).
 *
 * 펼친 패널은 닫힌 동안 렌더하지 않으므로 `aria-controls`도 열렸을 때만 단다 — 없는 요소를
 * 가리키는 참조는 잘못된 ARIA다(REACT.md#AX-7). 이름과 현재 값 사이에는 실제 공백을 둔다
 * (REACT.md#AX-4) — 접근 이름이 "테마 시스템 설정"으로 읽히고 펼친 라디오그룹이 이 이름을 쓴다.
 */
export function PreferenceRowItem({
    icon,
    label,
    value,
    isOpen,
    onToggle,
    rowId,
    panelId,
    children,
}: PreferenceRowItemProps) {
    return (
        <div>
            <button
                id={rowId}
                type="button"
                onClick={onToggle}
                aria-expanded={isOpen}
                aria-controls={isOpen ? panelId : undefined}
                className="flex w-full items-center gap-2 rounded px-3 py-2 text-left text-sm text-secondary-200 transition-colors hover:bg-secondary-800 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
            >
                <span className="flex size-4 shrink-0 items-center justify-center text-secondary-400">
                    {icon}
                </span>
                <span className="flex-1">{label}</span>{' '}
                <span className="truncate text-xs text-secondary-400">
                    {value}
                </span>
                <ChevronDownIcon
                    className={cn(
                        'size-4 shrink-0 text-secondary-400 transition-transform',
                        isOpen && 'rotate-180'
                    )}
                />
            </button>
            {isOpen && (
                <div id={panelId} className="px-1 pb-1">
                    {children}
                </div>
            )}
        </div>
    );
}
