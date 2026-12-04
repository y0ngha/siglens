import { act, fireEvent, render, screen } from '@testing-library/react';
import { createRef, useId, useRef } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect } from 'vitest';
import { usePopoverToggle } from '@/shared/hooks/usePopoverToggle';
import { defined } from '@/shared/test-utils/defined';
import { PopoverSurface } from '../PopoverSurface';

const noop = () => {};

function renderSurface(
    isMobile: boolean,
    mobilePlacement?: 'center' | 'sheet'
) {
    const dialogRef = createRef<HTMLDivElement>();
    return {
        dialogRef,
        ...render(
            <div data-testid="anchor">
                <h2 id="popover-title">제목</h2>
                <PopoverSurface
                    isMobile={isMobile}
                    dialogRef={dialogRef}
                    titleId="popover-title"
                    onDismiss={noop}
                    mobilePlacement={mobilePlacement}
                    className="rounded-lg border p-2"
                >
                    <p>내용</p>
                </PopoverSurface>
            </div>
        ),
    };
}

describe('PopoverSurface', () => {
    it('데스크탑에서는 제자리에 앵커드 팝오버로 렌더한다', () => {
        renderSurface(false);

        expect(screen.getByTestId('anchor')).toContainElement(
            screen.getByText('내용')
        );
        expect(
            document.querySelector('[data-testid="popover-backdrop"]')
        ).toBeNull();
    });

    it('모바일에서는 body로 포털하고 배경을 깐다 — 헤더의 z-40 스택 컨텍스트를 탈출해야 시트 위에 뜬다', () => {
        renderSurface(true);

        expect(screen.getByTestId('anchor')).not.toContainElement(
            screen.getByText('내용')
        );
        const backdrop = document.querySelector(
            '[data-testid="popover-backdrop"]'
        );
        expect(backdrop).not.toBeNull();
    });

    // 메뉴는 엄지가 닿는 아래에 붙는다 — 가운데 모달은 트리거에서 멀었다(SymbolMoreMenu).
    it('모바일 sheet 배치는 화면 아래에 붙고 위 모서리만 둥글다', () => {
        renderSurface(true, 'sheet');

        const backdrop = defined(
            document.querySelector('[data-testid="popover-backdrop"]')
        );
        expect(backdrop).toHaveClass('p-0');
        const panel = screen.getByRole('dialog');
        expect(panel).toHaveClass(
            'mt-auto',
            'w-full',
            'rounded-t-lg',
            'rounded-b-none'
        );
        expect(panel).not.toHaveClass('my-auto');
        expect(panel).not.toHaveClass('max-w-sm');
    });

    it('기본(center) 배치는 가운데 모달 그대로다', () => {
        renderSurface(true);

        const panel = screen.getByRole('dialog');
        expect(panel).toHaveClass('my-auto', 'max-w-sm');
        expect(panel).not.toHaveClass('rounded-b-none');
    });

    it('데스크탑에서는 sheet 배치를 무시하고 앵커드 팝오버다', () => {
        renderSurface(false, 'sheet');

        expect(screen.getByRole('dialog')).not.toHaveClass('rounded-b-none');
    });

    it('모바일 backdrop에 role="presentation"을 부여한다', () => {
        renderSurface(true);

        const backdrop = document.querySelector(
            '[data-testid="popover-backdrop"]'
        );
        expect(backdrop).toHaveAttribute('role', 'presentation');
    });

    // WILL-BREAK(감사): 백드롭이 `items-center`인데 스크롤이 없으면, 뷰포트보다
    // 큰 패널은 위아래로 똑같이 넘쳐서 넘친 만큼이 도달 불가능해진다(예: iPhone SE
    // 가로모드에서 평단 팝오버의 저장/취소 버튼 줄). 클래스 단언이지만 여기서는
    // 정당하다 — 실패 모드 자체가 "이 유틸리티 클래스가 없다"이기 때문에,
    // 클래스 존재 여부가 곧 회귀 여부다. `my-auto`는 패널 쪽(POPOVER_PANEL_MOBILE)에
    // 있어 백드롭이 짧은 패널을 여전히 중앙 정렬하면서, 긴 패널은 스크롤로
    // 도달 가능하게 만든다.
    it('모바일 backdrop은 items-start + overflow-y-auto로 뷰포트보다 큰 패널도 스크롤해 도달 가능하게 한다', () => {
        renderSurface(true);

        const backdrop = document.querySelector(
            '[data-testid="popover-backdrop"]'
        );
        expect(backdrop?.className).toContain('items-start');
        expect(backdrop?.className).toContain('overflow-y-auto');
    });

    it('모바일 패널은 my-auto로 짧은 백드롭 안에서 중앙 정렬을 유지한다', () => {
        const { dialogRef } = renderSurface(true);

        expect(dialogRef.current?.className).toContain('my-auto');
    });

    // B2(감사): 이전에는 isMobile={true}로 마운트한 뒤 다시 isMobile={true}로
    // 리렌더해 "노드가 같다"고 단언했다 — isMobile이 안 바뀌면 리렌더해도 같은
    // 자리에서 같은 컴포넌트가 다시 렌더될 뿐이라, PopoverSurface가
    // Fragment/Portal 사이를 전혀 오가지 않아도 항상 참이었다(동어반복).
    // 실제로 중요한 속성은 그 반대다: isMobile이 처음부터 안정적인 값으로
    // 고정되어 있어야 하고, 그 값이 바뀌면(호출자가 뷰포트를 잘못 다시
    // 읽는 등) PopoverSurface는 return 위치를 Fragment↔Portal로 바꾸며 그
    // 결과 패널 서브트리 identity가 실제로 바뀐다는 것을 보여준다 — 이것이
    // 바로 이 컴포넌트가 `isMobile`을 이미 settled된 부모로부터 프롭으로
    // 받아야 하는 이유(remount는 위험하다)를 문서화한다.
    it('isMobile 프롭이 false→true로 바뀌면 Fragment↔Portal 전환으로 패널 노드 identity가 바뀐다', () => {
        function Wrapper({ isMobile }: { isMobile: boolean }) {
            const dialogRef = createRef<HTMLDivElement>();
            return (
                <PopoverSurface
                    isMobile={isMobile}
                    dialogRef={dialogRef}
                    titleId="popover-title"
                    onDismiss={noop}
                >
                    <p data-testid="content">내용</p>
                </PopoverSurface>
            );
        }

        const { rerender } = render(<Wrapper isMobile={false} />);
        const firstNode = screen.getByTestId('content');

        rerender(<Wrapper isMobile={true} />);
        const secondNode = screen.getByTestId('content');

        expect(secondNode).not.toBe(firstNode);
    });

    it('isMobile 프롭이 첫 렌더부터 고정돼 있으면 Fragment↔Portal 사이의 remount가 일어나지 않는다 — 모바일로 마운트된 채 리렌더해도 동일 DOM 노드를 유지한다', () => {
        function Wrapper({ isMobile }: { isMobile: boolean }) {
            const dialogRef = createRef<HTMLDivElement>();
            return (
                <PopoverSurface
                    isMobile={isMobile}
                    dialogRef={dialogRef}
                    titleId="popover-title"
                    onDismiss={noop}
                >
                    <p data-testid="content">내용</p>
                </PopoverSurface>
            );
        }

        const { rerender } = render(<Wrapper isMobile={true} />);
        const firstNode = screen.getByTestId('content');

        // isMobile이 매 렌더에서 이미 안정적인 값으로 전달되므로(내부 effect
        // 동기화 상태가 아니라), 부모가 리렌더해도 같은 값이 유지되고 DOM
        // 노드 identity가 보존된다 — remount가 없다는 방증.
        rerender(<Wrapper isMobile={true} />);
        const secondNode = screen.getByTestId('content');

        expect(secondNode).toBe(firstNode);
    });
});

