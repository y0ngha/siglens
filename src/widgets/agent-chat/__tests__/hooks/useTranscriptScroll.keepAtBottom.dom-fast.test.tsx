import { act, renderHook } from '@testing-library/react';
import type { UIEvent } from 'react';
import { describe, expect, it } from 'vitest';
import { useTranscriptScroll } from '@/widgets/agent-chat/hooks/useTranscriptScroll';
import { SCROLL_BUTTON_ZONE_PX } from '@/widgets/agent-chat/scrollButtonLayout';

/** 스크롤 상자를 흉내 낸다 — 높이 값과, 후속 질문 칩(없음)을 찾는 질의만 필요하다. */
function fakeBox(init: {
    scrollHeight: number;
    scrollTop: number;
    clientHeight: number;
}) {
    return {
        ...init,
        querySelector: () => null,
        hasAttribute: () => false,
    } as unknown as {
        scrollHeight: number;
        scrollTop: number;
        clientHeight: number;
    } & HTMLDivElement;
}

const scrollEvent = (el: object) =>
    ({ currentTarget: el }) as unknown as UIEvent<HTMLDivElement>;

function setup(box: ReturnType<typeof fakeBox>) {
    const hook = renderHook(() => useTranscriptScroll([], false));
    hook.result.current.containerRef.current = box;
    return hook;
}

describe('useTranscriptScroll — keepAtBottomIfWasThere', () => {
    it('마지막 스크롤 때 맨 아래 근처였으면 내용이 자란 뒤 맨 아래로 붙인다', () => {
        const box = fakeBox({
            scrollHeight: 1000,
            scrollTop: 600,
            clientHeight: 400,
        });
        const { result } = setup(box);
        act(() => result.current.handleScroll(scrollEvent(box)));
        // 카드가 붙어 내용이 커졌다 — 스크롤 이벤트 없이 `scrollHeight`만 자란다.
        box.scrollHeight = 1200;
        act(() => result.current.keepAtBottomIfWasThere());
        expect(box.scrollTop).toBe(1200);
    });

    it('위로 올려 읽던 사람의 자리는 건드리지 않는다', () => {
        const box = fakeBox({
            scrollHeight: 1000,
            scrollTop: 100,
            clientHeight: 400,
        });
        const { result } = setup(box);
        act(() => result.current.handleScroll(scrollEvent(box)));
        box.scrollHeight = 1200;
        act(() => result.current.keepAtBottomIfWasThere());
        expect(box.scrollTop).toBe(100);
    });

    it('맨 아래에서 위로 올라갔다가 다시 내용이 붙으면 올라간 자리를 지킨다', () => {
        const box = fakeBox({
            scrollHeight: 1000,
            scrollTop: 600,
            clientHeight: 400,
        });
        const { result } = setup(box);
        act(() => result.current.handleScroll(scrollEvent(box)));
        box.scrollTop = 200;
        act(() => result.current.handleScroll(scrollEvent(box)));
        box.scrollHeight = 1200;
        act(() => result.current.keepAtBottomIfWasThere());
        expect(box.scrollTop).toBe(200);
    });

    it('아직 스크롤 이벤트가 없었으면(열자마자) 맨 아래로 본다', () => {
        const box = fakeBox({
            scrollHeight: 500,
            scrollTop: 0,
            clientHeight: 500,
        });
        const { result } = setup(box);
        box.scrollHeight = 700;
        act(() => result.current.keepAtBottomIfWasThere());
        expect(box.scrollTop).toBe(700);
    });

    it('스크롤 상자가 아직 없으면 아무 일도 하지 않는다', () => {
        const { result } = renderHook(() => useTranscriptScroll([], false));
        expect(() => result.current.keepAtBottomIfWasThere()).not.toThrow();
    });

    it('호출할 때마다 같은 함수다(효과 의존성에 넣어도 다시 돌지 않는다)', () => {
        const { result, rerender } = renderHook(() =>
            useTranscriptScroll([], false)
        );
        const first = result.current.keepAtBottomIfWasThere;
        rerender();
        expect(result.current.keepAtBottomIfWasThere).toBe(first);
    });
});

