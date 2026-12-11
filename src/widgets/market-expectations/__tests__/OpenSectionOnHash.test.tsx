import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OpenSectionOnHash } from '../OpenSectionOnHash';

function renderSections() {
    return render(
        <div>
            <details id="market-expectations-rates">
                <summary>연준 금리</summary>
                <p id="inside-rates">본문</p>
            </details>
            <details id="market-expectations-macro">
                <summary>물가와 고용 발표</summary>
                <p>본문</p>
            </details>
            <OpenSectionOnHash />
        </div>
    );
}

const detailsOf = (container: HTMLElement, id: string) =>
    container.querySelector<HTMLDetailsElement>(`details#${id}`);

beforeEach(() => {
    window.location.hash = '';
    // jsdom은 scrollIntoView를 구현하지 않는다.
    Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
    window.location.hash = '';
});

describe('OpenSectionOnHash', () => {
    it('해시가 없으면 어느 구역도 열지 않는다', () => {
        const { container } = renderSections();

        expect(detailsOf(container, 'market-expectations-rates')?.open).toBe(
            false
        );
        expect(detailsOf(container, 'market-expectations-macro')?.open).toBe(
            false
        );
    });

    it('처음 열 때 해시가 구역 id면 그 구역만 열고 그곳으로 스크롤한다', () => {
        window.location.hash = '#market-expectations-macro';
        const { container } = renderSections();

        expect(detailsOf(container, 'market-expectations-macro')?.open).toBe(
            true
        );
        expect(detailsOf(container, 'market-expectations-rates')?.open).toBe(
            false
        );
        expect(Element.prototype.scrollIntoView).toHaveBeenCalledTimes(1);
    });

    it('해시가 구역 안의 요소면 그 구역을 연다', () => {
        window.location.hash = '#inside-rates';
        const { container } = renderSections();

        expect(detailsOf(container, 'market-expectations-rates')?.open).toBe(
            true
        );
    });

    it('이미 열린 구역은 다시 스크롤하지 않는다', () => {
        window.location.hash = '#market-expectations-rates';
        const { container } = renderSections();
        vi.mocked(Element.prototype.scrollIntoView).mockClear();

        act(() => {
            window.dispatchEvent(new HashChangeEvent('hashchange'));
        });

        expect(detailsOf(container, 'market-expectations-rates')?.open).toBe(
            true
        );
        expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
    });

    it('열린 뒤 해시가 바뀌면 새 구역을 연다', () => {
        const { container } = renderSections();

        act(() => {
            window.location.hash = '#market-expectations-macro';
            window.dispatchEvent(new HashChangeEvent('hashchange'));
        });

        expect(detailsOf(container, 'market-expectations-macro')?.open).toBe(
            true
        );
    });

    it('캐시에서 되살아난 페이지(pageshow)에서도 해시의 구역을 연다', () => {
        const { container } = renderSections();
        expect(detailsOf(container, 'market-expectations-macro')?.open).toBe(
            false
        );

        act(() => {
            window.location.hash = '#market-expectations-macro';
            window.dispatchEvent(new Event('pageshow'));
        });

        expect(detailsOf(container, 'market-expectations-macro')?.open).toBe(
            true
        );
    });

    it('없는 id나 깨진 인코딩의 해시는 아무 일도 하지 않는다', () => {
        window.location.hash = '#nothing-here';
        const first = renderSections();
        first.unmount();
        window.location.hash = '#%E0%A4%A';

        expect(() => renderSections()).not.toThrow();
        expect(document.querySelectorAll('details[open]')).toHaveLength(0);
    });

    it('내려갈 때 해시 변경 구독을 해제한다', () => {
        const remove = vi.spyOn(window, 'removeEventListener');
        const { unmount } = renderSections();

        unmount();

        expect(remove).toHaveBeenCalledWith('hashchange', expect.any(Function));
        expect(remove).toHaveBeenCalledWith('pageshow', expect.any(Function));
        remove.mockRestore();
    });
});
