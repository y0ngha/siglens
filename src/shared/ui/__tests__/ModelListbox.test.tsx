import { fireEvent, render, screen, within } from '@testing-library/react';
import type { ModelId } from '@y0ngha/siglens-core';
import { ModelListbox } from '@/shared/ui/ModelListbox';

// isFreeModel: 'free-model'은 무료, 나머지는 유료로 처리한다.
vi.mock('@y0ngha/siglens-core', async actual => {
    const mod = await actual<typeof import('@y0ngha/siglens-core')>();
    return {
        ...mod,
        isFreeModel: (id: ModelId) => id === ('free-model' as ModelId),
    };
});

const MODELS = [
    'gemini-3.5-flash-lite',
    'claude-sonnet-5-5',
    'claude-opus-5-5',
] as ModelId[];

function renderListbox(
    selected: ModelId,
    overrides: Partial<Parameters<typeof ModelListbox>[0]> = {}
) {
    const onChange = vi.fn();
    const onClose = vi.fn();
    render(
        <ModelListbox
            ref={null}
            models={MODELS}
            selected={selected}
            onChange={onChange}
            onClose={onClose}
            ariaLabel="AI 모델 목록"
            className="top-full left-0"
            {...overrides}
        />
    );
    return { onChange, onClose, listbox: screen.getByRole('listbox') };
}

