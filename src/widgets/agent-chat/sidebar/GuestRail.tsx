'use client';

/**
 * 비회원 레일 — 목록이 없으므로 빈 검색창 대신 로그인하면 무엇을 얻는지 안내한다. 같은 브라우저로 돌아오면 마지막
 * 대화가 다시 열리므로, 새로 시작하는 "새 대화"를 맨 위에 둔다.
 */
import { useTranslations } from 'next-intl';
import { clearGuestChat } from '@/features/agent-chat/lib/guestChatStore';
import { BUTTON_OUTLINE } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { PlusIcon } from '@/shared/ui/StrokeIcons';
import { AI_RAISED_CONTROL } from '../aiSurfaceStyles';
import { RailFooter } from './RailFooter';

interface GuestRailProps {
    readonly loginHref: string;
    readonly signupHref: string;
    readonly siteUrl: string;
    readonly localePrefix: string;
}

/** 로그인 안내 카드와 레일 푸터를 그린다. */
export function GuestRail({
    loginHref,
    signupHref,
    siteUrl,
    localePrefix,
}: GuestRailProps) {
    const t = useTranslations('widgets.agent-chat');
    return (
        <nav
            aria-label={t('Sidebar.9a7569')}
            className="flex h-full flex-col gap-3 p-3"
        >
            {/* 브라우저에 남긴 대화 키를 지우고 첫 화면을 새로 연다(문서 이동이라 화면 상태도 함께 비워진다). */}
            <a
                href={`${localePrefix}/`}
                onClick={clearGuestChat}
                className={cn(
                    AI_RAISED_CONTROL,
                    'inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium text-secondary-100'
                )}
            >
                <PlusIcon className="size-4 text-primary-400" />
                {t('Sidebar.newChat')}
            </a>
            <div className="surface-raised rounded-lg p-4">
                <p className="text-sm font-medium text-secondary-100">
                    {t('Sidebar.guestTitle')}
                </p>
                <p className="mt-1.5 text-xs leading-5 text-secondary-400">
                    {t('Sidebar.guestBody')}
                </p>
                <div className="mt-3 flex items-center gap-1">
                    <a
                        href={loginHref}
                        className={cn(
                            BUTTON_OUTLINE,
                            'min-h-11 rounded-lg px-4 text-sm'
                        )}
                    >
                        {t('Sidebar.guestCta')}
                    </a>
                    {/* 모바일 대화 화면은 헤더 햄버거를 감추므로 가입도 여기서 간다. `lg`부터는 헤더에 회원가입이 있다. */}
                    <a
                        href={signupHref}
                        className="inline-flex min-h-11 items-center rounded px-3 text-sm font-medium text-primary-400 underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none lg:hidden"
                    >
                        {t('Sidebar.guestSignup')}
                    </a>
                </div>
            </div>
            <div className="flex-1" />
            <RailFooter siteUrl={siteUrl} localePrefix={localePrefix} />
        </nav>
    );
}
