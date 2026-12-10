import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ModelId } from '@y0ngha/siglens-core';
import { koMessage } from '@/shared/test-utils/koMessage';
import { ModelSelector } from '@/widgets/analysis/ModelSelector';

const ALLOWED_MODELS: readonly ModelId[] = [
    'gemini-3.5-flash-lite',
    'deepseek-v4.1-flash',
    'claude-sonnet-5-5',
] as const;

function renderSelector(
    props: Partial<{
        selectedModel: ModelId;
        onModelChange: (m: ModelId) => void;
        allowedModels: readonly ModelId[];
        disabled: boolean;
    }> = {}
) {
    const onModelChange = props.onModelChange ?? vi.fn();
    return {
        onModelChange,
        ...render(
            <ModelSelector
                selectedModel={props.selectedModel ?? 'gemini-3.5-flash-lite'}
                onModelChange={onModelChange}
                allowedModels={props.allowedModels ?? ALLOWED_MODELS}
                disabled={props.disabled}
            />
        ),
    };
}

describe('ModelSelector', () => {
    it('renders trigger button with selected model label', () => {
        renderSelector({ selectedModel: 'gemini-3.5-flash-lite' });
        expect(
            screen.getByRole('button', {
                name: koMessage('widgets.analysis.ModelSelector.1db1df'),
            })
        ).toBeInTheDocument();
        expect(screen.getByText('Flash Lite 3.5')).toBeInTheDocument();
    });

    it('opens dropdown on trigger click and shows allowed models', async () => {
        const user = userEvent.setup();
        renderSelector();

        await user.click(
            screen.getByRole('button', {
                name: koMessage('widgets.analysis.ModelSelector.1db1df'),
            })
        );

        const listbox = screen.getByRole('listbox');
        expect(listbox).toBeInTheDocument();
        expect(screen.getByText('DeepSeek Flash')).toBeInTheDocument();
        expect(screen.getByText('Sonnet 5.5')).toBeInTheDocument();
    });

    it('clicking a model option calls onModelChange and closes dropdown', async () => {
        const user = userEvent.setup();
        const { onModelChange } = renderSelector({
            selectedModel: 'gemini-3.5-flash-lite',
        });

        await user.click(
            screen.getByRole('button', {
                name: koMessage('widgets.analysis.ModelSelector.1db1df'),
            })
        );

        const flashOption = screen
            .getAllByRole('option')
            .find(
                o =>
                    o.textContent?.includes('Flash') &&
                    !o.textContent?.includes('Lite')
            );
        await user.click(flashOption!);

        expect(onModelChange).toHaveBeenCalledWith('deepseek-v4.1-flash');
        expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    });

    it('disabled prop prevents dropdown from opening', async () => {
        const user = userEvent.setup();
        renderSelector({ disabled: true });

        await user.click(
            screen.getByRole('button', {
                name: koMessage('widgets.analysis.ModelSelector.1db1df'),
            })
        );

        expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    });

    it('Escape closes the dropdown', async () => {
        const user = userEvent.setup();
        renderSelector();

        await user.click(
            screen.getByRole('button', {
                name: koMessage('widgets.analysis.ModelSelector.1db1df'),
            })
        );
        expect(screen.getByRole('listbox')).toBeInTheDocument();

        await user.keyboard('{Escape}');
        expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    });

    it('Escape does not propagate past the dropdown, so an ancestor Escape listener (e.g. a wrapping settings popover) does not also fire', async () => {
        const user = userEvent.setup();
        renderSelector();

        await user.click(
            screen.getByRole('button', {
                name: koMessage('widgets.analysis.ModelSelector.1db1df'),
            })
        );
        expect(screen.getByRole('listbox')).toBeInTheDocument();

        const outerHandler = vi.fn();
        document.addEventListener('keydown', outerHandler);
        try {
            await user.keyboard('{Escape}');
        } finally {
            document.removeEventListener('keydown', outerHandler);
        }

        expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
        expect(outerHandler).not.toHaveBeenCalled();
    });

    it('renders the "AI 모델" label with AA-contrast-safe secondary-400 text, not secondary-500', () => {
        renderSelector();
        const label = screen.getByText(
            koMessage('widgets.analysis.ModelSelector.label')
        );
        expect(label.className).toContain('text-secondary-400');
        expect(label.className).not.toContain('text-secondary-500');
        // 한글 라벨이라 대문자·넓은 자간을 쓰지 않는다(DESIGN.md "문구 규약").
        expect(label.className).not.toContain('uppercase');
        expect(screen.queryByText('AI MODEL')).toBeNull();
    });

    describe('listbox keyboard navigation', () => {
        it('ArrowDown selects the next model and wraps to the first after the last', async () => {
            const user = userEvent.setup();
            const { onModelChange } = renderSelector({
                selectedModel: 'claude-sonnet-5-5',
            });

            await user.click(
                screen.getByRole('button', {
                    name: koMessage('widgets.analysis.ModelSelector.1db1df'),
                })
            );
            await user.keyboard('{ArrowDown}');

            // claude-sonnet-5-5 is the last of ALLOWED_MODELS, so ArrowDown wraps
            expect(onModelChange).toHaveBeenCalledWith('gemini-3.5-flash-lite');
        });

        it('ArrowUp selects the previous model and wraps to the last from the first', async () => {
            const user = userEvent.setup();
            const { onModelChange } = renderSelector({
                selectedModel: 'gemini-3.5-flash-lite',
            });

            await user.click(
                screen.getByRole('button', {
                    name: koMessage('widgets.analysis.ModelSelector.1db1df'),
                })
            );
            await user.keyboard('{ArrowUp}');

            expect(onModelChange).toHaveBeenCalledWith('claude-sonnet-5-5');
        });

        it('Home selects the first model in the list', async () => {
            const user = userEvent.setup();
            const { onModelChange } = renderSelector({
                selectedModel: 'claude-sonnet-5-5',
            });

            await user.click(
                screen.getByRole('button', {
                    name: koMessage('widgets.analysis.ModelSelector.1db1df'),
                })
            );
            await user.keyboard('{Home}');

            expect(onModelChange).toHaveBeenCalledWith('gemini-3.5-flash-lite');
        });

        it('End selects the last model in the list', async () => {
            const user = userEvent.setup();
            const { onModelChange } = renderSelector({
                selectedModel: 'gemini-3.5-flash-lite',
            });

            await user.click(
                screen.getByRole('button', {
                    name: koMessage('widgets.analysis.ModelSelector.1db1df'),
                })
            );
            await user.keyboard('{End}');

            expect(onModelChange).toHaveBeenCalledWith('claude-sonnet-5-5');
        });
    });

    it('pressing Enter on a focused option selects it and closes the dropdown', async () => {
        const user = userEvent.setup();
        const { onModelChange } = renderSelector({
            selectedModel: 'gemini-3.5-flash-lite',
        });

        await user.click(
            screen.getByRole('button', {
                name: koMessage('widgets.analysis.ModelSelector.1db1df'),
            })
        );
        const flashOption = screen
            .getAllByRole('option')
            .find(
                o =>
                    o.textContent?.includes('Flash') &&
                    !o.textContent?.includes('Lite')
            )!;
        flashOption.focus();
        await user.keyboard('{Enter}');

        expect(onModelChange).toHaveBeenCalledWith('deepseek-v4.1-flash');
        expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    });

    it('pressing Space on a focused option selects it and closes the dropdown', async () => {
        const user = userEvent.setup();
        const { onModelChange } = renderSelector({
            selectedModel: 'gemini-3.5-flash-lite',
        });

        await user.click(
            screen.getByRole('button', {
                name: koMessage('widgets.analysis.ModelSelector.1db1df'),
            })
        );
        const flashOption = screen
            .getAllByRole('option')
            .find(
                o =>
                    o.textContent?.includes('Flash') &&
                    !o.textContent?.includes('Lite')
            )!;
        flashOption.focus();
        await user.keyboard(' ');

        expect(onModelChange).toHaveBeenCalledWith('deepseek-v4.1-flash');
        expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    });
});
