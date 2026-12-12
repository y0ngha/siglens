'use client';

import { cn } from '@/shared/lib/cn';

interface SwitchBaseProps {
    checked: boolean;
    /** 눌렀을 때 뒤집힌 값으로 부른다. 저장은 호출부가 바로 한다(DESIGN.md#DS-21). */
    onCheckedChange: (next: boolean) => void;
    /**
     * 저장 중. 눌러도 `onCheckedChange`를 부르지 않고 `aria-busy`·`aria-disabled`를 단다. 네이티브 `disabled`가
     * 아닌 이유: 포커스를 쥔 채 비활성이 되면 포커스가 body로 떨어진다(REACT.md#AX-3).
     */
    pending?: boolean;
    /** 바꿀 수 없는 상태. 탭 순서에서도 빠진다. */
    disabled?: boolean;
    /**
     * 잠긴 모양(트랙·썸 색을 낮춘다). 누름은 그대로 `onCheckedChange`로 가고, 호출부가 가입 안내 같은 다른 동작으로
     * 돌린다. 흐림(`opacity`)으로 잠김을 나타내지 않는 이유는 DESIGN.md#DS-3이다.
     */
    locked?: boolean;
    /** 스위치를 더 설명하는 요소의 id(`aria-describedby`). 라벨 밖의 보조 문장을 스크린 리더가 함께 읽게 한다. */
    describedBy?: string;
}

/** 보이는 라벨 요소의 id(`labelledBy`)나 `ariaLabel` 중 하나는 반드시 있어야 한다. */
type SwitchLabelProps =
    | { labelledBy: string; ariaLabel?: never }
    | { ariaLabel: string; labelledBy?: never };

export type SwitchProps = SwitchBaseProps & SwitchLabelProps;

/**
 * 트랙 44×24px. 누를 높이는 흐름 밖 `::before`로 위아래 10px씩 넓혀 44px로 맞춘다(DESIGN.md#DS-23). 트랙을
 * 키우지 않는 이유: 한 줄에 라벨과 나란히 서는 자리가 많아 줄 높이가 늘어난다. 경계(`border-control`)는 꺼진
 * 트랙(`secondary-700`)이 라이트 카드 위에서 1.23:1로 묻히기 때문에 두른다(WCAG 1.4.11).
 */
const TRACK =
    "group relative inline-flex h-6 w-11 shrink-0 cursor-pointer touch-manipulation items-center rounded-full border transition-colors before:absolute before:inset-x-0 before:-inset-y-2.5 before:content-[''] focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none disabled:cursor-not-allowed disabled:border-border-control disabled:bg-secondary-700 aria-busy:cursor-progress motion-reduce:transition-none";

const TRACK_ON = 'border-primary-600 bg-primary-600';
const TRACK_OFF = 'border-border-control bg-secondary-700';
const TRACK_LOCKED = 'border-border-control bg-secondary-800';

/**
 * 썸 18px. `border-box`라 좌우 경계 1px씩을 뺀 안쪽 폭이 42px이고, 꺼짐 2px·켜짐 22px 이동이 양쪽 여백을
 * 2px로 맞춘다. 흰 썸도 경계를 둘러 라이트의 흰 트랙 위에서 보이게 한다.
 */
const THUMB =
    'pointer-events-none inline-block size-4.5 rounded-full border border-border-control transition-transform group-disabled:bg-secondary-500 motion-reduce:transition-none';

function trackTone(checked: boolean, locked: boolean): string {
    if (locked) return TRACK_LOCKED;
    return checked ? TRACK_ON : TRACK_OFF;
}

/**
 * 켜고 끄는 설정의 공용 스위치(`role="switch"`). 누르면 바로 저장하는 자리에 쓴다. 저장 버튼과 함께 쓰는 체크박스를
 * 대신하지 않는다(DESIGN.md#DS-21). Enter·Space는 네이티브 `<button>`이 click으로 바꿔 준다.
 */
export function Switch({
    checked,
    onCheckedChange,
    labelledBy,
    ariaLabel,
    pending = false,
    disabled = false,
    locked = false,
    describedBy,
}: SwitchProps) {
    const handleClick = (): void => {
        if (pending) return;
        onCheckedChange(!checked);
    };

    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            aria-labelledby={labelledBy}
            aria-label={ariaLabel}
            aria-describedby={describedBy}
            aria-busy={pending || undefined}
            aria-disabled={pending || undefined}
            disabled={disabled}
            onClick={handleClick}
            className={cn(TRACK, trackTone(checked, locked))}
        >
            <span
                aria-hidden="true"
                className={cn(
                    THUMB,
                    locked ? 'bg-secondary-400' : 'bg-white',
                    checked ? 'translate-x-5.5' : 'translate-x-0.5'
                )}
            />
        </button>
    );
}
