'use client';

/**
 * 비회원 안내 한 줄 — 대화가 이 탭에만 남는다는 사실과, 그것을 지키는 유일한 동작(로그인).
 */
import { useTranslations } from 'next-intl';

interface GuestNoticeProps {
    readonly loginHref: string;
}

/** 안내 문구와 로그인 링크를 그린다. */
export function GuestNotice({ loginHref }: GuestNoticeProps) {
    const t = useTranslations('widgets.agent-chat');
    return (
        <p className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-center px-4 text-center text-xs text-secondary-400">
            {t('ChatShell.guestNotice')}{' '}
            <a
                href={loginHref}
                // 상자 높이를 44px로 둔다(DESIGN.md#DS-23). 바로 아래가 입력창이라 `TOUCH_TARGET_44`처럼 상자 밖으로
                // 누를 영역을 늘리면 입력창 윗부분의 탭을 가로챈다.
                className="inline-flex min-h-11 items-center rounded px-1 font-medium text-primary-400 underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
            >
                {t('ChatShell.loginCta')}
            </a>
        </p>
    );
}
