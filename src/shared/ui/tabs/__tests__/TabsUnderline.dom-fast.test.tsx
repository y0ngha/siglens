import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TabsUnderline } from '@/shared/ui/tabs/TabsUnderline';

const tabs = [
    { value: 'overview', label: 'Overview' },
    { value: 'chart', label: 'Chart' },
    { value: 'news', label: 'News' },
] as const;

describe('TabsUnderline', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('xs 탭 버튼은 12px(text-xs)이고 10px 임의 크기를 쓰지 않는다', () => {
        render(
            <TabsUnderline
                tabs={tabs}
                activeTab="overview"
                onChange={vi.fn()}
                ariaLabel="Navigation"
                size="xs"
            />
        );
        for (const tab of screen.getAllByRole('tab')) {
            expect(tab).toHaveClass('text-xs');
            expect(tab.className).not.toMatch(/text-\[\d+px\]/);
            // 터치 영역: 세로 패딩이 유지돼 24px 기준을 넘는다.
            expect(tab).toHaveClass('py-2.5');
        }
    });

    it('renders a tablist with all tabs', () => {
        render(
            <TabsUnderline
                tabs={tabs}
                activeTab="overview"
                onChange={vi.fn()}
                ariaLabel="Navigation"
                size="xs"
            />
        );
        expect(screen.getByRole('tablist')).toBeInTheDocument();
        expect(screen.getAllByRole('tab')).toHaveLength(3);
    });

    it('sets aria-label on the tablist', () => {
        render(
            <TabsUnderline
                tabs={tabs}
                activeTab="overview"
                onChange={vi.fn()}
                ariaLabel="Navigation"
                size="xs"
            />
        );
        expect(screen.getByRole('tablist')).toHaveAttribute(
            'aria-label',
            'Navigation'
        );
    });

    it('marks the active tab as selected', () => {
        render(
            <TabsUnderline
                tabs={tabs}
                activeTab="chart"
                onChange={vi.fn()}
                ariaLabel="Navigation"
                size="sm"
            />
        );
        expect(screen.getByText('Chart')).toHaveAttribute(
            'aria-selected',
            'true'
        );
        expect(screen.getByText('Overview')).toHaveAttribute(
            'aria-selected',
            'false'
        );
    });

    it('calls onChange when clicking a tab', async () => {
        const handleChange = vi.fn();
        const user = userEvent.setup();
        render(
            <TabsUnderline
                tabs={tabs}
                activeTab="overview"
                onChange={handleChange}
                ariaLabel="Navigation"
                size="xs"
            />
        );
        await user.click(screen.getByText('News'));
        expect(handleChange).toHaveBeenCalledWith('news');
    });

    it('renders with xs size', () => {
        render(
            <TabsUnderline
                tabs={tabs}
                activeTab="overview"
                onChange={vi.fn()}
                ariaLabel="Navigation"
                size="xs"
            />
        );
        // xs size wraps buttons in an inner div
        const tablist = screen.getByRole('tablist');
        expect(tablist.querySelector('div')).toBeInTheDocument();
    });

    it('renders with sm size (no inner wrapper)', () => {
        render(
            <TabsUnderline
                tabs={tabs}
                activeTab="overview"
                onChange={vi.fn()}
                ariaLabel="Navigation"
                size="sm"
            />
        );
        // sm size renders buttons directly in the tablist
        const tablist = screen.getByRole('tablist');
        const buttons = tablist.querySelectorAll('button');
        expect(buttons).toHaveLength(3);
    });
});

