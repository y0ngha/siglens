import { render, screen } from '@testing-library/react';
import type { MockInstance } from 'vitest';
import { koMessage } from '@/shared/test-utils/koMessage';
import {
    SNAP_FULL,
    SNAP_HALF,
    SNAP_PEEK,
} from '@/views/symbol/constants/mobileSheet';
import { useMobileAnalysisSheet } from '@/views/symbol/hooks/useMobileAnalysisSheet';
import { MobileAnalysisSheet } from '@/views/symbol/MobileAnalysisSheet';

const { drawerRootProps } = vi.hoisted(() => ({
    drawerRootProps: vi.fn(),
}));

vi.mock('vaul', () => {
    const DrawerRoot = ({
        children,
        ...rest
    }: {
        children: React.ReactNode;
        [key: string]: unknown;
    }) => {
        drawerRootProps(rest);
        return <div data-testid="drawer-root">{children}</div>;
    };

    const DrawerPortal = ({ children }: { children: React.ReactNode }) => (
        <div data-testid="drawer-portal">{children}</div>
    );

    const DrawerContent = ({
        children,
        className,
        'data-sheet-expanded': sheetExpanded,
    }: {
        children: React.ReactNode;
        className?: string;
        [key: string]: unknown;
    }) => (
        <div
            data-testid="drawer-content"
            aria-live="polite"
            className={className}
            data-sheet-expanded={sheetExpanded as string | undefined}
        >
            {children}
        </div>
    );

    const DrawerHandle = (props: Record<string, unknown>) => (
        <div
            data-testid="drawer-handle"
            aria-label={props['aria-label'] as string}
            className={props.className as string | undefined}
        />
    );

    const DrawerTitle = ({ children }: { children: React.ReactNode }) => (
        <h2 data-testid="drawer-title">{children}</h2>
    );

    const DrawerDescription = ({ children }: { children: React.ReactNode }) => (
        <p data-testid="drawer-description">{children}</p>
    );

    return {
        Drawer: {
            Root: DrawerRoot,
            Portal: DrawerPortal,
            Content: DrawerContent,
            Handle: DrawerHandle,
            Title: DrawerTitle,
            Description: DrawerDescription,
        },
    };
});

vi.mock('@/shared/lib/cn', () => ({
    cn: (...args: unknown[]) => args.filter(Boolean).join(' '),
}));

vi.mock('@/views/symbol/hooks/useMobileAnalysisSheet', () => ({
    useMobileAnalysisSheet: vi.fn(() => ({
        isOpen: true,
        isFullSnap: false,
        contentRef: { current: null },
        drawerContentRef: { current: null },
        handleOpenChange: vi.fn(),
    })),
}));

vi.mock('@/views/symbol/hooks/useMobileSheetDrag', () => ({
    useMobileSheetDrag: vi.fn(),
}));

