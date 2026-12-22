'use client';

/**
 * `lg` 미만 대화 화면의 헤더 줄 두 버튼 — 왼쪽 끝의 메뉴(대화 목록 서랍)와 오른쪽 끝의 새 대화. 사이트 헤더 한 줄에 얹혀,
 * 대화 화면이 헤더 한 줄만 쓰게 한다. 아래로 스크롤하면 헤더와 함께 위로 숨는다.
 */
import { useTranslations } from 'next-intl';
import type { RefObject } from 'react';
import { useInertWhenHidden } from '@/shared/hooks/useInertWhenHidden';
import { BUTTON_ICON_GHOST } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { MenuIcon, PlusIcon } from '@/shared/ui/StrokeIcons';

interface MobileChatBarProps {
    readonly drawerOpen: boolean;
    /** 헤더와 같이 숨었는가(`useHideOnScrollDown` — `lg` 미만에서만 참이 된다). */
    readonly hidden: boolean;
    readonly triggerRef: RefObject<HTMLButtonElement | null>;
    readonly onOpenDrawer: () => void;
    /** 새 대화가 열리는 주소(로케일 접두 첫 화면). */
    readonly newChatHref: string;
    /** 새 대화로 떠나기 직전에 할 일(비회원은 브라우저에 남긴 대화를 지운다). */
    readonly onNewChat?: () => void;
    /** 대화가 시작됐는가. 빈 화면은 이미 새 대화라 버튼을 보이지 않는다. */
    readonly hasMessages: boolean;
}

/**
 * 헤더는 다른 위젯이라 그 안에 넣지 못한다. 대신 헤더와 같은 높이로 고정해 위에 얹고, 헤더 줄의 양쪽 여백과 헤더 햄버거 감춤은
 * `globals.css`가 `data-agent-chat-bar`를 보고 맡는다(서버 HTML에 있어 첫 페인트부터 맞는다). 메뉴는 이 버튼 하나다 —
 * 헤더 햄버거에 있던 비회원 언어·테마는 서랍 아래에 있다.
 */
export function MobileChatBar({
    drawerOpen,
    hidden,
    triggerRef,
    onOpenDrawer,
    newChatHref,
    onNewChat,
    hasMessages,
}: MobileChatBarProps) {
    const t = useTranslations('widgets.agent-chat');
    // 다 미끄러져 나간 뒤에만 `inert` — 나가는 중에 누른 "대화 목록" 탭이 사라지지 않게(HeaderShell과 같은 훅).
    const inert = useInertWhenHidden(hidden);
    return (
        <div
            data-scroll-chrome=""
            // globals.css가 이 표식으로 헤더 여백을 비우고 헤더 햄버거를 감춘다.
            data-agent-chat-bar=""
            inert={inert}
            className={cn(
                // 헤더(z-50) 바로 위. 대화 목록 서랍(z-60)보다는 아래다. 줄 가운데의 로고와 아바타는 헤더 것이라 눌림을 막지 않는다.
                'pointer-events-none fixed inset-x-1.5 top-0 z-51 flex h-(--header-h) items-center justify-between transition-transform duration-200 motion-reduce:transition-none lg:hidden',
                hidden && '-translate-y-full'
            )}
        >
            <button
                ref={triggerRef}
                type="button"
                onClick={onOpenDrawer}
                aria-label={t('ChatShell.openConversations')}
                // vaul은 닫힌 동안 서랍 내용을 언마운트해 id가 열렸을 때만 있다 — 없는
                // 요소를 가리키는 참조는 잘못된 ARIA다.
                aria-controls={
                    drawerOpen ? 'agent-chat-sidebar-drawer' : undefined
                }
                aria-expanded={drawerOpen}
                className={cn(BUTTON_ICON_GHOST, 'pointer-events-auto')}
            >
                <MenuIcon className="size-5" />
            </button>
            {hasMessages && (
                // 문서 이동이라 화면 상태도 함께 비워진다(서랍의 "새 대화"와 같은 곳).
                <a
                    href={newChatHref}
                    onClick={onNewChat}
                    aria-label={t('Sidebar.newChat')}
                    className={cn(BUTTON_ICON_GHOST, 'pointer-events-auto')}
                >
                    <PlusIcon className="size-5" />
                </a>
            )}
        </div>
    );
}
