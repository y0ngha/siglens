import { fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defined } from '@/shared/test-utils/defined';
import { KeepCurrentTabInView } from '../KeepCurrentTabInView';

function box(left: number, width: number): DOMRect {
    return {
        left,
        width,
        right: left + width,
        top: 0,
        bottom: 44,
        height: 44,
        x: left,
        y: 0,
        toJSON: () => ({}),
    };
}

/** 줄(0~300px)과 지금 탭의 화면 좌표를 정해 그린다. happy-dom은 배치를 계산하지 않아 좌표를 직접 준다. */
function renderRail(currentLeft: number, currentWidth = 80) {
    const spy = vi
        .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
        .mockImplementation(function (this: HTMLElement) {
            return this.getAttribute('aria-current') === 'page'
                ? box(currentLeft, currentWidth)
                : box(0, 300);
        });
    const { container } = render(
        <KeepCurrentTabInView>
            <nav>
                <p>가</p>
                <span aria-current="page">나</span>
            </nav>
        </KeepCurrentTabInView>
    );
    spy.mockRestore();
    return defined(container.querySelector('nav'));
}

describe('KeepCurrentTabInView', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('지금 탭이 줄 오른쪽 밖에 있으면 탭이 가운데 오게 줄을 민다', () => {
        const rail = renderRail(400);

        // 탭 가운데(440) - 줄 가운데(150)
        expect(rail.scrollLeft).toBe(290);
    });

    it('지금 탭이 이미 다 보이면 줄을 건드리지 않는다', () => {
        const rail = renderRail(100);

        expect(rail.scrollLeft).toBe(0);
    });

    it('레이아웃에 상자를 만들지 않는다(display: contents)', () => {
        const { container } = render(
            <KeepCurrentTabInView>
                <nav />
            </KeepCurrentTabInView>
        );

        expect(container.firstElementChild).toHaveClass('contents');
    });

    it('className을 주면 그 상자가 된다(부모 space-y 간격이 먹도록 block 등)', () => {
        const { container } = render(
            <KeepCurrentTabInView className="block">
                <nav />
            </KeepCurrentTabInView>
        );

        expect(container.firstElementChild).toHaveClass('block');
        expect(container.firstElementChild).not.toHaveClass('contents');
    });

    describe('넘침 가장자리 표시', () => {
        function renderMeasured(scrollWidth: number, clientWidth: number) {
            const define = (name: string, value: number) =>
                vi
                    .spyOn(HTMLElement.prototype, name as 'scrollWidth', 'get')
                    .mockReturnValue(value);
            define('scrollWidth', scrollWidth);
            define('clientWidth', clientWidth);
            const { container } = render(
                <KeepCurrentTabInView>
                    <nav>
                        <p>가</p>
                    </nav>
                </KeepCurrentTabInView>
            );
            return defined(container.querySelector('nav'));
        }

        it('넘치면 오른쪽만 표시하고, 끝까지 밀리면 왼쪽만 표시한다', () => {
            const rail = renderMeasured(500, 300);

            expect(rail).toHaveAttribute('data-overflow-end');
            expect(rail).not.toHaveAttribute('data-overflow-start');

            rail.scrollLeft = 200;
            fireEvent.scroll(rail);

            expect(rail).not.toHaveAttribute('data-overflow-end');
            expect(rail).toHaveAttribute('data-overflow-start');
        });

        it('다 들어가면 아무 표시도 하지 않는다', () => {
            const rail = renderMeasured(300, 300);

            expect(rail).not.toHaveAttribute('data-overflow-end');
            expect(rail).not.toHaveAttribute('data-overflow-start');
        });

        it('첫 자식이 요소가 아니면 던지지 않고 아무것도 달지 않는다', () => {
            const { container } = render(
                <KeepCurrentTabInView>글자만</KeepCurrentTabInView>
            );

            expect(container.firstElementChild?.children).toHaveLength(0);
            expect(container.querySelector('[data-overflow-end]')).toBeNull();
        });
    });
});