describe('MobileAnalysisSheet', () => {
    let observeSpy:
        | MockInstance<typeof MutationObserver.prototype.observe>
        | undefined;

    afterEach(() => {
        // 단언 실패로 테스트가 중간에 던져도 프로토타입 스파이가 다음
        // 테스트로 새는 일이 없도록 try/finally 대신 afterEach에서 복구한다.
        observeSpy?.mockRestore();
        observeSpy = undefined;
    });

    // 이 브랜치의 핵심 계약: modal={false}가 Radix Dialog까지 도달해야 시트 밖
    // 입력(평단 팝오버·헤더 검색·챗봇)이 살아 있다. vaul 패치는 전달 경로를
    // 복구할 뿐이고, 우리가 그 prop을 실제로 넘기는지는 여기서만 고정된다.
    // dismissible={false}도 함께 고정한다 — non-modal에서 시트가 외부 탭에
    // 닫히지 않는 근거이기 때문이다.
    it('Drawer.Root에 modal={false}와 dismissible={false}를 전달한다', () => {
        render(
            <MobileAnalysisSheet
                activeSnap={SNAP_HALF}
                onActiveSnapChange={vi.fn()}
            >
                <span>content</span>
            </MobileAnalysisSheet>
        );

        expect(drawerRootProps).toHaveBeenCalledWith(
            expect.objectContaining({ modal: false, dismissible: false })
        );
    });

    // AskAiFab(z-60)이 펼친 시트(z-50) 위로 떠 본문을 가리는 문제 — globals.css가
    // 이 속성으로 FAB을 숨긴다. PEEK에서는 FAB이 남아야 하므로 속성이 없어야 한다.
    describe('data-sheet-expanded (Ask-AI FAB 숨김 신호)', () => {
        const renderAt = (snap: number) =>
            render(
                <MobileAnalysisSheet
                    activeSnap={snap}
                    onActiveSnapChange={vi.fn()}
                >
                    <span>content</span>
                </MobileAnalysisSheet>
            );

        it('PEEK에서는 붙지 않는다', () => {
            renderAt(SNAP_PEEK);

            expect(screen.getByTestId('drawer-content')).not.toHaveAttribute(
                'data-sheet-expanded'
            );
        });

        it.each([
            ['HALF', SNAP_HALF],
            ['FULL', SNAP_FULL],
        ])('%s에서는 붙는다', (_label, snap) => {
            renderAt(snap);

            expect(screen.getByTestId('drawer-content')).toHaveAttribute(
                'data-sheet-expanded'
            );
        });
    });

    it('renders children inside the drawer', () => {
        render(
            <MobileAnalysisSheet
                activeSnap={SNAP_HALF}
                onActiveSnapChange={vi.fn()}
            >
                <span data-testid="child">analysis content</span>
            </MobileAnalysisSheet>
        );

        expect(screen.getByTestId('child')).toBeDefined();
    });

    /**
     * 하단 safe-area는 시트 상자 한 곳에서만 준다 — 안쪽 스크롤 영역에도 더하면 FULL에서
     * 바닥 여백이 inset만큼 두 번 들어간다.
     */
    it('안쪽 스크롤 영역에는 safe-area 여백을 다시 더하지 않는다', () => {
        render(
            <MobileAnalysisSheet
                activeSnap={SNAP_HALF}
                onActiveSnapChange={vi.fn()}
            >
                <span data-testid="child">analysis content</span>
            </MobileAnalysisSheet>
        );

        const content = screen.getByTestId('child').parentElement!;
        expect(content.className).not.toContain('safe-area-inset-bottom');
        expect(content.className).toContain('pb-4');
    });

    it('renders accessible title and description', () => {
        render(
            <MobileAnalysisSheet
                activeSnap={SNAP_HALF}
                onActiveSnapChange={vi.fn()}
            >
                <span>content</span>
            </MobileAnalysisSheet>
        );

        expect(
            screen.getByText(
                koMessage('views.symbol.MobileAnalysisSheet.2f1956')
            )
        ).toBeDefined();
        expect(
            screen.getByText(
                koMessage('views.symbol.MobileAnalysisSheet.1ce2db')
            )
        ).toBeDefined();
    });

    it('renders the drag handle', () => {
        render(
            <MobileAnalysisSheet
                activeSnap={SNAP_HALF}
                onActiveSnapChange={vi.fn()}
            >
                <span>content</span>
            </MobileAnalysisSheet>
        );

        expect(screen.getByTestId('drawer-handle')).toBeDefined();
    });

    it('makes the content scrollable only at the full snap point', () => {
        // At PEEK/HALF the content must stay clipped: vaul translates the sheet
        // by a fixed viewport offset, so an inner scroller at a partial snap
        // would let the user scroll content that is still off-screen.
        vi.mocked(useMobileAnalysisSheet).mockReturnValueOnce({
            isOpen: true,
            isFullSnap: true,
            contentRef: { current: null },
            drawerContentRef: { current: null },
            handleOpenChange: vi.fn(),
        } as unknown as ReturnType<typeof useMobileAnalysisSheet>);

        render(
            <MobileAnalysisSheet
                activeSnap={SNAP_HALF}
                onActiveSnapChange={vi.fn()}
            >
                <span data-testid="child">content</span>
            </MobileAnalysisSheet>
        );

        expect(screen.getByTestId('child').parentElement?.className).toContain(
            'overflow-y-auto'
        );
    });

    // vaul이 주입하는 `[data-vaul-drawer]{touch-action:none}`은 레이어 밖 규칙이라 important
    // 유틸리티로만 덮인다. FULL에서만 세로 패닝을 열고, PEEK·HALF는 vaul 드래그 확장을 위해 그대로 둔다.
    describe('touch-action 클래스', () => {
        const renderWithFullSnap = (isFullSnap: boolean) => {
            vi.mocked(useMobileAnalysisSheet).mockReturnValueOnce({
                isOpen: true,
                isFullSnap,
                contentRef: { current: null },
                drawerContentRef: { current: null },
                handleOpenChange: vi.fn(),
            } as unknown as ReturnType<typeof useMobileAnalysisSheet>);

            render(
                <MobileAnalysisSheet
                    activeSnap={isFullSnap ? SNAP_FULL : SNAP_HALF}
                    onActiveSnapChange={vi.fn()}
                >
                    <span>content</span>
                </MobileAnalysisSheet>
            );
        };

        const classesOf = (testId: string) =>
            (screen.getByTestId(testId).getAttribute('class') ?? '').split(' ');

        it('FULL에서는 시트 상자에 important pan-y(touch-pan-y!)를 건다', () => {
            renderWithFullSnap(true);

            expect(classesOf('drawer-content')).toContain('touch-pan-y!');
        });

        it('FULL이 아니면 시트 상자에 touch-action 클래스를 걸지 않는다', () => {
            renderWithFullSnap(false);

            expect(
                classesOf('drawer-content').filter(c => c.startsWith('touch-'))
            ).toEqual([]);
        });

        it.each([
            ['FULL', true],
            ['HALF', false],
        ])(
            '%s에서 핸들은 important none(touch-none!)이다',
            (_label, isFullSnap) => {
                renderWithFullSnap(isFullSnap);

                expect(classesOf('drawer-handle')).toContain('touch-none!');
            }
        );
    });

    // Task 1의 vaul 패치로 Radix가 non-modal로 동작하므로 body pointer-events를
    // 되돌릴 필요가 없어졌다. 훅이 되살아나면(= 근본 원인을 다시 땜질하면)
    // 이 단언이 깨진다.
    it('body를 감시하는 MutationObserver를 설치하지 않는다', () => {
        observeSpy = vi.spyOn(MutationObserver.prototype, 'observe');

        render(
            <MobileAnalysisSheet
                activeSnap={SNAP_HALF}
                onActiveSnapChange={vi.fn()}
            >
                <span>content</span>
            </MobileAnalysisSheet>
        );

        const bodyObservations = observeSpy.mock.calls.filter(
            ([target]) => target === document.body
        );
        expect(bodyObservations).toHaveLength(0);
    });
});
