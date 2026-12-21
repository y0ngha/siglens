import { render, screen, fireEvent } from '@testing-library/react';
import { koMessage } from '@/shared/test-utils/koMessage';
import { OverallTriggerCta } from '@/widgets/overall/ui/trigger-cta/OverallTriggerCta';

describe('OverallTriggerCta', () => {
    it('다른 탭과 같은 시작 카드(제목과 설명 줄)를 그린다', () => {
        render(<OverallTriggerCta onTrigger={vi.fn()} />);

        expect(
            screen.getByRole('heading', { name: /AI 종합 분석/ })
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                koMessage('shared.ui.AiAnalysisAwaitingSection.3e7fd8')
            )
        ).toBeInTheDocument();
    });

    it('calls onTrigger when the button is clicked', () => {
        const handleTrigger = vi.fn();
        render(<OverallTriggerCta onTrigger={handleTrigger} />);

        fireEvent.click(
            screen.getByRole('button', {
                name: koMessage('shared.ui.AiAnalysisAwaitingSection.05d860'),
            })
        );

        expect(handleTrigger).toHaveBeenCalledTimes(1);
    });

    it('has an accessible section landmark', () => {
        render(<OverallTriggerCta onTrigger={vi.fn()} />);

        expect(
            screen.getByRole('region', { name: /AI 종합 분석/ })
        ).toBeInTheDocument();
    });

    it('disabled=false (default): "AI 분석 시작" 버튼이 켜져 있고 기다리는 이유를 보이지 않는다', () => {
        render(<OverallTriggerCta onTrigger={vi.fn()} />);

        const button = screen.getByRole('button', {
            name: koMessage('shared.ui.AiAnalysisAwaitingSection.05d860'),
        });
        expect(button).toBeEnabled();
        expect(
            screen.queryByText(
                koMessage('widgets.overall.OverallTriggerCta.5f4a34')
            )
        ).toBeNull();
    });

    it('disabled=true: 같은 이름의 버튼을 끄고 그 아래 줄에 이유를 보인다', () => {
        const handleTrigger = vi.fn();
        render(<OverallTriggerCta onTrigger={handleTrigger} disabled />);

        const button = screen.getByRole('button', {
            name: koMessage('shared.ui.AiAnalysisAwaitingSection.05d860'),
        });
        expect(button).toBeDisabled();
        // disabled 상태에서는 클릭이 onTrigger를 호출하지 않아야 한다(부분 결과 진입 차단).
        fireEvent.click(button);
        expect(handleTrigger).not.toHaveBeenCalled();

        const reason = screen.getByText(
            koMessage('widgets.overall.OverallTriggerCta.5f4a34')
        );
        expect(reason).toHaveAttribute('aria-live', 'polite');
        expect(
            button.compareDocumentPosition(reason) &
                Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();
    });
});
