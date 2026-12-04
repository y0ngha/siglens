import { fireEvent, render, screen } from '@testing-library/react';
import { AiAnalysisAwaitingSection } from '../AiAnalysisAwaitingSection';

describe('AiAnalysisAwaitingSection', () => {
    it('제목과 시작 버튼을 렌더하고 버튼이 onStart를 부른다', () => {
        const onStart = vi.fn();
        render(
            <AiAnalysisAwaitingSection
                heading="AI 펀더멘털 분석"
                idPrefix="fundamental"
                onStart={onStart}
            />
        );
        expect(
            screen.getByRole('region', { name: 'AI 펀더멘털 분석' })
        ).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'AI 분석 시작' }));
        expect(onStart).toHaveBeenCalledTimes(1);
    });

    /**
     * 모바일 분석 시트의 접힌 띠(화면 아래 약 17%)에는 카드의 첫 줄만 보인다. 시작 버튼이 설명 문장 아래에
     * 있으면 띠 밖으로 밀려 "버튼을 누르라"는 문장만 보였다. 버튼은 제목과 같은 줄, 문장보다 앞에 둔다.
     */
    it('시작 버튼은 제목과 같은 줄에 있고 설명 문장보다 먼저 온다', () => {
        render(
            <AiAnalysisAwaitingSection
                heading="AI 차트 분석"
                idPrefix="chart"
                onStart={vi.fn()}
            />
        );
        const heading = screen.getByRole('heading', { name: 'AI 차트 분석' });
        const button = screen.getByRole('button', { name: 'AI 분석 시작' });
        const note = screen.getByText('아직 이 종목의 AI 분석이 없어요.');
        expect(button.parentElement).toBe(heading.parentElement);
        expect(
            button.compareDocumentPosition(note) &
                Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();
        expect(button.className).toContain('min-h-11');
    });
});
