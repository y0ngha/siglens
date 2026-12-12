// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useDialog } from '@/shared/hooks/useDialog';

function DialogHarness() {
    const { isOpen, open, close, dialogRef, triggerRef } = useDialog();
    return (
        <>
            <button ref={triggerRef} onClick={open}>
                Open
            </button>
            {isOpen && (
                <dialog ref={dialogRef} data-testid="dialog" onClose={close}>
                    <p>Dialog content</p>
                    <button onClick={close}>Close</button>
                </dialog>
            )}
        </>
    );
}

describe('useDialog', () => {
    it('starts closed', () => {
        render(<DialogHarness />);
        expect(screen.queryByTestId('dialog')).not.toBeInTheDocument();
    });

    it('opens on trigger click', async () => {
        const user = userEvent.setup();
        render(<DialogHarness />);
        await user.click(screen.getByText('Open'));
        expect(screen.getByTestId('dialog')).toBeInTheDocument();
    });

    it('closes on close button click', async () => {
        const user = userEvent.setup();
        render(<DialogHarness />);
        await user.click(screen.getByText('Open'));
        expect(screen.getByTestId('dialog')).toBeInTheDocument();
        await user.click(screen.getByText('Close'));
        expect(screen.queryByTestId('dialog')).not.toBeInTheDocument();
    });

    it('closes on Escape key', async () => {
        const user = userEvent.setup();
        render(<DialogHarness />);
        await user.click(screen.getByText('Open'));
        expect(screen.getByTestId('dialog')).toBeInTheDocument();
        await user.keyboard('{Escape}');
        expect(screen.queryByTestId('dialog')).not.toBeInTheDocument();
    });

    // 네이티브 모달은 배경 클릭이 dialog 엘리먼트 자신에게 도달한다(바깥 요소는 inert).
    // 소비자는 target === currentTarget 확인으로 "배경 클릭 닫기"를 구현한다.
    it('closes when the backdrop (dialog element itself) is clicked', async () => {
        const user = userEvent.setup();
        render(<DialogHarness />);
        await user.click(screen.getByText('Open'));
        expect(screen.getByTestId('dialog')).toBeInTheDocument();
        await user.click(screen.getByTestId('dialog'));
        expect(screen.queryByTestId('dialog')).not.toBeInTheDocument();
    });

    // 안에서 누르고 배경에서 떼면 click은 공통 조상(dialog)으로 온다. 드래그로 글자를 고르다 나간 것이라 닫지 않는다.
    it('stays open when a press starts inside and is released on the backdrop', async () => {
        const user = userEvent.setup();
        render(<DialogHarness />);
        await user.click(screen.getByText('Open'));
        const dialog = screen.getByTestId('dialog');
        await user.pointer([
            {
                keys: '[MouseLeft>]',
                target: screen.getByText('Dialog content'),
            },
            { target: dialog },
            { keys: '[/MouseLeft]', target: dialog },
        ]);
        expect(screen.getByTestId('dialog')).toBeInTheDocument();
    });

    // 스크린리더 활성화처럼 포인터 없이 만든 click(`detail === 0`)은 누름 기록이 없어도 배경이면 닫는다.
    it('closes on a pointerless click on the backdrop', async () => {
        const user = userEvent.setup();
        render(<DialogHarness />);
        await user.click(screen.getByText('Open'));
        fireEvent.click(screen.getByTestId('dialog'), { detail: 0 });
        expect(screen.queryByTestId('dialog')).not.toBeInTheDocument();
    });

    it('stays open on a pointerless click inside the dialog', async () => {
        const user = userEvent.setup();
        render(<DialogHarness />);
        await user.click(screen.getByText('Open'));
        fireEvent.click(screen.getByText('Dialog content'), { detail: 0 });
        expect(screen.getByTestId('dialog')).toBeInTheDocument();
    });

    it('removes its backdrop listeners when it closes', async () => {
        const user = userEvent.setup();
        render(<DialogHarness />);
        await user.click(screen.getByText('Open'));
        const dialog = screen.getByTestId('dialog');
        const remove = vi.spyOn(dialog, 'removeEventListener');
        await user.click(screen.getByText('Close'));
        expect(remove).toHaveBeenCalledWith(
            'pointerdown',
            expect.any(Function)
        );
        expect(remove).toHaveBeenCalledWith('click', expect.any(Function));
    });

    it('returns focus to trigger after closing', async () => {
        const user = userEvent.setup();
        render(<DialogHarness />);
        const trigger = screen.getByText('Open');
        await user.click(trigger);
        await user.click(screen.getByText('Close'));
        expect(trigger).toHaveFocus();
    });
});