describe('ModelListbox', () => {
    it('marks only the selected option as selected and tabbable', () => {
        renderListbox('claude-sonnet-5-5' as ModelId);
        const opts = screen.getAllByRole('option');

        expect(opts.map(o => o.getAttribute('aria-selected'))).toEqual([
            'false',
            'true',
            'false',
        ]);
        expect(opts.map(o => o.tabIndex)).toEqual([-1, 0, -1]);
        expect(opts[1]!.textContent).toContain('✓');
    });

    it('moves focus to the selected option when it opens', () => {
        renderListbox('claude-sonnet-5-5' as ModelId);
        expect(screen.getAllByRole('option')[1]).toHaveFocus();
    });

    it('shows each model label and full name from the display table', () => {
        renderListbox('gemini-3.5-flash-lite' as ModelId);
        expect(screen.getByText('Flash Lite 3.5')).toBeInTheDocument();
        expect(screen.getByText('Gemini 3.5 Flash Lite')).toBeInTheDocument();
    });

    it.each([
        ['ArrowDown', 'gemini-3.5-flash-lite', 'claude-sonnet-5-5', 1],
        ['ArrowDown', 'claude-opus-5-5', 'gemini-3.5-flash-lite', 0],
        ['ArrowUp', 'claude-sonnet-5-5', 'gemini-3.5-flash-lite', 0],
        ['ArrowUp', 'gemini-3.5-flash-lite', 'claude-opus-5-5', 2],
        ['Home', 'claude-opus-5-5', 'gemini-3.5-flash-lite', 0],
        ['End', 'gemini-3.5-flash-lite', 'claude-opus-5-5', 2],
    ] as const)(
        '%s from %s selects %s and moves DOM focus to it',
        (key, from, to, index) => {
            const { onChange, onClose, listbox } = renderListbox(
                from as ModelId
            );
            fireEvent.keyDown(listbox, { key });

            expect(onChange).toHaveBeenCalledWith(to);
            expect(screen.getAllByRole('option')[index]).toHaveFocus();
            expect(onClose).not.toHaveBeenCalled();
        }
    );

    it.each(['Enter', ' '])(
        'pressing %j on an option selects it and closes',
        key => {
            const { onChange, onClose } = renderListbox(
                'gemini-3.5-flash-lite' as ModelId
            );
            fireEvent.keyDown(screen.getAllByRole('option')[2]!, { key });

            expect(onChange).toHaveBeenCalledWith('claude-opus-5-5');
            expect(onClose).toHaveBeenCalledTimes(1);
        }
    );

    it('clicking an option selects it and closes', () => {
        const { onChange, onClose } = renderListbox(
            'gemini-3.5-flash-lite' as ModelId
        );
        fireEvent.click(screen.getAllByRole('option')[1]!);

        expect(onChange).toHaveBeenCalledWith('claude-sonnet-5-5');
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('Escape closes without letting the key reach an outer listener', () => {
        const outer = vi.fn();
        document.addEventListener('keydown', outer);
        const { onChange, onClose, listbox } = renderListbox(
            'gemini-3.5-flash-lite' as ModelId
        );
        fireEvent.keyDown(listbox, { key: 'Escape' });
        document.removeEventListener('keydown', outer);

        expect(onClose).toHaveBeenCalledTimes(1);
        expect(onChange).not.toHaveBeenCalled();
        expect(outer).not.toHaveBeenCalled();
    });

    it('shows the access badge per tier — member/byok, none for free', () => {
        renderListbox('free-model' as ModelId, {
            models: [
                'free-model',
                'claude-sonnet-5-5',
                'claude-opus-5-5',
            ] as ModelId[],
        });
        const opts = screen.getAllByRole('option');

        // 'free-model'은 레지스트리에 없는 ID다 — 뱃지는 조용히 생략되고,
        // 렌더가 죽지 않아야 한다(`ModelAccessBadge`의 방어 경로).
        expect(opts[0]!.textContent).not.toMatch(/MEMBER|BYOK/);
        expect(opts[1]!.textContent).toContain('MEMBER');
        expect(opts[2]!.textContent).toContain('BYOK');
    });

    it('hides every access badge when showAccessBadge is false', () => {
        renderListbox('claude-sonnet-5-5' as ModelId, {
            models: ['claude-sonnet-5-5', 'claude-opus-5-5'] as ModelId[],
            showAccessBadge: false,
        });
        for (const option of screen.getAllByRole('option')) {
            expect(option.textContent).not.toMatch(/MEMBER|BYOK/);
        }
    });

    describe('none option', () => {
        function renderWithNone(selected: ModelId | null) {
            const onSelectNone = vi.fn();
            const result = renderListbox(selected as ModelId, {
                selected,
                none: { label: '설정 안 함', onSelect: onSelectNone },
            });
            return { ...result, onSelectNone };
        }

        it('puts the none option first and marks it selected when selected is null', () => {
            renderWithNone(null);
            const opts = screen.getAllByRole('option');

            expect(opts.map(o => o.getAttribute('aria-selected'))).toEqual([
                'true',
                'false',
                'false',
                'false',
            ]);
            expect(opts[0]).toHaveTextContent('설정 안 함');
            expect(opts[0]).toHaveFocus();
        });

        it('clicking none calls onSelect and closes without touching onChange', () => {
            const { onChange, onClose, onSelectNone } = renderWithNone(
                'gemini-3.5-flash-lite' as ModelId
            );
            fireEvent.click(screen.getByRole('option', { name: /설정 안 함/ }));

            expect(onSelectNone).toHaveBeenCalledTimes(1);
            expect(onChange).not.toHaveBeenCalled();
            expect(onClose).toHaveBeenCalledTimes(1);
        });

        it('ArrowUp from the first model lands on none', () => {
            const first = renderWithNone('gemini-3.5-flash-lite' as ModelId);
            fireEvent.keyDown(first.listbox, { key: 'ArrowUp' });
            expect(first.onSelectNone).toHaveBeenCalledTimes(1);
            expect(screen.getAllByRole('option')[0]).toHaveFocus();
        });

        it('ArrowUp from none wraps to the last model', () => {
            const { onChange, listbox } = renderWithNone(null);
            fireEvent.keyDown(listbox, { key: 'ArrowUp' });
            expect(onChange).toHaveBeenCalledWith('claude-opus-5-5');
        });

        it('Home selects none', () => {
            const { onSelectNone, listbox } = renderWithNone(
                'claude-opus-5-5' as ModelId
            );
            fireEvent.keyDown(listbox, { key: 'Home' });
            expect(onSelectNone).toHaveBeenCalledTimes(1);
        });
    });

    describe('groups', () => {
        const GROUPS = [
            { label: 'Claude (Anthropic)', models: MODELS.slice(1) },
            { label: 'Gemini (Google)', models: MODELS.slice(0, 1) },
        ];

        it('renders each group under a labelled heading in the given order', () => {
            renderListbox('claude-opus-5-5' as ModelId, { groups: GROUPS });

            const claude = screen.getByRole('group', {
                name: 'Claude (Anthropic)',
            });
            expect(
                within(claude)
                    .getAllByRole('option')
                    .map(o => o.getAttribute('aria-selected'))
            ).toEqual(['false', 'true']);
            expect(
                within(
                    screen.getByRole('group', { name: 'Gemini (Google)' })
                ).getAllByRole('option')
            ).toHaveLength(1);
        });

        it('keyboard navigation follows group order across group boundaries', () => {
            const { onChange, listbox } = renderListbox(
                'claude-opus-5-5' as ModelId,
                { groups: GROUPS }
            );
            fireEvent.keyDown(listbox, { key: 'ArrowDown' });

            expect(onChange).toHaveBeenCalledWith('gemini-3.5-flash-lite');
            expect(screen.getAllByRole('option')[2]).toHaveFocus();
        });
    });

    describe('unavailableModels', () => {
        const PAUSED = 'claude-sonnet-5-5' as ModelId;

        it('목록에 남기되 aria-disabled로 그리고 배지 대신 라벨을 붙인다', () => {
            renderListbox('gemini-3.5-flash-lite' as ModelId, {
                unavailableModels: [PAUSED],
                unavailableLabel: '일시 중단',
            });
            const paused = screen.getAllByRole('option')[1]!;

            expect(paused).toHaveAttribute('aria-disabled', 'true');
            expect(paused).toHaveAttribute('aria-selected', 'false');
            expect(paused.tabIndex).toBe(-1);
            expect(within(paused).getByText('일시 중단')).toBeInTheDocument();
            expect(within(paused).queryByText('MEMBER')).toBeNull();
        });

        it('클릭과 Enter로 고를 수 없다', () => {
            const { onChange, onClose } = renderListbox(
                'gemini-3.5-flash-lite' as ModelId,
                { unavailableModels: [PAUSED], unavailableLabel: '일시 중단' }
            );
            const paused = screen.getAllByRole('option')[1]!;

            fireEvent.click(paused);
            fireEvent.keyDown(paused, { key: 'Enter' });

            expect(onChange).not.toHaveBeenCalled();
            expect(onClose).not.toHaveBeenCalled();
        });

        it('방향키는 고를 수 없는 항목을 건너뛴다', () => {
            const { onChange, listbox } = renderListbox(
                'gemini-3.5-flash-lite' as ModelId,
                { unavailableModels: [PAUSED], unavailableLabel: '일시 중단' }
            );

            fireEvent.keyDown(listbox, { key: 'ArrowDown' });

            expect(onChange).toHaveBeenCalledWith('claude-opus-5-5');
            expect(screen.getAllByRole('option')[2]).toHaveFocus();
        });

        it('선택된 모델이 고를 수 없게 된 상태에서 ArrowUp은 마지막 선택 가능 항목으로 간다', () => {
            const { onChange, listbox } = renderListbox(PAUSED, {
                unavailableModels: [PAUSED],
                unavailableLabel: '일시 중단',
            });

            fireEvent.keyDown(listbox, { key: 'ArrowUp' });

            expect(onChange).toHaveBeenCalledWith('claude-opus-5-5');
        });
    });
});
