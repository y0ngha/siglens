import { act, render, screen, fireEvent } from '@testing-library/react';
import { koMessage } from '@/shared/test-utils/koMessage';
import { InfoTooltip, TOOLTIP_CLOSE_DELAY_MS } from '@/shared/ui/InfoTooltip';

// useEscapeKey/useOnClickOutside are left real (not mocked) so the tests below
// can exercise the actual Escape/click-outside close paths, the same style
// the header popover tests (`HeaderPreferencesMenu`) use.
vi.mock('@/shared/lib/tooltipPosition', () => ({
    getTooltipPosition: () => ({ top: 100, left: 200 }),
}));

describe('InfoTooltip', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('renders the trigger button', () => {
        render(<InfoTooltip>Tooltip content</InfoTooltip>);
        expect(
            screen.getByRole('button', {
                name: koMessage('shared.ui.InfoTooltip.9b3193'),
            })
        ).toBeInTheDocument();
    });

    // 보이는 ⓘ는 24px라 손가락으로 맞히기 어렵다 — 누를 영역만 44×44로 넓힌다(DESIGN.md#DS-23).
    it('widens the 24px trigger to a 44x44 hit area without growing the box', () => {
        render(<InfoTooltip>Tooltip content</InfoTooltip>);
        const trigger = screen.getByRole('button', {
            name: koMessage('shared.ui.InfoTooltip.9b3193'),
        });
        expect(trigger).toHaveClass(
            'min-h-6',
            'min-w-6',
            'relative',
            'after:size-11',
            'after:-translate-1/2'
        );
    });

    it('uses the label prop as the trigger name when given', () => {
        render(<InfoTooltip label="Score help">Tooltip content</InfoTooltip>);
        expect(
            screen.getByRole('button', { name: 'Score help' })
        ).toBeInTheDocument();
    });

    it('caps the tooltip width to the viewport minus both side paddings', () => {
        render(<InfoTooltip>Tooltip content</InfoTooltip>);
        fireEvent.click(screen.getByRole('button'));
        // 위치 계산은 왼쪽만 여백(8px)에 고정한다 — 폭이 화면 폭 - 16px을 넘지 않아야 오른쪽으로 넘치지 않는다.
        expect(screen.getByRole('tooltip').className).toContain(
            'max-w-[min(20rem,calc(100vw-1rem))]'
        );
    });

    it('does not show tooltip content initially', () => {
        render(<InfoTooltip>Tooltip content</InfoTooltip>);
        expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    });

    it('shows tooltip on click', () => {
        render(<InfoTooltip>Tooltip content</InfoTooltip>);
        fireEvent.click(
            screen.getByRole('button', {
                name: koMessage('shared.ui.InfoTooltip.9b3193'),
            })
        );
        expect(screen.getByRole('tooltip')).toBeInTheDocument();
        expect(screen.getByText('Tooltip content')).toBeInTheDocument();
    });

    it('hides tooltip on second click', () => {
        render(<InfoTooltip>Tooltip content</InfoTooltip>);
        const trigger = screen.getByRole('button', {
            name: koMessage('shared.ui.InfoTooltip.9b3193'),
        });
        fireEvent.click(trigger);
        expect(screen.getByRole('tooltip')).toBeInTheDocument();
        fireEvent.click(trigger);
        expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    });

    it('sets aria-expanded based on open state', () => {
        render(<InfoTooltip>Tooltip content</InfoTooltip>);
        const trigger = screen.getByRole('button', {
            name: koMessage('shared.ui.InfoTooltip.9b3193'),
        });
        expect(trigger).toHaveAttribute('aria-expanded', 'false');
        fireEvent.click(trigger);
        expect(trigger).toHaveAttribute('aria-expanded', 'true');
    });

    it('sets aria-describedby when tooltip is open', () => {
        render(<InfoTooltip>Tooltip content</InfoTooltip>);
        const trigger = screen.getByRole('button', {
            name: koMessage('shared.ui.InfoTooltip.9b3193'),
        });
        expect(trigger).not.toHaveAttribute('aria-describedby');
        fireEvent.click(trigger);
        const tooltipId = screen.getByRole('tooltip').getAttribute('id');
        expect(trigger).toHaveAttribute('aria-describedby', tooltipId);
    });

    it('applies additional className', () => {
        render(<InfoTooltip className="custom-class">Content</InfoTooltip>);
        expect(screen.getByRole('button').className).toContain('custom-class');
    });

    it('shows tooltip on pointer enter (mouse) and hides on pointer leave', () => {
        render(<InfoTooltip>Tooltip content</InfoTooltip>);
        const trigger = screen.getByRole('button', {
            name: koMessage('shared.ui.InfoTooltip.9b3193'),
        });

        fireEvent.pointerEnter(trigger, { pointerType: 'mouse' });
        expect(screen.getByRole('tooltip')).toBeInTheDocument();

        fireEvent.pointerLeave(trigger, { pointerType: 'mouse' });
        act(() => {
            vi.advanceTimersByTime(TOOLTIP_CLOSE_DELAY_MS);
        });
        expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    });

    it('keeps the tooltip open when the pointer moves from the trigger onto the tooltip', () => {
        render(<InfoTooltip>Tooltip content</InfoTooltip>);
        const trigger = screen.getByRole('button', {
            name: koMessage('shared.ui.InfoTooltip.9b3193'),
        });

        fireEvent.pointerEnter(trigger, { pointerType: 'mouse' });
        fireEvent.pointerLeave(trigger, { pointerType: 'mouse' });
        fireEvent.pointerEnter(screen.getByRole('tooltip'), {
            pointerType: 'mouse',
        });
        act(() => {
            vi.advanceTimersByTime(TOOLTIP_CLOSE_DELAY_MS * 2);
        });

        expect(screen.getByRole('tooltip')).toBeInTheDocument();
    });

    it('closes once the pointer leaves the tooltip', () => {
        render(<InfoTooltip>Tooltip content</InfoTooltip>);
        const trigger = screen.getByRole('button', {
            name: koMessage('shared.ui.InfoTooltip.9b3193'),
        });

        fireEvent.pointerEnter(trigger, { pointerType: 'mouse' });
        const tooltip = screen.getByRole('tooltip');
        fireEvent.pointerLeave(trigger, { pointerType: 'mouse' });
        fireEvent.pointerEnter(tooltip, { pointerType: 'mouse' });
        fireEvent.pointerLeave(tooltip, { pointerType: 'mouse' });
        act(() => {
            vi.advanceTimersByTime(TOOLTIP_CLOSE_DELAY_MS);
        });

        expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    });

    it('touch pointer enter/leave does not open the tooltip (touch already opens via tap/click)', () => {
        render(<InfoTooltip>Tooltip content</InfoTooltip>);
        const trigger = screen.getByRole('button', {
            name: koMessage('shared.ui.InfoTooltip.9b3193'),
        });

        fireEvent.pointerEnter(trigger, { pointerType: 'touch' });
        expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    });

    it('Escape closes an open tooltip', () => {
        render(<InfoTooltip>Tooltip content</InfoTooltip>);
        fireEvent.click(
            screen.getByRole('button', {
                name: koMessage('shared.ui.InfoTooltip.9b3193'),
            })
        );
        expect(screen.getByRole('tooltip')).toBeInTheDocument();

        fireEvent.keyDown(document, { key: 'Escape' });
        expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    });

    it('does not close on Escape while composing (IME cancel key)', () => {
        render(<InfoTooltip>Tooltip content</InfoTooltip>);
        fireEvent.click(
            screen.getByRole('button', {
                name: koMessage('shared.ui.InfoTooltip.9b3193'),
            })
        );
        expect(screen.getByRole('tooltip')).toBeInTheDocument();

        fireEvent.keyDown(document, { key: 'Escape', isComposing: true });
        expect(screen.getByRole('tooltip')).toBeInTheDocument();
    });

    it('clicking outside the trigger and tooltip closes it', () => {
        render(
            <div>
                <InfoTooltip>Tooltip content</InfoTooltip>
                <button type="button">outside</button>
            </div>
        );
        fireEvent.click(
            screen.getByRole('button', {
                name: koMessage('shared.ui.InfoTooltip.9b3193'),
            })
        );
        expect(screen.getByRole('tooltip')).toBeInTheDocument();

        fireEvent.pointerDown(screen.getByRole('button', { name: 'outside' }));
        expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    });

    it('clicking inside the open tooltip does not close it', () => {
        render(<InfoTooltip>Tooltip content</InfoTooltip>);
        fireEvent.click(
            screen.getByRole('button', {
                name: koMessage('shared.ui.InfoTooltip.9b3193'),
            })
        );
        const tooltip = screen.getByRole('tooltip');

        fireEvent.pointerDown(tooltip);
        expect(screen.getByRole('tooltip')).toBeInTheDocument();
    });

    it('positions the tooltip via CSS vars computed from the trigger rect and marks it visible once positioned', () => {
        render(<InfoTooltip>Tooltip content</InfoTooltip>);
        fireEvent.click(
            screen.getByRole('button', {
                name: koMessage('shared.ui.InfoTooltip.9b3193'),
            })
        );

        const tooltip = screen.getByRole('tooltip');
        expect(tooltip.style.getPropertyValue('--tt')).toBe('100px');
        expect(tooltip.style.getPropertyValue('--tl')).toBe('200px');
        expect(tooltip.classList.contains('visible')).toBe(true);
        expect(tooltip.classList.contains('invisible')).toBe(false);
    });
});
