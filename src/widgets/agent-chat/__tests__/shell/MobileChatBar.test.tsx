import { act, render } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHROME_SLIDE_MS } from '@/shared/hooks/useInertWhenHidden';
import { MobileChatBar } from '@/widgets/agent-chat/shell/MobileChatBar';
import ko from '../../../../../messages/ko.json';

function bar(hidden: boolean) {
    return (
        <NextIntlClientProvider locale="ko" messages={ko}>
            <MobileChatBar
                title="대화"
                drawerOpen={false}
                hidden={hidden}
                triggerRef={createRef<HTMLButtonElement>()}
                onOpenDrawer={vi.fn()}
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
