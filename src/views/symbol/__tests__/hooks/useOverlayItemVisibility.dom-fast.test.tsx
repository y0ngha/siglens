import { renderHook, act } from '@testing-library/react';
import { useOverlayItemVisibility } from '@/views/symbol/hooks/useOverlayItemVisibility';

const ITEMS = ['p1', 'p2'];
const ANALYZED_AT = '2026-09-29T00:00:00.000Z';

function renderVisibility(resetKey = ANALYZED_AT) {
    return renderHook(({ key }) => useOverlayItemVisibility(key, ITEMS), {
        initialProps: { key: resetKey },
    });
}

describe('useOverlayItemVisibility', () => {
    it('처음에는 모든 항목이 꺼져 있고 강조도 없다', () => {
        const { result } = renderVisibility();
        expect([...result.current.hiddenKeys]).toEqual(ITEMS);
        expect(result.current.highlightedKey).toBeNull();
    });

    it('여러 항목을 한 번에 켜고 하나만 다시 끌 수 있다', () => {
        const { result } = renderVisibility();

        act(() => result.current.setVisible(['p1', 'p2'], true));
        expect(result.current.hiddenKeys.size).toBe(0);

        act(() => result.current.setVisible(['p1'], false));
        expect([...result.current.hiddenKeys]).toEqual(['p1']);
    });

    it('강조는 같은 key를 풀 때만 풀린다', () => {
        const { result } = renderVisibility();

        act(() => result.current.setHighlighted('p1'));
        expect(result.current.highlightedKey).toBe('p1');

        act(() => result.current.clearHighlighted('p2'));
        expect(result.current.highlightedKey).toBe('p1');

        act(() => result.current.clearHighlighted('p1'));
        expect(result.current.highlightedKey).toBeNull();
    });

    it('분석이 바뀌면 켠 항목과 강조가 기본 상태로 돌아간다', () => {
        const { result, rerender } = renderVisibility();
        act(() => {
            result.current.setVisible(['p1'], true);
            result.current.setHighlighted('p1');
        });

        rerender({ key: '2026-09-29T01:00:00.000Z' });

        expect([...result.current.hiddenKeys]).toEqual(ITEMS);
        expect(result.current.highlightedKey).toBeNull();
    });

    it('같은 분석이 다시 렌더되면 켠 항목을 유지한다', () => {
        const { result, rerender } = renderVisibility();
        act(() => result.current.setVisible(['p1'], true));

        rerender({ key: ANALYZED_AT });

        expect([...result.current.hiddenKeys]).toEqual(['p2']);
    });
});
