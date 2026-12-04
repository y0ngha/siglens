'use client';

import { useTranslations } from 'next-intl';
import { BUTTON_OUTLINE } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { useLogout } from '../hooks/useLogout';

/**
 * 자리마다 모양이 다르다. `menu`는 사용자 메뉴의 한 줄, `outline`은 `/account` 맨 아래의 테두리
 * 버튼(DESIGN.md#DS-20 보조 액션)이다.
 */
const VARIANT_CLASS = {
    menu: 'flex w-full items-center rounded px-3 py-2 text-left text-sm text-secondary-200 transition-colors hover:bg-secondary-800 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none aria-disabled:cursor-default aria-disabled:text-secondary-500',
    outline: cn(
        BUTTON_OUTLINE,
        'h-11 w-full px-4 text-sm aria-disabled:cursor-default aria-disabled:text-secondary-500 sm:w-auto'
    ),
} as const;

interface LogoutButtonProps {
    readonly variant?: keyof typeof VARIANT_CLASS;
}

export function LogoutButton({ variant = 'menu' }: LogoutButtonProps) {
    const t = useTranslations('features.auth-logout');
    const { pending, logout } = useLogout();
    return (
        <button
            type="button"
            aria-disabled={pending}
            onClick={() => {
                // `disabled`는 포커스를 body로 떨어뜨린다(REACT.md#AX-3) — 대기 중에는 눌러도 무시한다.
                if (!pending) logout();
            }}
            className={VARIANT_CLASS[variant]}
        >
            {pending ? t('LogoutButton.3bc873') : t('LogoutButton.3879f0')}
        </button>
    );
}
