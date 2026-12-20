const { track } = vi.hoisted(() => ({ track: vi.fn() }));
vi.mock('@/shared/lib/funnel/trackFunnelEvent', () => ({
    trackFunnelEvent: track,
}));

import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PRIVACY_POLICY_V19_EFFECTIVE_AT } from '@/shared/config/privacyPolicyV19';
import { FunnelPathArea } from '@/shared/ui/FunnelPathArea';

const EFFECTIVE = Date.parse(PRIVACY_POLICY_V19_EFFECTIVE_AT);

type ClickListener = (
    event: Pick<Event, 'isTrusted' | 'target' | 'currentTarget'>
) => void;

/** 요소에 달리거나 떼어진 리스너 한 건. */
interface Registration {
    readonly target: EventTarget;
    readonly type: string;
    readonly listener: unknown;
}

type ListenerArgs = Parameters<HTMLElement['addEventListener']>;

/**
 * jsdom·happy-dom의 디스패치는 늘 `isTrusted=false`라 사람의 클릭을 만들 수 없다. 그래서 묶음이 DOM에 직접 단
 * 리스너를 꺼내 신뢰 입력 모양의 이벤트로 부른다. 스크립트 클릭이 버려지는지는 실제 `fireEvent`로 본다.
 */
describe('FunnelPathArea', () => {
    const added: Registration[] = [];
    const removed: Registration[] = [];

    /** 원래 동작은 그대로 두고 어느 요소에 무엇이 달렸는지만 적는다. */
    function recordListeners(
        method: 'addEventListener' | 'removeEventListener',
        log: Registration[]
    ): void {
        const original = HTMLElement.prototype[method];
        vi.spyOn(HTMLElement.prototype, method).mockImplementation(function (
            this: HTMLElement,
            ...args: ListenerArgs
        ) {
            log.push({ target: this, type: args[0], listener: args[1] });
            original.apply(this, args);
        });
    }

    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date(EFFECTIVE + 60_000));
        track.mockReset();
        added.length = 0;
        removed.length = 0;
        recordListeners('addEventListener', added);
        recordListeners('removeEventListener', removed);
    });

    afterEach(() => {
        vi.restoreAllMocks();
        vi.useRealTimers();
    });

    function renderArea() {
        const { container, unmount } = render(
            <section>
                <FunnelPathArea path="guide_symbol">
                    <a href="https://ai.siglens.io/?q=AAPL">
                        <span>애플</span>
                    </a>
                    <p>설명 글</p>
                </FunnelPathArea>
            </section>
        );
        const area = container.querySelector('div.contents');
        if (area === null) throw new Error('area not rendered');
        const listener = added.find(
            entry => entry.target === area && entry.type === 'click'
        )?.listener as ClickListener | undefined;
        if (listener === undefined) throw new Error('no click listener');
        return { area, listener, unmount };
    }

    it('상자를 만들지 않는 display: contents 래퍼다', () => {
        const { area } = renderArea();
        expect(area.className).toBe('contents');
        expect(area.parentElement?.tagName).toBe('SECTION');
    });

    it('묶음 안 링크를 사람이 누르면 path_clicked를 보낸다', () => {
        const { area, listener } = renderArea();

        listener({
            isTrusted: true,
            target: screen.getByText('애플'),
            currentTarget: area,
        });

        expect(track).toHaveBeenCalledTimes(1);
        expect(track).toHaveBeenCalledWith('path_clicked', {
            path: 'guide_symbol',
        });
    });

    it('링크가 아닌 곳의 클릭은 세지 않는다', () => {
        const { area, listener } = renderArea();

        listener({
            isTrusted: true,
            target: screen.getByText('설명 글'),
            currentTarget: area,
        });

        expect(track).not.toHaveBeenCalled();
    });

    it('스크립트가 만든 클릭(fireEvent, isTrusted=false)은 세지 않는다', () => {
        renderArea();

        fireEvent.click(screen.getByText('애플'));

        expect(track).not.toHaveBeenCalled();
    });

    it('방침 v19 시행 전에는 보내지 않는다', () => {
        vi.setSystemTime(new Date(EFFECTIVE - 1));
        const { area, listener } = renderArea();

        listener({
            isTrusted: true,
            target: screen.getByText('애플'),
            currentTarget: area,
        });

        expect(track).not.toHaveBeenCalled();
    });

    it('언마운트하면 리스너를 뗀다', () => {
        const { area, listener, unmount } = renderArea();

        unmount();

        expect(removed).toContainEqual({
            target: area,
            type: 'click',
            listener,
        });
    });
});
