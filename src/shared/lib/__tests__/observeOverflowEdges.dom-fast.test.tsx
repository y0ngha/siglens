import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { observeOverflowEdges } from '../observeOverflowEdges';

const resizeCallbacks: Array<() => void> = [];
const mutationCallbacks: Array<() => void> = [];
const resizeDisconnect = vi.fn();
const mutationDisconnect = vi.fn();
const observed: Element[] = [];

let scrollWidth = 500;

function makeRail() {
    const rail = document.createElement('nav');
    rail.append(document.createElement('a'), document.createElement('a'));
    return rail;
}

describe('observeOverflowEdges', () => {
    beforeEach(() => {
        scrollWidth = 500;
        resizeCallbacks.length = 0;
        mutationCallbacks.length = 0;
        observed.length = 0;
        resizeDisconnect.mockClear();
        mutationDisconnect.mockClear();
        vi.stubGlobal(
            'ResizeObserver',
            class {
                constructor(cb: () => void) {
                    resizeCallbacks.push(cb);
                }
                observe(el: Element) {
                    observed.push(el);
                }
                disconnect = resizeDisconnect;
            }
        );
        vi.stubGlobal(
            'MutationObserver',
            class {
                constructor(cb: () => void) {
                    mutationCallbacks.push(cb);
                }
                observe() {}
                disconnect = mutationDisconnect;
            }
        );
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

    it('크기가 바뀌면 다시 재서 속성을 고친다', () => {
        const rail = makeRail();
        observeOverflowEdges(rail);
        expect(rail).toHaveAttribute('data-overflow-end');

        scrollWidth = 300;
        resizeCallbacks[0]();

        expect(rail).not.toHaveAttribute('data-overflow-end');
    });

    it('항목이 바뀌면 다시 재고 새 자식까지 관찰한다', () => {
        const rail = makeRail();
        observeOverflowEdges(rail);
        const added = document.createElement('a');
        rail.append(added);
        scrollWidth = 300;

        mutationCallbacks[0]();

        expect(rail).not.toHaveAttribute('data-overflow-end');
        expect(observed).toContain(added);
    });

    it('정리하면 관찰을 끊고 스크롤해도 속성이 바뀌지 않는다', () => {
        const rail = makeRail();
        const cleanup = observeOverflowEdges(rail);
        cleanup();

        scrollWidth = 300;
        rail.dispatchEvent(new Event('scroll'));

        expect(resizeDisconnect).toHaveBeenCalled();
        expect(mutationDisconnect).toHaveBeenCalled();
        expect(rail).toHaveAttribute('data-overflow-end');
    });
});
