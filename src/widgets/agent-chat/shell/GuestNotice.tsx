'use client';

/**
 * 비회원 안내 한 줄 — 대화가 이 탭에만 남는다는 사실과, 그것을 지키는 유일한 동작(로그인). 마지막 답 끝에 붙어 함께 스크롤된다
 * (`MessageList`의 `endNote`).
 */
import { useTranslations } from 'next-intl';

interface GuestNoticeProps {
    readonly loginHref: string;
    /**
     * 서버가 비회원 대화를 저장하는 중이면 참. "저장되지 않아요"가 사실이 아니므로 로그인하면 얻는 것으로 문구를
     * 바꾼다(보관 일수는 개인정보처리방침이 알린다).
     */
    readonly stored?: boolean;
}

/** 안내 문구와 로그인 링크를 그린다. */
export function GuestNotice({ loginHref, stored = false }: GuestNoticeProps) {
    const t = useTranslations('widgets.agent-chat');
    return (
        <p className="mt-2 flex w-full flex-wrap items-center justify-center text-center text-xs text-secondary-400">
            {stored
                ? t('ChatShell.guestNoticeWhenStored')
                : t('ChatShell.guestNotice')}{' '}
            <a
                href={loginHref}
                // 상자 높이를 44px로 둔다(DESIGN.md#DS-23). 바로 위가 복사·평가 버튼 줄이라 `TOUCH_TARGET_44`처럼 상자 밖으로
                // 누를 영역을 늘리면 그 버튼의 탭을 가로챈다.
                className="inline-flex min-h-11 items-center rounded px-1 font-medium text-primary-400 underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
            >
                {t('ChatShell.loginCta')}
            </a>
        </p>
    );
}
