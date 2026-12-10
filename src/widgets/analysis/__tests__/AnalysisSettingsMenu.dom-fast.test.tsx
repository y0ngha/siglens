import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DEEPSEEK_V4_1_FLASH_MODEL, type ModelId } from '@y0ngha/siglens-core';
import { mockViewport } from '@/__tests__/utils/mockViewport';
import { koMessage } from '@/shared/test-utils/koMessage';
import { AnalysisSettingsMenu } from '@/widgets/analysis/AnalysisSettingsMenu';

const ALLOWED_MODELS: readonly ModelId[] = [
    DEEPSEEK_V4_1_FLASH_MODEL,
    'gemini-3.5-flash-lite',
] as const;

function renderMenu(
    props: Partial<{
        modelId: ModelId;
        allowedModels: readonly ModelId[];
        handleModelChange: (m: ModelId) => void;
        reasoning: boolean;
        setReasoning: (v: boolean) => void;
        canUseReasoning: boolean;
        isReasoningSupported?: boolean;
        openSignupNudge: () => void;
    }> = {}
) {
    const handleModelChange = props.handleModelChange ?? vi.fn();
    const setReasoning = props.setReasoning ?? vi.fn();
    const openSignupNudge = props.openSignupNudge ?? vi.fn();
    return {
        handleModelChange,
        setReasoning,
        openSignupNudge,
        ...render(
            <AnalysisSettingsMenu
                modelId={props.modelId ?? DEEPSEEK_V4_1_FLASH_MODEL}
                allowedModels={props.allowedModels ?? ALLOWED_MODELS}
                handleModelChange={handleModelChange}
                reasoning={props.reasoning ?? false}
                setReasoning={setReasoning}
                canUseReasoning={props.canUseReasoning ?? true}
                isReasoningSupported={props.isReasoningSupported ?? true}
                openSignupNudge={openSignupNudge}
            />
        ),
    };
}

function gearButton() {
    return screen.getByRole('button', { name: /^분석 설정/ });
}