/**
 * 활성 탭을 스크롤 뷰로 끌어오는 effect(`useTabs`)의 회귀 가드.
 *
 * 이 effect는 세 번 다시 쓰였고 두 번 틀렸는데, 그동안 테스트가 한 줄도 없어서
 * 지우거나 되돌려도 전 스위트가 초록이었다. 실제로 났던 두 결함을 각각 고정한다:
 *
 *  1. `scrollIntoView`를 쓰면 `block: 'nearest'`가 "세로로 스크롤하지 말라"가
 *     아니라 "보이게 만드는 최소량만큼 스크롤하라"라서 **페이지가 통째로 튄다**
 *     (실측: 섹터 탭 클릭에 0 → 240px). 뷰포트를 건드리는 API 호출 자체를 막는다.
 *  2. 첫 탭으로 돌아올 때 델타 계산만 하면 좌측 패딩이 스크롤에 먹힌 상태가
 *     "이미 보임"으로 판정돼 탭 줄이 형제 섹션과 어긋난 채 남는다. 첫 탭은
 *     `scrollLeft = 0`으로 되돌려야 한다.
 *
 * jsdom의 `scrollLeft`는 레이아웃이 없어 값이 항상 0이라 **값을 단언하면 무조건
 * 통과한다**. setter를 가로채 "무엇을 쓰려 했는지"를 본다.
 */
describe('TabsUnderline — 활성 탭 스크롤', () => {
    function setup(activeTab: string) {
        const writes: number[] = [];
        const view = render(
            <TabsUnderline
                tabs={tabs}
                activeTab={activeTab}
                onChange={vi.fn()}
                ariaLabel="Navigation"
                size="xs"
            />
        );
        const tablist = screen.getByRole('tablist');
        Object.defineProperty(tablist, 'scrollLeft', {
            configurable: true,
            get: () => 0,
            set: (v: number) => {
                writes.push(v);
            },
        });
        return { view, tablist, writes };
    }

    it('뷰포트를 움직이는 API를 호출하지 않는다', () => {
        /* jsdom에는 `scrollIntoView`가 아예 없어 `vi.spyOn`이 던진다.
           있든 없든 통하도록 직접 심고 끝나면 되돌린다. */
        const proto = Element.prototype as unknown as Record<string, unknown>;
        const original = {
            scrollIntoView: proto.scrollIntoView,
            elementScrollTo: proto.scrollTo,
            windowScrollTo: window.scrollTo,
        };
        const scrollIntoView = vi.fn();
        const elementScrollTo = vi.fn();
        const windowScrollTo = vi.fn();
        proto.scrollIntoView = scrollIntoView;
        proto.scrollTo = elementScrollTo;
        window.scrollTo = windowScrollTo as unknown as typeof window.scrollTo;

        try {
            const { view } = setup('overview');
            view.rerender(
                <TabsUnderline
                    tabs={tabs}
                    activeTab="news"
                    onChange={vi.fn()}
                    ariaLabel="Navigation"
                    size="xs"
                />
            );

            expect(scrollIntoView).not.toHaveBeenCalled();
            expect(elementScrollTo).not.toHaveBeenCalled();
            expect(windowScrollTo).not.toHaveBeenCalled();
        } finally {
            proto.scrollIntoView = original.scrollIntoView;
            proto.scrollTo = original.elementScrollTo;
            window.scrollTo = original.windowScrollTo;
        }
    });

    it('첫 탭으로 돌아오면 스크롤을 0으로 되돌린다(거터 복원)', () => {
        const { view, writes } = setup('news');
        writes.length = 0;

        view.rerender(
            <TabsUnderline
                tabs={tabs}
                activeTab="overview"
                onChange={vi.fn()}
                ariaLabel="Navigation"
                size="xs"
            />
        );

        expect(writes).toContain(0);
    });

    /**
     * 활성 탭이 스크롤러 **왼쪽 가장자리 밖**에 부분적으로 잘려 있을 때, `useTabs`의
     * 스크롤 effect가 잘린 만큼만 `scrollLeft`를 줄여야 한다(왼쪽으로 끌어옴).
     */
    it('활성 탭이 왼쪽으로 잘려 있으면 그 잘린 만큼 scrollLeft를 줄인다', () => {
        const { view, writes, tablist } = setup('chart');
        writes.length = 0;

        const activeTabButton = screen.getByText('Chart');
        vi.spyOn(activeTabButton, 'getBoundingClientRect').mockReturnValue({
            left: -20,
            right: 40,
        } as DOMRect);
        vi.spyOn(tablist, 'getBoundingClientRect').mockReturnValue({
            left: 0,
            right: 300,
        } as DOMRect);

        view.rerender(
            <TabsUnderline
                tabs={tabs}
                activeTab="news"
                onChange={vi.fn()}
                ariaLabel="Navigation"
                size="xs"
            />
        );
        // Re-render back to "chart" so the effect re-runs with the stubbed rects
        // (the mock is attached after the initial "chart" mount above).
        view.rerender(
            <TabsUnderline
                tabs={tabs}
                activeTab="chart"
                onChange={vi.fn()}
                ariaLabel="Navigation"
                size="xs"
            />
        );

        // left(-20) < viewLeft(0) → scrollLeft -= (0 - -20) = -20
        expect(writes).toContain(-20);
    });

    /**
     * 활성 탭이 스크롤러 **오른쪽 가장자리 밖**에 잘려 있을 때는 반대로
     * `scrollLeft`를 늘려야 한다(오른쪽으로 끌어옴).
     */
    it('활성 탭이 오른쪽으로 잘려 있으면 그 잘린 만큼 scrollLeft를 늘린다', () => {
        const { view, writes, tablist } = setup('chart');
        writes.length = 0;

        const activeTabButton = screen.getByText('Chart');
        vi.spyOn(activeTabButton, 'getBoundingClientRect').mockReturnValue({
            left: 250,
            right: 320,
        } as DOMRect);
        vi.spyOn(tablist, 'getBoundingClientRect').mockReturnValue({
            left: 0,
            right: 300,
        } as DOMRect);

        view.rerender(
            <TabsUnderline
                tabs={tabs}
                activeTab="news"
                onChange={vi.fn()}
                ariaLabel="Navigation"
                size="xs"
            />
        );
        view.rerender(
            <TabsUnderline
                tabs={tabs}
                activeTab="chart"
                onChange={vi.fn()}
                ariaLabel="Navigation"
                size="xs"
            />
        );

        // right(320) > viewRight(300) → scrollLeft += (320 - 300) = 20
        expect(writes).toContain(20);
    });
});

