import { fireEvent, render, screen } from '@testing-library/react';
import { useBackdropDismiss } from '@/shared/hooks/useBackdropDismiss';

function Harness({ onDismiss }: { readonly onDismiss: () => void }) {
    const handlers = useBackdropDismiss(onDismiss);
    return (
        <div data-testid="backdrop" role="presentation" {...handlers}>
            <input aria-label="field" />
        </div>
    );
}

function setup() {
    const onDismiss = vi.fn();
    render(<Harness onDismiss={onDismiss} />);
    return {
        onDismiss,
        backdrop: screen.getByTestId('backdrop'),
        field: screen.getByLabelText('field'),
    };
}

describe('useBackdropDismiss', () => {
    it('누름과 뗌이 모두 배경이면 닫는다', () => {
        const { onDismiss, backdrop } = setup();
        fireEvent.pointerDown(backdrop);
        fireEvent.click(backdrop, { detail: 1 });
        expect(onDismiss).toHaveBeenCalledTimes(1);
    });

    it('안에서 누르고 배경에서 떼면(드래그로 글자 고르기) 닫지 않는다', () => {
        const { onDismiss, backdrop, field } = setup();
        fireEvent.pointerDown(field);
        fireEvent.click(backdrop, { detail: 1 });
        expect(onDismiss).not.toHaveBeenCalled();
    });

    it('안을 누른 click은 닫지 않는다', () => {
        const { onDismiss, field } = setup();
        fireEvent.pointerDown(field);
        fireEvent.click(field, { detail: 1 });
        expect(onDismiss).not.toHaveBeenCalled();
    });

    it('포인터 없는 click(detail 0, 스크린리더 활성화)은 앞선 누름 없이도 닫는다', () => {
        const { onDismiss, backdrop } = setup();
        fireEvent.click(backdrop, { detail: 0 });
        expect(onDismiss).toHaveBeenCalledTimes(1);
    });

    it('배경 누름은 한 번의 click에만 쓰인다', () => {
        const { onDismiss, backdrop } = setup();
        fireEvent.pointerDown(backdrop);
        fireEvent.click(backdrop, { detail: 1 });
        fireEvent.click(backdrop, { detail: 1 });
        expect(onDismiss).toHaveBeenCalledTimes(1);
    });
});
