import { render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useOverflowEdges } from '../useOverflowEdges';

function Rail({ enabled }: { readonly enabled?: boolean }) {
    const ref = useRef<HTMLDivElement>(null);
    useOverflowEdges(ref, enabled);
    return (
        <div ref={ref} data-testid="rail">
            <span>가</span>
        </div>
    );
}

function measure(scrollWidth: number, clientWidth: number) {
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(
        scrollWidth
    );
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(
        clientWidth
    );
}

describe('useOverflowEdges', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('넘치는 줄에 오른쪽 속성을 건다', () => {
        measure(500, 300);
        const { getByTestId } = render(<Rail />);

        expect(getByTestId('rail')).toHaveAttribute('data-overflow-end');
    });

    it('enabled가 false면 측정하지 않는다', () => {
        measure(500, 300);
        const { getByTestId } = render(<Rail enabled={false} />);

        expect(getByTestId('rail')).not.toHaveAttribute('data-overflow-end');
    });

    it('enabled가 false에서 true로 바뀌면 그때 측정한다', () => {
        measure(500, 300);
        const { getByTestId, rerender } = render(<Rail enabled={false} />);
        expect(getByTestId('rail')).not.toHaveAttribute('data-overflow-end');

        rerender(<Rail enabled />);

        expect(getByTestId('rail')).toHaveAttribute('data-overflow-end');
    });

    it('ref가 비어 있으면 던지지 않고 관찰하지 않는다', () => {
        const observe = vi.fn();
        vi.stubGlobal(
            'ResizeObserver',
            class {
                observe = observe;
                disconnect() {}
            }
        );
        function Empty() {
            const ref = useRef<HTMLDivElement>(null);
            useOverflowEdges(ref);
            return null;
        }

        expect(() => render(<Empty />)).not.toThrow();
        expect(observe).not.toHaveBeenCalled();
        vi.unstubAllGlobals();
    });
});
