'use client';

/**
 * `lg` 미만의 대화 목록 버튼. 사이트 헤더 한 줄의 왼쪽 끝에 얹혀, 대화 화면이 헤더 한 줄만 쓰게 한다. 아래로 스크롤하면
 * 헤더와 함께 위로 숨는다.
 */
import { useTranslations } from 'next-intl';
import type { RefObject } from 'react';
import { useInertWhenHidden } from '@/shared/hooks/useInertWhenHidden';
import { BUTTON_ICON_GHOST } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { HistoryIcon } from '@/shared/ui/StrokeIcons';

interface MobileChatBarProps {
    readonly drawerOpen: boolean;
    /** 헤더와 같이 숨었는가(`useHideOnScrollDown` — `lg` 미만에서만 참이 된다). */
    readonly hidden: boolean;
    readonly triggerRef: RefObject<HTMLButtonElement | null>;
    readonly onOpenDrawer: () => void;
}

/**
 * 헤더는 다른 위젯이라 그 안에 넣지 못한다. 대신 헤더와 같은 높이로 고정해 위에 얹고, 헤더 줄의 왼쪽 여백은
 * `globals.css`가 `data-agent-chat-bar`를 보고 비운다(서버 HTML에 있어 첫 페인트부터 맞는다). 햄버거가 이미 메뉴
 * 아이콘이므로 여기는 지난 대화를 뜻하는 시계 아이콘을 쓴다.
 */
export function MobileChatBar({
    drawerOpen,
    hidden,
    triggerRef,
    onOpenDrawer,
}: MobileChatBarProps) {
    const t = useTranslations('widgets.agent-chat');
    // 다 미끄러져 나간 뒤에만 `inert` — 나가는 중에 누른 "대화 목록" 탭이 사라지지 않게(HeaderShell과 같은 훅).
    const inert = useInertWhenHidden(hidden);
    return (
        <div
            data-scroll-chrome=""
            // globals.css가 이 표식으로 헤더 왼쪽 여백을 비운다.
            data-agent-chat-bar=""
            inert={inert}
            className={cn(
                // 헤더(z-50) 바로 위. 대화 목록 서랍(z-60)보다는 아래다.
                'fixed top-0 left-1.5 z-51 flex h-(--header-h) items-center transition-transform duration-200 motion-reduce:transition-none lg:hidden',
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
                className={BUTTON_ICON_GHOST}
            >
                <HistoryIcon className="size-5" />
            </button>
        </div>
    );
}
