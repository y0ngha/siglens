import { render, screen, fireEvent } from '@testing-library/react';
import { useRef } from 'react';
import { useOnClickOutside } from '@/shared/hooks/useOnClickOutside';
import { POPOVER_BACKDROP_ATTRIBUTE } from '@/shared/lib/popoverBackdrop';

function SingleRefHarness({
    handler,
    enabled = true,
}: {
    handler: () => void;
    enabled?: boolean;
}) {
    const ref = useRef<HTMLDivElement>(null);
    useOnClickOutside(ref, handler, { enabled });
    return (
        <div>
            <div ref={ref} data-testid="inside">
                Inside
            </div>
            <div data-testid="outside">Outside</div>
        </div>
    );
}

function MultiRefHarness({ handler }: { handler: () => void }) {
    const ref1 = useRef<HTMLDivElement>(null);
    const ref2 = useRef<HTMLDivElement>(null);
    useOnClickOutside([ref1, ref2], handler, { enabled: true });
    return (
        <div>
            <div ref={ref1} data-testid="inside1">
                Inside 1
            </div>
            <div ref={ref2} data-testid="inside2">
                Inside 2
            </div>
            <div data-testid="outside">Outside</div>
        </div>
    );
}

describe('useOnClickOutside', () => {
    // 백드롭은 자기 click에서 닫는다(PopoverSurface). pointerdown에서 닫으면 백드롭이 사라져
    // 뒤따르는 click이 아래 트리거로 가 팝오버가 다시 열린다.
    it('does not call handler on pointerdown on a popover backdrop itself', () => {
        const handler = vi.fn();
        render(<SingleRefHarness handler={handler} />);
        const backdrop = document.createElement('div');
        backdrop.setAttribute(POPOVER_BACKDROP_ATTRIBUTE, '');
        document.body.appendChild(backdrop);

        fireEvent.pointerDown(backdrop);

        expect(handler).not.toHaveBeenCalled();
        backdrop.remove();
    });

    // 백드롭 안의 패널(그 안의 다른 요소)은 평소대로 바깥이다 — 패널 안에 든 드롭다운이
    // 패널의 다른 곳을 누르면 닫혀야 한다.
    it('calls handler on pointerdown inside a backdrop but not on the backdrop itself', () => {
        const handler = vi.fn();
        render(<SingleRefHarness handler={handler} />);
        const backdrop = document.createElement('div');
        backdrop.setAttribute(POPOVER_BACKDROP_ATTRIBUTE, '');
        const panelChild = document.createElement('span');
        backdrop.appendChild(panelChild);
        document.body.appendChild(backdrop);

        fireEvent.pointerDown(panelChild);

        expect(handler).toHaveBeenCalledTimes(1);
        backdrop.remove();
    });

    it('calls handler on pointerdown outside ref', () => {
        const handler = vi.fn();
        render(<SingleRefHarness handler={handler} />);
        fireEvent.pointerDown(screen.getByTestId('outside'));
        expect(handler).toHaveBeenCalledTimes(1);
    });

    it('does not call handler on pointerdown inside ref', () => {
        const handler = vi.fn();
        render(<SingleRefHarness handler={handler} />);
        fireEvent.pointerDown(screen.getByTestId('inside'));
        expect(handler).not.toHaveBeenCalled();
    });

    it('does not call handler when disabled', () => {
        const handler = vi.fn();
        render(<SingleRefHarness handler={handler} enabled={false} />);
        fireEvent.pointerDown(screen.getByTestId('outside'));
        expect(handler).not.toHaveBeenCalled();
    });

    it('supports multiple refs — does not fire when clicking inside any ref', () => {
        const handler = vi.fn();
        render(<MultiRefHarness handler={handler} />);
        fireEvent.pointerDown(screen.getByTestId('inside1'));
        expect(handler).not.toHaveBeenCalled();
        fireEvent.pointerDown(screen.getByTestId('inside2'));
        expect(handler).not.toHaveBeenCalled();
    });

    it('supports multiple refs — fires when clicking outside all refs', () => {
        const handler = vi.fn();
        render(<MultiRefHarness handler={handler} />);
        fireEvent.pointerDown(screen.getByTestId('outside'));
        expect(handler).toHaveBeenCalledTimes(1);
    });
});
