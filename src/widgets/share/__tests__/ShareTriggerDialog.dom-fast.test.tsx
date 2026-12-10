import { render, screen, fireEvent } from '@testing-library/react';
import { koMessage } from '@/shared/test-utils/koMessage';
import { ShareTriggerDialog } from '../ui/ShareTriggerDialog';

describe('ShareTriggerDialog', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();

    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('renders the title', () => {
        render(
            <ShareTriggerDialog onConfirm={onConfirm} onCancel={onCancel} />
        );
        expect(
            screen.getByRole('heading', {
                name: koMessage('widgets.share.ShareTriggerDialog.5481d6'),
            })
        ).toBeInTheDocument();
    });

    it('renders the body copy', () => {
        render(
            <ShareTriggerDialog onConfirm={onConfirm} onCancel={onCancel} />
        );
        expect(
            screen.getByText(/이 종목의 AI 분석이 아직 없어요/)
        ).toBeInTheDocument();
    });

    it('renders the primary CTA button', () => {
        render(
            <ShareTriggerDialog onConfirm={onConfirm} onCancel={onCancel} />
        );
        expect(
            screen.getByRole('button', {
                name: koMessage('widgets.share.ShareTriggerDialog.cc6aae'),
            })
        ).toBeInTheDocument();
    });

    it('renders the secondary cancel button', () => {
        render(
            <ShareTriggerDialog onConfirm={onConfirm} onCancel={onCancel} />
        );
        expect(
            screen.getByRole('button', { name: '다음에' })
        ).toBeInTheDocument();
    });

    it('calls onConfirm when the primary CTA is clicked', () => {
        render(
            <ShareTriggerDialog onConfirm={onConfirm} onCancel={onCancel} />
        );
        fireEvent.click(
            screen.getByRole('button', {
                name: koMessage('widgets.share.ShareTriggerDialog.cc6aae'),
            })
        );
        expect(onConfirm).toHaveBeenCalledTimes(1);
    });

    it('calls onCancel when the secondary button is clicked', () => {
        render(
            <ShareTriggerDialog onConfirm={onConfirm} onCancel={onCancel} />
        );
        fireEvent.click(screen.getByRole('button', { name: '다음에' }));
        expect(onCancel).toHaveBeenCalledTimes(1);
    });

    it('renders the header close button', () => {
        render(
            <ShareTriggerDialog onConfirm={onConfirm} onCancel={onCancel} />
        );
        expect(
            screen.getByRole('button', { name: '닫기' })
        ).toBeInTheDocument();
    });

    it('calls onCancel when the header close button is clicked', () => {
        render(
            <ShareTriggerDialog onConfirm={onConfirm} onCancel={onCancel} />
        );
        fireEvent.click(screen.getByRole('button', { name: '닫기' }));
        expect(onCancel).toHaveBeenCalledTimes(1);
    });

    it('focuses the header close button on open (useFocusTrap moves to first focusable)', () => {
        render(
            <ShareTriggerDialog onConfirm={onConfirm} onCancel={onCancel} />
        );
        // useFocusTrap focuses the first focusable element: the header close
        // button, so an Enter right after opening dismisses instead of confirming.
        expect(document.activeElement).toBe(
            screen.getByRole('button', { name: '닫기' })
        );
    });
});