describe('PopoverSurface — 패널 소유 (A3)', () => {
    it('패널 <div>에 role="dialog"·aria-labelledby·tabIndex을 직접 부여한다', () => {
        const { dialogRef } = renderSurface(false);

        expect(dialogRef.current).not.toBeNull();
        expect(dialogRef.current).toHaveAttribute('role', 'dialog');
        expect(dialogRef.current).toHaveAttribute(
            'aria-labelledby',
            'popover-title'
        );
        expect(dialogRef.current).toHaveAttribute('tabindex', '-1');
    });

    it('데스크탑에서는 앵커드 배치 클래스(absolute top-full right-0)를 쓴다', () => {
        const { dialogRef } = renderSurface(false);

        expect(dialogRef.current?.className).toContain('absolute');
        expect(dialogRef.current?.className).toContain('top-full');
        expect(dialogRef.current?.className).toContain('right-0');
    });

    it('모바일에서는 뷰포트 중앙 배치 클래스(w-full max-w-sm)를 쓴다', () => {
        const { dialogRef } = renderSurface(true);

        expect(dialogRef.current?.className).toContain('w-full');
        expect(dialogRef.current?.className).toContain('max-w-sm');
        expect(dialogRef.current?.className).not.toContain('absolute');
    });

    it('desktopClassName은 데스크탑에서만 적용되고 모바일에서는 무시된다', () => {
        const dialogRef = createRef<HTMLDivElement>();
        const { rerender } = render(
            <PopoverSurface
                isMobile={false}
                dialogRef={dialogRef}
                titleId="popover-title"
                onDismiss={noop}
                desktopClassName="mt-2"
            >
                <p>내용</p>
            </PopoverSurface>
        );
        expect(dialogRef.current?.className).toContain('mt-2');

        rerender(
            <PopoverSurface
                isMobile={true}
                dialogRef={dialogRef}
                titleId="popover-title"
                onDismiss={noop}
                desktopClassName="mt-2"
            >
                <p>내용</p>
            </PopoverSurface>
        );
        expect(dialogRef.current?.className).not.toContain('mt-2');
    });
});