// AnalysisSettingsMenu now reads useIsMobileViewport (for the PopoverSurface
// mobile/desktop split, see the nested describe below) — jsdom has no
// matchMedia implementation, so every test needs it stubbed. Default to
// desktop; the mobile-placement tests override with their own stub.
describe('AnalysisSettingsMenu', () => {
    beforeEach(() => {
        mockViewport(false);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('opens the popover on gear click', async () => {
        const user = userEvent.setup();
        renderMenu();

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

        await user.click(gearButton());

        expect(
            screen.getByRole('dialog', { name: '분석 설정' })
        ).toBeInTheDocument();
    });

    it('names the dialog via aria-labelledby pointing at the visible <h2>, not a redundant aria-label', async () => {
        const user = userEvent.setup();
        renderMenu();

        await user.click(gearButton());

        const dialog = screen.getByRole('dialog');
        const labelledById = dialog.getAttribute('aria-labelledby');
        expect(labelledById).toBeTruthy();
        expect(dialog.getAttribute('aria-label')).toBeNull();

        const heading = document.getElementById(labelledById!);
        expect(heading).not.toBeNull();
        expect(heading?.tagName).toBe('H2');
        expect(heading?.textContent).toBe('분석 설정');
    });

    it('closes the popover on a second gear click', async () => {
        const user = userEvent.setup();
        renderMenu();

        await user.click(gearButton());
        expect(screen.getByRole('dialog')).toBeInTheDocument();

        await user.click(gearButton());
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('Escape closes the popover and returns focus to the gear', async () => {
        const user = userEvent.setup();
        renderMenu();

        await user.click(gearButton());
        expect(screen.getByRole('dialog')).toBeInTheDocument();

        await user.keyboard('{Escape}');

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(document.activeElement).toBe(gearButton());
    });

    it('click outside closes the popover and returns focus to the gear', async () => {
        const user = userEvent.setup();
        render(
            <div>
                <AnalysisSettingsMenu
                    modelId={DEEPSEEK_V4_1_FLASH_MODEL}
                    allowedModels={ALLOWED_MODELS}
                    handleModelChange={vi.fn()}
                    reasoning={false}
                    setReasoning={vi.fn()}
                    isReasoningSupported
                    canUseReasoning={true}
                    openSignupNudge={vi.fn()}
                />
                <div data-testid="outside">outside</div>
            </div>
        );

        await user.click(gearButton());
        expect(screen.getByRole('dialog')).toBeInTheDocument();

        fireEvent.pointerDown(screen.getByTestId('outside'));

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(document.activeElement).toBe(gearButton());
    });

    it('on open, moves focus to the model selector trigger', async () => {
        const user = userEvent.setup();
        renderMenu();

        await user.click(gearButton());

        await waitFor(() => {
            expect(document.activeElement).toBe(
                screen.getByRole('button', {
                    name: koMessage('widgets.analysis.ModelSelector.1db1df'),
                })
            );
        });
    });

    it('shows no active dot and surfaces the current model (no "변경됨" suffix) when reasoning is off and the model is the default', () => {
        renderMenu({ reasoning: false, modelId: DEEPSEEK_V4_1_FLASH_MODEL });

        const gear = gearButton();
        expect(gear.getAttribute('aria-label')).toBe(
            '분석 설정, 현재 모델: DeepSeek Flash'
        );
        expect(gear.getAttribute('title')).toBe(
            '분석 설정, 현재 모델: DeepSeek Flash'
        );
        expect(gear.querySelector('.bg-primary-500')).toBeNull();
    });

    it('shows the active dot and appends "변경됨" to the model-bearing aria-label when reasoning is on', () => {
        renderMenu({ reasoning: true, modelId: DEEPSEEK_V4_1_FLASH_MODEL });

        const gear = gearButton();
        expect(gear.getAttribute('aria-label')).toBe(
            '분석 설정, 현재 모델: DeepSeek Flash (변경됨)'
        );
        expect(gear.querySelector('.bg-primary-500')).not.toBeNull();
    });

    it('shows the active dot and the selected model name when a non-default model is selected', () => {
        renderMenu({ reasoning: false, modelId: 'gemini-3.5-flash-lite' });

        const gear = gearButton();
        expect(gear.getAttribute('aria-label')).toBe(
            '분석 설정, 현재 모델: Flash Lite 3.5 (변경됨)'
        );
        expect(gear.querySelector('.bg-primary-500')).not.toBeNull();
    });

    it('a locked (canUseReasoning=false) member clicking the switch fires openSignupNudge, not setReasoning', async () => {
        const user = userEvent.setup();
        const { setReasoning, openSignupNudge } = renderMenu({
            isReasoningSupported: true,
            canUseReasoning: false,
        });

        await user.click(gearButton());
        await user.click(screen.getByRole('switch'));

        expect(openSignupNudge).toHaveBeenCalledTimes(1);
        expect(setReasoning).not.toHaveBeenCalled();
    });

    it('an unlocked member clicking the switch calls setReasoning', async () => {
        const user = userEvent.setup();
        const { setReasoning, openSignupNudge } = renderMenu({
            isReasoningSupported: true,
            canUseReasoning: true,
            reasoning: false,
        });

        await user.click(gearButton());
        await user.click(screen.getByRole('switch'));

        expect(setReasoning).toHaveBeenCalledWith(true);
        expect(openSignupNudge).not.toHaveBeenCalled();
    });

    it('changing the model in the popover calls handleModelChange', async () => {
        const user = userEvent.setup();
        const { handleModelChange } = renderMenu({
            modelId: DEEPSEEK_V4_1_FLASH_MODEL,
            allowedModels: ALLOWED_MODELS,
        });

        await user.click(gearButton());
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
                    !o.textContent?.includes('DeepSeek')
            );
        await user.click(flashOption!);

        expect(handleModelChange).toHaveBeenCalledWith('gemini-3.5-flash-lite');
    });

    it('Escape closes only the innermost open layer: dismisses the model listbox first, then the panel on a second press', async () => {
        const user = userEvent.setup();
        renderMenu();

        await user.click(gearButton());
        await user.click(
            screen.getByRole('button', {
                name: koMessage('widgets.analysis.ModelSelector.1db1df'),
            })
        );
        expect(screen.getByRole('listbox')).toBeInTheDocument();

        await user.keyboard('{Escape}');

        expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
        expect(screen.getByRole('dialog')).toBeInTheDocument();

        await user.keyboard('{Escape}');

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(document.activeElement).toBe(gearButton());
    });

    describe('모바일에서의 팝오버 배치', () => {
        // 백드롭이 톱니바퀴까지 덮는다. 그 자리를 탭하면 각 이벤트는 그 순간 맨 위의 요소로
        // 간다(jsdom엔 hit test가 없어 직접 고른다): 백드롭이 pointerdown에서 사라지면 click이
        // 톱니바퀴로 가 toggle이 다시 연다. 백드롭이 click에서 닫으면 그대로 닫힌 채 남는다.
        it('톱니바퀴 자리의 백드롭을 탭하면 닫히고 다시 열리지 않으며 포커스가 톱니바퀴로 돌아간다', async () => {
            mockViewport(true);
            const user = userEvent.setup();
            renderMenu();
            await user.click(gearButton());
            expect(screen.getByRole('dialog')).toBeInTheDocument();

            const topAtGear = () =>
                document.querySelector<HTMLElement>(
                    '[data-testid="popover-backdrop"]'
                ) ?? gearButton();
            act(() => {
                fireEvent.pointerDown(topAtGear());
            });
            act(() => {
                fireEvent.click(topAtGear(), { detail: 1 });
            });

            expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
            expect(gearButton()).toHaveAttribute('aria-expanded', 'false');
            expect(document.activeElement).toBe(gearButton());
        });

        it('데스크탑에서는 트리거 앵커 내부에 absolute/right-0로 렌더한다', async () => {
            mockViewport(false);
            const user = userEvent.setup();
            renderMenu();

            await user.click(gearButton());

            const dialog = screen.getByRole('dialog');
            expect(gearButton().parentElement).toContainElement(dialog);
            expect(dialog.className).toContain('absolute');
            expect(dialog.className).toContain('right-0');
        });

        it('모바일에서는 body로 포털되어 트리거 앵커 밖에서 렌더한다 — 헤더의 z-40 스택 컨텍스트를 탈출해야 시트 위에 뜬다', async () => {
            mockViewport(true);
            const user = userEvent.setup();
            renderMenu();

            await user.click(gearButton());

            const dialog = screen.getByRole('dialog');
            expect(gearButton().parentElement).not.toContainElement(dialog);
            expect(
                document.querySelector('[data-testid="popover-backdrop"]')
            ).not.toBeNull();
        });

        it('모바일에서 열려도 포커스 트랩이 다이얼로그 안에 포커스를 둔다 — isMobile을 PopoverSurface에 프롭으로 넘겨 Fragment↔Portal remount로 트랩이 무력화되지 않는다', async () => {
            mockViewport(true);
            const user = userEvent.setup();
            renderMenu();

            await user.click(gearButton());

            const dialog = screen.getByRole('dialog');
            await waitFor(() => {
                expect(document.activeElement).not.toBe(document.body);
                expect(dialog.contains(document.activeElement)).toBe(true);
            });
        });
    });

    describe('제어형(renderTrigger={false}, 모바일 더보기 메뉴가 연다)', () => {
        function controlled(open: boolean, onOpenChange = vi.fn()) {
            return (
                <AnalysisSettingsMenu
                    modelId={DEEPSEEK_V4_1_FLASH_MODEL}
                    allowedModels={ALLOWED_MODELS}
                    handleModelChange={vi.fn()}
                    reasoning={false}
                    setReasoning={vi.fn()}
                    canUseReasoning
                    isReasoningSupported
                    openSignupNudge={vi.fn()}
                    renderTrigger={false}
                    open={open}
                    onOpenChange={onOpenChange}
                />
            );
        }
        function renderControlled(open: boolean, onOpenChange = vi.fn()) {
            return { ...render(controlled(open, onOpenChange)), onOpenChange };
        }

        it('톱니바퀴 없이 open 값대로만 패널을 그린다', () => {
            mockViewport(true);
            const { rerender } = renderControlled(false);
            expect(
                screen.queryByRole('button', { name: /^분석 설정/ })
            ).toBeNull();
            expect(screen.queryByRole('dialog')).toBeNull();

            rerender(controlled(true));
            expect(
                screen.getByRole('dialog', { name: '분석 설정' })
            ).toBeInTheDocument();
        });

        it('Esc는 내부 상태 대신 onOpenChange(false)를 부른다', async () => {
            mockViewport(true);
            const user = userEvent.setup();
            const { onOpenChange } = renderControlled(true);

            await user.keyboard('{Escape}');

            expect(onOpenChange).toHaveBeenCalledWith(false);
            // 제어형이라 호출부가 open을 바꾸기 전까지 패널은 남는다.
            expect(screen.getByRole('dialog')).toBeInTheDocument();
        });

        it('닫히면 패널을 연 순간 포커스를 쥔 요소로 포커스를 돌려준다', async () => {
            mockViewport(true);
            const opener = document.createElement('button');
            document.body.append(opener);
            opener.focus();
            const { rerender } = renderControlled(true);
            await waitFor(() =>
                expect(
                    screen.getByRole('dialog').contains(document.activeElement)
                ).toBe(true)
            );

            rerender(controlled(false));

            expect(document.activeElement).toBe(opener);
            opener.remove();
        });
    });
});
