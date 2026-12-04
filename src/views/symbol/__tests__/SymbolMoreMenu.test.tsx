// 격리 레인(`*.test.tsx`)에 둔다. 공유 흐름·보유 조회·두 패널을 모듈째 모킹하므로 모듈 캐시를 공유하는
// `dom-fast` 레인에서는 이 모킹이 같은 워커의 다른 테스트로 샌다.

const flowOnClick = vi.hoisted(() => vi.fn());
const shareSheet = vi.hoisted(() => ({ open: false, close: vi.fn() }));
vi.mock('@/features/share/hooks/useShareFlow', async () => {
    const { createRef } = await import('react');
    const buttonRef = createRef<HTMLButtonElement>();
    return {
        useShareFlow: () => ({
            status: 'success',
            isMutating: false,
            sheetOpen: shareSheet.open,
            triggerDialogOpen: false,
            preparingOpen: false,
            preparingPhase: 'pending',
            unavailableVisible: false,
            shareUrl: null,
            tweetText: '',
            describedById: 'share-desc',
            symbol: 'AAPL',
            buttonRef,
            onClick: flowOnClick,
            onTriggerConfirm: vi.fn(),
            onTriggerCancel: vi.fn(),
            onPreparingClose: vi.fn(),
            onPreparingRetry: vi.fn(),
            onSheetClose: shareSheet.close,
        }),
    };
});
vi.mock('@/widgets/share/ui/ShareFlowLayers', () => ({
    ShareFlowLayers: () => null,
    preloadShareDialogs: vi.fn(),
}));

const user = vi.hoisted(() => ({ current: null as { id: string } | null }));
vi.mock('@/entities/auth/hooks/useCurrentUser', () => ({
    useCurrentUser: () => ({ data: user.current }),
}));
const holdingState = vi.hoisted(() => ({
    holding: null as { averagePrice: string; quantity: string } | null,
    isLoading: false,
    isError: false,
}));
vi.mock('@/features/portfolio-holding/hooks/useSymbolHolding', () => ({
    useSymbolHolding: () => ({ ...holdingState, isHydrated: true }),
}));

const holdingPanel = vi.hoisted(() => vi.fn());
vi.mock('@/features/portfolio-holding/ui/PortfolioChipMounted', () => ({
    PortfolioChipMounted: (props: {
        open: boolean;
        renderTrigger: boolean;
        onOpenChange: (open: boolean) => void;
    }) => {
        holdingPanel(props);
        return props.open ? (
            <div role="dialog" aria-label="평단 패널">
                <button type="button" onClick={() => props.onOpenChange(false)}>
                    평단 닫기
                </button>
            </div>
        ) : null;
    },
}));
const settingsPanel = vi.hoisted(() => vi.fn());
vi.mock('@/widgets/analysis/AnalysisSettingsMenu', () => ({
    AnalysisSettingsMenu: (props: {
        open: boolean;
        renderTrigger: boolean;
        onOpenChange: (open: boolean) => void;
    }) => {
        settingsPanel(props);
        return props.open ? (
            <div role="dialog" aria-label="설정 패널">
                <button type="button" onClick={() => props.onOpenChange(false)}>
                    설정 닫기
                </button>
            </div>
        ) : null;
    },
}));

import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockViewport } from '@/__tests__/utils/mockViewport';
import { DEFAULT_ANALYSIS_MODEL } from '@/shared/config/analysisDefaultModel';
import { SymbolMoreMenu } from '@/views/symbol/ui/header/SymbolMoreMenu';
import type { AnalysisSettings } from '@/views/symbol/ui/header/types';

/** 패널은 모킹했으므로 메뉴가 읽는 모델·상세 분석 값만 실제 모양으로 둔다. */
function settingsWith(
    overrides: Partial<Pick<AnalysisSettings, 'modelId' | 'reasoning'>> = {}
): AnalysisSettings {
    // 나머지 필드는 모킹한 패널로 넘어갈 뿐 메뉴가 읽지 않는다.
    return {
        modelId: DEFAULT_ANALYSIS_MODEL,
        reasoning: false,
        ...overrides,
    } as AnalysisSettings;
}