/**
 * 화살표 키보드 탐색이 `useTabs`의 `focusTab`(ref 기반 DOM `.focus()`)까지
 * 실제로 타는지 — roving tabindex 규약은 선택뿐 아니라 포커스도 옮겨야 한다.
 */
describe('TabsUnderline — 화살표 키보드 탐색 시 포커스 이동', () => {
    it('ArrowRight는 다음 탭을 선택하고 그 탭 DOM에 포커스를 옮긴다', async () => {
        const handleChange = vi.fn();
        const user = userEvent.setup();
        render(
            <TabsUnderline
                tabs={tabs}
                activeTab="overview"
                onChange={handleChange}
                ariaLabel="Navigation"
                size="xs"
            />
        );

        screen.getByText('Overview').focus();
        await user.keyboard('{ArrowRight}');

        expect(handleChange).toHaveBeenCalledWith('chart');
        // All three tab buttons are already mounted (roving tabindex, not
        // conditional rendering), so focusTab's ref-based `.focus()` call
        // takes effect immediately, before any parent re-render.
        expect(screen.getByText('Chart')).toHaveFocus();
    });

    it("panelMounting='active'면 비활성 탭은 존재하지 않는 패널을 가리키지 않는다", () => {
        render(
            <TabsUnderline
                tabs={tabs}
                activeTab="chart"
                onChange={vi.fn()}
                ariaLabel="Navigation"
                size="xs"
                idPrefix="nav"
                panelMounting="active"
            />
        );
        expect(screen.getByRole('tab', { name: 'Chart' })).toHaveAttribute(
            'aria-controls',
            'nav-panel-chart'
        );
        expect(screen.getByRole('tab', { name: 'News' })).not.toHaveAttribute(
            'aria-controls'
        );
    });

    it('탭 줄이 넘치면 오른쪽 가장자리 속성을 단다', () => {
        vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(
            600
        );
        vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(
            300
        );
        render(
            <TabsUnderline
                tabs={tabs}
                activeTab="overview"
                onChange={vi.fn()}
                ariaLabel="Navigation"
                size="sm"
            />
        );

        const rail = screen.getByRole('tablist');
        expect(rail).toHaveClass('scroll-fade-x');
        expect(rail).toHaveAttribute('data-overflow-end');
    });
});