describe('PopoverSurface — aria-modal (A2)', () => {
    it('모바일에서는 aria-modal="true"를 부여한다 — 백드롭 뒤에 포털된 실질적 모달이라 스크린리더가 밖으로 나가면 안 된다', () => {
        const { dialogRef } = renderSurface(true);

        expect(dialogRef.current).toHaveAttribute('aria-modal', 'true');
    });

    it('데스크탑에서는 aria-modal을 달지 않는다 — 백드롭 없는 앵커드 팝오버는 진짜 모달이 아니다', () => {
        const { dialogRef } = renderSurface(false);

        expect(dialogRef.current).not.toHaveAttribute('aria-modal');
    });
});

describe('PopoverSurface — SSR 가드 (A4)', () => {
    // RTL의 render()는 마운트에 document.body가 필요해 이 시나리오 자체를
    // 재현할 수 없다 — 실제 SSR(Node, no DOM)을 흉내내려면 document 없이도
    // 동작하는 renderToStaticMarkup으로 직접 렌더해야 한다.
    it('document가 undefined인 SSR 렌더에서도 throw하지 않고 패널을 그대로(포털 없이) 반환한다', () => {
        const originalDocument = globalThis.document;
        // @ts-expect-error — SSR 환경(document 없음)을 흉내낸다.
        delete globalThis.document;

        try {
            const dialogRef = createRef<HTMLDivElement>();
            let html = '';
            expect(() => {
                html = renderToStaticMarkup(
                    <PopoverSurface
                        isMobile={true}
                        dialogRef={dialogRef}
                        titleId="popover-title"
                        onDismiss={noop}
                    >
                        <p>내용</p>
                    </PopoverSurface>
                );
            }).not.toThrow();

            expect(html).toContain('role="dialog"');
            expect(html).not.toContain('popover-backdrop');
        } finally {
            globalThis.document = originalDocument;
        }
    });
});

/**
 * 패널 안에 든 또 하나의 바깥 클릭 소비자 — `AnalysisSettingsMenu` 안의 `ModelSelector`(모델 목록)와
 * 같은 배선이다. 패널의 다른 곳을 누르면 이것만 닫히고 팝오버는 남아야 한다.
 */
function NestedDropdown() {
    const triggerRef = useRef<HTMLButtonElement>(null);
    const listRef = useRef<HTMLDivElement>(null);
    const { isOpen, toggle } = usePopoverToggle([triggerRef, listRef]);
    return (
        <div>
            <button ref={triggerRef} type="button" onClick={toggle}>
                안쪽 드롭다운
            </button>
            {isOpen && (
                <div ref={listRef} role="listbox" aria-label="안쪽 목록">
                    <div role="option" aria-selected={false}>
                        항목
                    </div>
                </div>
            )}
        </div>
    );
}

/** 실제 호출부(`AnalysisSettingsMenu`)와 같은 배선: 트리거 + 패널을 바깥 클릭 refs로, 닫기를 onDismiss로. */
function ToggleHarness({ isMobile }: { isMobile: boolean }) {
    const triggerRef = useRef<HTMLButtonElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const titleId = useId();
    const { isOpen, toggle, close } = usePopoverToggle([triggerRef, panelRef]);
    return (
        <div>
            <button ref={triggerRef} type="button" onClick={toggle}>
                트리거
            </button>
            <div data-testid="page-outside">바깥</div>
            {isOpen && (
                <PopoverSurface
                    isMobile={isMobile}
                    dialogRef={panelRef}
                    titleId={titleId}
                    onDismiss={close}
                >
                    <h2 id={titleId}>제목</h2>
                    <input aria-label="입력" />
                    <NestedDropdown />
                </PopoverSurface>
            )}
        </div>
    );
}

const getTrigger = () => screen.getByRole('button', { name: '트리거' });
const queryBackdrop = () =>
    document.querySelector<HTMLElement>('[data-testid="popover-backdrop"]');

/**
 * 트리거가 있는 자리를 손가락으로 탭한다. 각 이벤트는 그 순간 그 자리 맨 위의 요소로 간다 —
 * 모바일 백드롭이 남아 있으면 백드롭, 사라졌으면 그 아래의 트리거. jsdom에는 hit test가 없어
 * 이 규칙을 직접 적용한다. pointerdown이 처리돼 React가 커밋한 뒤에 click 대상을 다시 고른다.
 */