function renderMenu(settings: AnalysisSettings = settingsWith()) {
    return render(<SymbolMoreMenu ticker="AAPL" settings={settings} />);
}

const moreButton = () => screen.getByRole('button', { name: '더보기' });
const lastPropsOf = (spy: ReturnType<typeof vi.fn>) => spy.mock.lastCall?.[0];

async function openMenu() {
    await userEvent.click(moreButton());
    return screen.getByRole('dialog', { name: '더보기' });
}

describe('SymbolMoreMenu', () => {
    beforeEach(() => {
        mockViewport(true);
        user.current = null;
        holdingState.holding = null;
        holdingState.isLoading = false;
        holdingState.isError = false;
        flowOnClick.mockReset();
        shareSheet.open = false;
        shareSheet.close.mockReset();
        holdingPanel.mockReset();
        settingsPanel.mockReset();
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('더보기 버튼은 44px 아이콘 버튼이고 닫힌 동안 메뉴가 없다', () => {
        renderMenu();
        expect(moreButton()).toHaveClass('size-11');
        expect(moreButton()).toHaveAttribute('aria-expanded', 'false');
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('비회원 메뉴는 링크 복사·X에 공유·분석 설정 셋이다(평단 없음)', async () => {
        renderMenu();
        const menu = await openMenu();
        const items = Array.from(
            menu.querySelectorAll('li button'),
            button => button.textContent
        );
        expect(items).toEqual([
            '분석 링크 복사',
            '분석을 X에 공유',
            '분석 설정',
            '닫기',
        ]);
    });

    // 시트의 보이는 출구. 바깥 누름·Esc만으로는 처음 쓰는 사람이 닫는 법을 모른다.
    it('맨 아래 "닫기"는 고스트 행이고 누르면 메뉴가 닫힌다', async () => {
        renderMenu();
        const menu = await openMenu();
        const close = within(menu).getByRole('button', { name: '닫기' });
        expect(close).not.toHaveClass('border');

        await userEvent.click(close);

        expect(screen.queryByRole('dialog', { name: '더보기' })).toBeNull();
        expect(moreButton()).toHaveAttribute('aria-expanded', 'false');
    });

    it('회원이 보유 중이면 첫 항목이 "평단 $152.35, 10주"다', async () => {
        user.current = { id: 'u1' };
        holdingState.holding = { averagePrice: '152.3500', quantity: '10' };
        renderMenu();
        const menu = await openMenu();
        expect(menu.querySelector('li button')?.textContent).toBe(
            '평단 $152.35, 10주'
        );
    });

    it('회원이 보유가 없으면 첫 항목이 "평단 설정"이다', async () => {
        user.current = { id: 'u1' };
        renderMenu();
        const menu = await openMenu();
        expect(menu.querySelector('li button')?.textContent).toBe('평단 설정');
    });

    it('보유를 읽지 못했으면 평단 항목을 숨긴다(없다고 거짓으로 말하지 않는다)', async () => {
        user.current = { id: 'u1' };
        holdingState.isError = true;
        renderMenu();
        await openMenu();
        expect(screen.queryByRole('button', { name: /^평단/ })).toBeNull();
    });

    it('두 패널을 트리거 없이 닫힌 채 늘 마운트해 둔다', () => {
        renderMenu();
        expect(lastPropsOf(holdingPanel)).toMatchObject({
            renderTrigger: false,
            open: false,
        });
        expect(lastPropsOf(settingsPanel)).toMatchObject({
            renderTrigger: false,
            open: false,
        });
    });

    it('분석 설정을 고르면 메뉴가 닫히고 설정 패널이 열리며, 포커스는 더보기 버튼에 있다', async () => {
        renderMenu();
        await openMenu();
        await userEvent.click(
            screen.getByRole('button', { name: /^분석 설정/ })
        );

        expect(screen.queryByRole('dialog', { name: '더보기' })).toBeNull();
        expect(
            screen.getByRole('dialog', { name: '설정 패널' })
        ).toBeInTheDocument();
        expect(document.activeElement).toBe(moreButton());
    });

    it('패널이 닫히길 요청하면(onOpenChange(false)) 닫힌다', async () => {
        renderMenu();
        await openMenu();
        await userEvent.click(
            screen.getByRole('button', { name: /^분석 설정/ })
        );
        await userEvent.click(
            screen.getByRole('button', { name: '설정 닫기' })
        );

        expect(screen.queryByRole('dialog', { name: '설정 패널' })).toBeNull();
        expect(lastPropsOf(settingsPanel)).toMatchObject({ open: false });
    });

    it('평단 항목을 고르면 평단 패널이 열린다', async () => {
        user.current = { id: 'u1' };
        renderMenu();
        await openMenu();
        await userEvent.click(
            screen.getByRole('button', { name: '평단 설정' })
        );

        expect(
            screen.getByRole('dialog', { name: '평단 패널' })
        ).toBeInTheDocument();
        expect(lastPropsOf(settingsPanel)).toMatchObject({ open: false });
    });

    it.each([
        { label: '분석 링크 복사', intent: 'copy' },
        { label: '분석을 X에 공유', intent: 'x' },
    ])(
        '$label은 메뉴를 닫고 공유 흐름을 $intent 방식으로 시작한다',
        async ({ label, intent }) => {
            renderMenu();
            await openMenu();
            await userEvent.click(screen.getByRole('button', { name: label }));

            expect(flowOnClick).toHaveBeenCalledWith(intent);
            expect(screen.queryByRole('dialog', { name: '더보기' })).toBeNull();
        }
    );

    it('Esc로 닫으면 포커스가 더보기 버튼으로 돌아온다', async () => {
        renderMenu();
        await openMenu();
        // 포커스 트랩이 메뉴 첫 항목으로 포커스를 옮긴 뒤다.
        expect(document.activeElement?.textContent).toBe('분석 링크 복사');

        await userEvent.keyboard('{Escape}');

        expect(screen.queryByRole('dialog', { name: '더보기' })).toBeNull();
        expect(document.activeElement).toBe(moreButton());
    });

    it('모바일 백드롭을 누르면 닫힌다', async () => {
        renderMenu();
        await openMenu();
        const backdrop = screen.getByTestId('popover-backdrop');
        await act(async () => {
            await userEvent.click(backdrop);
        });
        expect(screen.queryByRole('dialog', { name: '더보기' })).toBeNull();
    });

    it('공유 시트가 열린 채 더보기를 누르면 시트만 닫고 메뉴는 열지 않는다', async () => {
        shareSheet.open = true;
        renderMenu();

        await userEvent.click(moreButton());

        expect(shareSheet.close).toHaveBeenCalledTimes(1);
        expect(screen.queryByRole('dialog', { name: '더보기' })).toBeNull();
        expect(moreButton()).toHaveAttribute('aria-expanded', 'false');
    });

    it('기본 설정이면 더보기에 점이 없고, 분석 설정 항목은 현재 모델을 이름에 담는다', async () => {
        renderMenu();
        expect(
            moreButton().querySelector('span[aria-hidden="true"].rounded-full')
        ).toBeNull();

        await openMenu();
        expect(
            screen.getByRole('button', { name: /^분석 설정, 현재 모델: / })
        ).not.toHaveAccessibleName(/변경됨/);
    });

    it('상세 분석이 켜져 있으면 더보기에 점을 찍고 항목 이름이 "(변경됨)"을 말한다', async () => {
        renderMenu(settingsWith({ reasoning: true }));
        expect(
            moreButton().querySelector('span[aria-hidden="true"].rounded-full')
        ).not.toBeNull();

        await openMenu();
        expect(
            screen.getByRole('button', {
                name: /^분석 설정, 현재 모델: .+\(변경됨\)$/,
            })
        ).toBeInTheDocument();
    });
});
