import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BUTTON_PRIMARY } from '@/shared/lib/buttonStyles';
import { koMessage } from '@/shared/test-utils/koMessage';
import { AnalysisPeekBar } from '@/widgets/analysis/sections/AnalysisPeekBar';

function renderBar() {
    const onOpen = vi.fn();
    render(<AnalysisPeekBar onOpen={onOpen} />);
    return { onOpen, bar: screen.getByRole('button') };
}

describe('AnalysisPeekBar', () => {
    // 추세와 가격은 차트 위 본문(`ConclusionStrip`)이 보인다 — 띠에는 시트를 여는 행동만 남는다.
    it('채움 모양의 "분석 전체 보기" 버튼 하나만 그린다', () => {
        const { bar } = renderBar();

        expect(bar).toHaveTextContent(
            new RegExp(`^${koMessage('widgets.analysis.peekBar.open')}$`)
        );
        expect(bar.className).toContain(BUTTON_PRIMARY.split(' ')[0]);
        expect(bar).not.toHaveTextContent('현재 추세');
    });

    it('누르면 시트를 연다', () => {
        const { bar, onOpen } = renderBar();
        fireEvent.click(bar, { detail: 1 });
        expect(onOpen).toHaveBeenCalledOnce();
    });

    it('누른 자리에서 멀리 끌고 놓은 클릭(시트 드래그)은 열기로 읽지 않는다', () => {
        const { bar, onOpen } = renderBar();
        fireEvent.pointerDown(bar, { clientX: 100, clientY: 600 });
        fireEvent.pointerUp(bar, { clientX: 100, clientY: 500 });
        fireEvent.click(bar, { detail: 1 });
        expect(onOpen).not.toHaveBeenCalled();

        fireEvent.pointerDown(bar, { clientX: 100, clientY: 600 });
        fireEvent.pointerUp(bar, { clientX: 103, clientY: 603 });
        fireEvent.click(bar, { detail: 1 });
        expect(onOpen).toHaveBeenCalledOnce();
    });

    it('터치 드래그가 click 없이 pointercancel로 끝나도 다음 키보드 클릭은 연다', () => {
        const { bar, onOpen } = renderBar();
        fireEvent.pointerDown(bar, { clientX: 100, clientY: 600 });
        fireEvent.pointerCancel(bar);
        // Enter·Space가 만드는 click은 detail 0이다.
        fireEvent.click(bar, { detail: 0 });
        expect(onOpen).toHaveBeenCalledOnce();
    });

    it('드래그로 판정된 뒤에도 키보드 클릭(detail 0)은 연다', () => {
        const { bar, onOpen } = renderBar();
        fireEvent.pointerDown(bar, { clientX: 100, clientY: 600 });
        fireEvent.pointerUp(bar, { clientX: 100, clientY: 400 });
        fireEvent.click(bar, { detail: 0 });
        expect(onOpen).toHaveBeenCalledOnce();
    });

    it('접근성 이름은 보이는 행동 이름이다', () => {
        const { bar } = renderBar();
        expect(bar).toHaveAccessibleName(
            koMessage('widgets.analysis.peekBar.open')
        );
    });

    it('시트가 펼쳐지면 숨는 클래스를 단다(MobileAnalysisSheet의 data-sheet-expanded)', () => {
        const { bar } = renderBar();
        expect(bar.className).toContain('in-data-[sheet-expanded]:hidden');
    });
});