/** 후속 질문 칩이 있는 스크롤 상자: 뷰포트 아래쪽 끝(`bottom`)과 칩의 위·아래를 정한다. */
function boxWithChips(
    chips: { top: number; bottom: number },
    stripped = false
) {
    // 버튼 띠를 비운 상태면 영역이 띠만큼 줄어 있다.
    const height = 400 - (stripped ? SCROLL_BUTTON_ZONE_PX : 0);
    const box = {
        scrollHeight: 2000,
        scrollTop: 1500,
        clientHeight: height,
        hasAttribute: () => stripped,
        // 맨 아래에서 100px 떨어져 있다(80px 문턱 밖).
        getBoundingClientRect: () => ({ top: 0, bottom: height }),
        querySelector: () => ({ getBoundingClientRect: () => chips }),
    };
    return box as unknown as HTMLDivElement;
}

describe('useTranscriptScroll — 후속 질문 칩 위의 맨 아래로 버튼', () => {
    it('맨 아래에서 떨어져 있어도 칩이 버튼 띠에 걸쳐 보이면 버튼을 감춘다', () => {
        // 칩이 뷰포트 아래쪽 끝 위 40px 안쪽(= 버튼이 놓일 자리)까지 내려와 있다.
        const box = boxWithChips({ top: 330, bottom: 374 });
        const { result } = setup(box as never);
        act(() => result.current.handleScroll(scrollEvent(box)));
        expect(result.current.showScrollButton).toBe(false);
    });

    it('칩 일부만 뷰포트 아래 끝에 걸쳐도 감춘다', () => {
        const box = boxWithChips({ top: 380, bottom: 430 });
        const { result } = setup(box as never);
        act(() => result.current.handleScroll(scrollEvent(box)));
        expect(result.current.showScrollButton).toBe(false);
    });

    it('칩이 버튼 띠 위쪽에 모두 있으면 버튼을 보인다(가리지 않는다)', () => {
        const box = boxWithChips({ top: 200, bottom: 300 });
        const { result } = setup(box as never);
        act(() => result.current.handleScroll(scrollEvent(box)));
        expect(result.current.showScrollButton).toBe(true);
    });

    it('칩이 뷰포트 아래로 완전히 내려가 있으면 다시 보인다', () => {
        const box = boxWithChips({ top: 420, bottom: 470 });
        const { result } = setup(box as never);
        act(() => result.current.handleScroll(scrollEvent(box)));
        expect(result.current.showScrollButton).toBe(true);
    });

    it('칩이 없으면 맨 아래에서 떨어졌을 때 그대로 보인다', () => {
        const box = fakeBox({
            scrollHeight: 2000,
            scrollTop: 1500,
            clientHeight: 400,
        });
        const { result } = setup(box);
        act(() => result.current.handleScroll(scrollEvent(box)));
        expect(result.current.showScrollButton).toBe(true);
    });

    it('버튼 띠로 영역이 줄어 있어도 판정은 줄기 전과 같다(칩이 띠에 걸치면 감춘다)', () => {
        const box = boxWithChips({ top: 330, bottom: 374 }, true);
        const { result } = setup(box as never);
        act(() => result.current.handleScroll(scrollEvent(box)));
        expect(result.current.showScrollButton).toBe(false);
    });

    it('버튼 띠로 영역이 줄어 있어도 칩이 띠 위쪽에 모두 있으면 보인다', () => {
        const box = boxWithChips({ top: 200, bottom: 300 }, true);
        const { result } = setup(box as never);
        act(() => result.current.handleScroll(scrollEvent(box)));
        expect(result.current.showScrollButton).toBe(true);
    });
});
