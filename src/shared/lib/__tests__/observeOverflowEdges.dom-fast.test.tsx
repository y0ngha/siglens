import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { observeOverflowEdges } from '../observeOverflowEdges';

type Call = readonly [name: string, ...args: unknown[]];

let resizeCalls: Call[] = [];
let mutationCalls: Call[] = [];
let resizeCallback: () => void = () => {};
let mutationCallback: () => void = () => {};
let scrollWidth = 500;

class FakeResizeObserver {
    constructor(cb: () => void) {
        resizeCallback = cb;
    }
    observe(el: Element) {
        resizeCalls.push(['observe', el]);
    }
    disconnect() {
        resizeCalls.push(['disconnect']);
    }
}

class FakeMutationObserver {
    constructor(cb: () => void) {
        mutationCallback = cb;
    }
    observe(el: Element, options: unknown) {
        mutationCalls.push(['observe', el, options]);
    }
    disconnect() {
        mutationCalls.push(['disconnect']);
    }
}

function makeRail() {
    const rail = document.createElement('nav');
    rail.append(document.createElement('a'), document.createElement('a'));
    return rail;
}

describe('observeOverflowEdges', () => {
    beforeEach(() => {
        scrollWidth = 500;
        resizeCalls = [];
        mutationCalls = [];
        vi.stubGlobal('ResizeObserver', FakeResizeObserver);
        vi.stubGlobal('MutationObserver', FakeMutationObserver);
        vi.spyOn(
            HTMLElement.prototype,
            'scrollWidth',
            'get'
        ).mockImplementation(() => scrollWidth);
        vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(
            300
        );
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('줄과 각 자식의 크기를, 줄의 자식·글자 변화를 관찰한다', () => {
        const rail = makeRail();
        observeOverflowEdges(rail);

        expect(resizeCalls).toEqual([
            ['disconnect'],
            ['observe', rail],
            ['observe', rail.children[0]],
            ['observe', rail.children[1]],
        ]);
        expect(mutationCalls).toEqual([
            [
                'observe',
                rail,
                { childList: true, characterData: true, subtree: true },
            ],
        ]);
    });

    it('크기가 바뀌면 다시 재서 속성을 고친다', () => {
        const rail = makeRail();
        observeOverflowEdges(rail);
        expect(rail).toHaveAttribute('data-overflow-end');

        scrollWidth = 300;
        resizeCallback();

        expect(rail).not.toHaveAttribute('data-overflow-end');
    });

    it('항목이 바뀌면 관찰을 끊고 새 자식까지 다시 건 뒤 다시 잰다', () => {
        const rail = makeRail();
        observeOverflowEdges(rail);
        resizeCalls = [];
        const added = document.createElement('a');
        rail.append(added);
        scrollWidth = 300;

        mutationCallback();

        expect(resizeCalls).toEqual([
            ['disconnect'],
            ['observe', rail],
            ['observe', rail.children[0]],
            ['observe', rail.children[1]],
            ['observe', added],
        ]);
        expect(rail).not.toHaveAttribute('data-overflow-end');
    });

    it('정리하면 두 관찰자를 끊고 스크롤해도 속성이 바뀌지 않는다', () => {
        const rail = makeRail();
        const cleanup = observeOverflowEdges(rail);
        resizeCalls = [];
        cleanup();

        scrollWidth = 300;
        rail.dispatchEvent(new Event('scroll'));

        expect(resizeCalls).toEqual([['disconnect']]);
        expect(mutationCalls).toContainEqual(['disconnect']);
        expect(rail).toHaveAttribute('data-overflow-end');
    });
});
