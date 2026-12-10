import { fireEvent, render, screen } from '@testing-library/react';
import type {
    AnalysisResponse,
    ClusteredKeyLevel,
    ClusteredKeyLevels,
} from '@y0ngha/siglens-core';
import { describe, expect, it, vi } from 'vitest';
import { BUTTON_PRIMARY } from '@/shared/lib/buttonStyles';
import { koMessage } from '@/shared/test-utils/koMessage';
import { AnalysisPeekBar } from '@/widgets/analysis/sections/AnalysisPeekBar';

function level(price: number): ClusteredKeyLevel {
    return { price, reason: 'r', count: 1, sources: [] };
}

const LEVELS: ClusteredKeyLevels = {
    support: [level(95), level(90)],
    resistance: [level(105), level(110)],
};
const BEARISH = { trend: 'bearish' } as unknown as AnalysisResponse;

function renderBar(over: Partial<Parameters<typeof AnalysisPeekBar>[0]> = {}) {
    const onOpen = vi.fn();
    render(
        <AnalysisPeekBar
            status="ready"
            analysis={BEARISH}
            keyLevels={LEVELS}
            symbol="AAPL"
            onOpen={onOpen}
            {...over}
        />
    );
    return { onOpen, bar: screen.getByRole('button') };
}

describe('AnalysisPeekBar', () => {
    it('추세, 저항, 지지와 채움 모양의 "분석 전체 보기"를 한 버튼에 담는다', () => {
        const { bar } = renderBar();

        expect(bar).toHaveTextContent('현재 추세 약세');
        expect(bar).toHaveTextContent('저항105.00');
        expect(bar).toHaveTextContent('지지95.00');
        const label = screen.getByText(
            koMessage('widgets.analysis.peekBar.open')
        );
        expect(label.className).toContain(BUTTON_PRIMARY.split(' ')[0]);
        expect(bar).toContainElement(label);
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

    it('접근성 이름은 행동이고 요약은 설명이다', () => {
        const { bar } = renderBar();
        expect(bar).toHaveAccessibleName(
            koMessage('widgets.analysis.peekBar.open')
        );
        expect(bar).toHaveAccessibleDescription(/현재 추세 약세/);
    });

    it('결과가 없으면(pending) 진행 문구와 자리표시줄이고 가격을 그리지 않는다', () => {
        const { bar } = renderBar({ status: 'pending' });

        expect(bar).toHaveAttribute('data-analysis-peek', 'pending');
        expect(bar).toHaveTextContent(
            koMessage('widgets.analysis.AnalysisProgress.784c44')
        );
        expect(bar).not.toHaveTextContent('105.00');
        expect(bar).not.toHaveTextContent('현재 추세');
    });

    it('잠긴 등급이면 가격 대신 "회원 전용"이다', () => {
        const { bar } = renderBar({
            lockedInfoDepth: ['partial_detail', 'stoploss'],
        });
        expect(bar.textContent?.match(/회원 전용/g)).toHaveLength(2);
        expect(bar).not.toHaveTextContent('105.00');
    });

    it('시트가 펼쳐지면 숨는 클래스를 단다(MobileAnalysisSheet의 data-sheet-expanded)', () => {
        const { bar } = renderBar();
        expect(bar.className).toContain('in-data-[sheet-expanded]:hidden');
    });
});