function tapAtTriggerSpot(): void {
    act(() => {
        fireEvent.pointerDown(queryBackdrop() ?? getTrigger());
    });
    act(() => {
        // 손가락 탭이 만든 click이므로 detail 1(포인터 없는 click은 detail 0).
        fireEvent.click(queryBackdrop() ?? getTrigger(), { detail: 1 });
    });
}

describe('PopoverSurface — 트리거 자리 탭(pointerdown → 언마운트 → click)', () => {
    it('모바일: 트리거를 덮은 백드롭을 탭하면 닫히고 다시 열리지 않는다', () => {
        render(<ToggleHarness isMobile />);
        fireEvent.click(getTrigger());
        expect(screen.getByRole('dialog')).toBeInTheDocument();

        tapAtTriggerSpot();

        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('모바일: 백드롭에서 pointerdown만 일어나면(스크롤) 닫히지 않는다', () => {
        render(<ToggleHarness isMobile />);
        fireEvent.click(getTrigger());

        act(() => {
            fireEvent.pointerDown(defined(queryBackdrop(), 'popover backdrop'));
        });

        expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    it('모바일: 패널 안에서 누르고 백드롭에서 뗀 click은 닫지 않는다', () => {
        render(<ToggleHarness isMobile />);
        fireEvent.click(getTrigger());

        act(() => {
            fireEvent.pointerDown(
                screen.getByRole('textbox', { name: '입력' })
            );
        });
        act(() => {
            fireEvent.click(defined(queryBackdrop(), 'popover backdrop'), {
                detail: 1,
            });
        });

        expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    it('모바일: 패널 안 탭은 닫지 않는다', () => {
        render(<ToggleHarness isMobile />);
        fireEvent.click(getTrigger());
        const input = screen.getByRole('textbox', { name: '입력' });

        act(() => {
            fireEvent.pointerDown(input);
        });
        act(() => {
            fireEvent.click(input, { detail: 1 });
        });

        expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    it('데스크탑: 백드롭이 없고 트리거 탭은 토글로 닫는다', () => {
        render(<ToggleHarness isMobile={false} />);
        fireEvent.click(getTrigger());
        expect(queryBackdrop()).toBeNull();

        tapAtTriggerSpot();

        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('데스크탑: 바깥 pointerdown은 그대로 닫는다', () => {
        render(<ToggleHarness isMobile={false} />);
        fireEvent.click(getTrigger());

        act(() => {
            fireEvent.pointerDown(screen.getByTestId('page-outside'));
        });

        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('모바일: 패널 안의 다른 곳을 누르면 안쪽 드롭다운만 닫히고 팝오버는 남는다', () => {
        render(<ToggleHarness isMobile />);
        fireEvent.click(getTrigger());
        fireEvent.click(screen.getByRole('button', { name: '안쪽 드롭다운' }));
        expect(
            screen.getByRole('listbox', { name: '안쪽 목록' })
        ).toBeInTheDocument();

        const title = screen.getByRole('heading', { name: '제목' });
        act(() => {
            fireEvent.pointerDown(title);
        });
        act(() => {
            fireEvent.click(title, { detail: 1 });
        });

        expect(screen.queryByRole('listbox')).toBeNull();
        expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    it('모바일: 안쪽 드롭다운이 열린 채 트리거 자리의 백드롭을 탭하면 팝오버가 한 번 닫히고 다시 열리지 않는다', () => {
        render(<ToggleHarness isMobile />);
        fireEvent.click(getTrigger());
        fireEvent.click(screen.getByRole('button', { name: '안쪽 드롭다운' }));

        tapAtTriggerSpot();

        expect(screen.queryByRole('dialog')).toBeNull();
        expect(screen.queryByRole('listbox')).toBeNull();
    });

    // 포인터 없이 만들어진 click(스크린리더 활성화 등, detail 0)은 앞선 pointerdown이 없다.
    it('모바일: pointerdown 없이 백드롭에 온 click(detail 0)도 닫는다', () => {
        render(<ToggleHarness isMobile />);
        fireEvent.click(getTrigger());

        act(() => {
            fireEvent.click(defined(queryBackdrop(), 'popover backdrop'), {
                detail: 0,
            });
        });

        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('모바일: pointerdown 없이 온 포인터 click(detail 1)은 닫지 않는다', () => {
        render(<ToggleHarness isMobile />);
        fireEvent.click(getTrigger());

        act(() => {
            fireEvent.click(defined(queryBackdrop(), 'popover backdrop'), {
                detail: 1,
            });
        });

        expect(screen.getByRole('dialog')).toBeInTheDocument();
    });
});
