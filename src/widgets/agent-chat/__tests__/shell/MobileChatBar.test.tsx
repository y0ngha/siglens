import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHROME_SLIDE_MS } from '@/shared/hooks/useInertWhenHidden';
import { MobileChatBar } from '@/widgets/agent-chat/shell/MobileChatBar';
import ko from '../../../../../messages/ko.json';

function bar(
    hidden: boolean,
    over: Partial<Parameters<typeof MobileChatBar>[0]> = {}
) {
    return (
        <NextIntlClientProvider locale="ko" messages={ko}>
            <MobileChatBar
                drawerOpen={false}
                hidden={hidden}
                triggerRef={createRef<HTMLButtonElement>()}
                onOpenDrawer={vi.fn()}
                newChatHref="/en/"
                hasMessages={false}
                {...over}
            />
        </NextIntlClientProvider>
    );
}

const barElement = () =>
    document.querySelector<HTMLElement>('[data-agent-chat-bar]');

/**
 * 바는 헤더와 함께 위로 미끄러져 나간다. `inert`를 바로 걸면 아직 보이는 "대화 목록" 버튼을 누른
 * 탭이 사라지므로, 다 빠져나간 뒤에만 건다(`useInertWhenHidden`).
 */
describe('MobileChatBar', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it('숨기 시작하면 바로 밀어내지만 inert는 슬라이드가 끝난 뒤에 건다', () => {
        const { rerender } = render(bar(false));
        rerender(bar(true));

        expect(barElement()?.className).toContain('-translate-y-');
        expect(barElement()).not.toHaveAttribute('inert');

        act(() => {
            vi.advanceTimersByTime(CHROME_SLIDE_MS);
        });
        expect(barElement()).toHaveAttribute('inert');
    });

    it('다시 보이면 그 렌더에서 바로 inert를 푼다', () => {
        const { rerender } = render(bar(true));
        act(() => {
            vi.advanceTimersByTime(CHROME_SLIDE_MS);
        });
        expect(barElement()).toHaveAttribute('inert');

        rerender(bar(false));

        expect(barElement()).not.toHaveAttribute('inert');
    });
});

describe('MobileChatBar 새 대화', () => {
    const NEW_CHAT = ko.widgets['agent-chat'].Sidebar.newChat;

    it('빈 화면은 이미 새 대화라 버튼을 두지 않는다', () => {
        render(bar(false));

        expect(screen.queryByRole('link', { name: NEW_CHAT })).toBeNull();
    });

    it('대화가 시작되면 첫 화면으로 가는 링크를 보이고, 누르면 떠나기 전에 할 일을 부른다', async () => {
        const onNewChat = vi.fn((event?: { preventDefault: () => void }) =>
            event?.preventDefault()
        );
        render(bar(false, { hasMessages: true, onNewChat }));

        const link = screen.getByRole('link', { name: NEW_CHAT });
        expect(link).toHaveAttribute('href', '/en/');
        await userEvent.setup().click(link);
        expect(onNewChat).toHaveBeenCalledTimes(1);
    });

    // 줄은 화면 폭 전체를 덮는다 — 가운데의 로고와 아바타(헤더 것)가 눌려야 한다.
    it('줄은 눌림을 통과시키고 두 버튼만 받는다', () => {
        render(bar(false, { hasMessages: true }));

        expect(barElement()).toHaveClass('pointer-events-none');
        expect(
            screen.getByRole('button', {
                name: ko.widgets['agent-chat'].ChatShell.openConversations,
            })
        ).toHaveClass('pointer-events-auto');
        expect(screen.getByRole('link', { name: NEW_CHAT })).toHaveClass(
            'pointer-events-auto'
        );
    });
});
