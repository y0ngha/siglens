import { render } from '@testing-library/react';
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
});
