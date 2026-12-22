import { fireEvent, render, screen } from '@testing-library/react';
import { koMessage } from '@/shared/test-utils/koMessage';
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
        fireEvent.click(
            screen.getByRole('button', {
                name: koMessage('shared.ui.AiAnalysisAwaitingSection.05d860'),
            })
        );
        expect(onStart).toHaveBeenCalledTimes(1);
    });

    /**
     * 카드 첫 줄만 화면에 걸친 자리에서도 시작 버튼이 보여야 한다. 버튼이 설명 문장 아래에 있으면 "버튼을
     * 누르라"는 문장만 보인다. 버튼은 제목과 같은 줄, 문장보다 앞에 둔다.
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
        const button = screen.getByRole('button', {
            name: koMessage('shared.ui.AiAnalysisAwaitingSection.05d860'),
        });
        const note = screen.getByText(
            koMessage('shared.ui.AiAnalysisAwaitingSection.3e7fd8')
        );
        expect(button.parentElement).toBe(heading.parentElement);
        expect(
            button.compareDocumentPosition(note) &
                Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();
        expect(button.className).toContain('min-h-11');
    });

    describe('시작할 수 없는 이유(disabledReason)', () => {
        it('이유를 주면 버튼을 끄고 설명 줄 자리에 이유를 보인다', () => {
            const onStart = vi.fn();
            render(
                <AiAnalysisAwaitingSection
                    heading="AI 종합 분석"
                    idPrefix="overall"
                    onStart={onStart}
                    disabledReason="뉴스를 기다리는 중"
                />
            );
            const button = screen.getByRole('button', {
                name: koMessage('shared.ui.AiAnalysisAwaitingSection.05d860'),
            });
            expect(button).toBeDisabled();
            expect(screen.getByText('뉴스를 기다리는 중')).toHaveAttribute(
                'aria-live',
                'polite'
            );
            expect(
                screen.queryByText(
                    koMessage('shared.ui.AiAnalysisAwaitingSection.3e7fd8')
                )
            ).toBeNull();
        });

        it('이유가 없으면 버튼이 켜져 있고 설명 줄을 보인다', () => {
            render(
                <AiAnalysisAwaitingSection
                    heading="AI 종합 분석"
                    idPrefix="overall"
                    onStart={vi.fn()}
                    disabledReason={null}
                />
            );
            expect(
                screen.getByRole('button', {
                    name: koMessage(
                        'shared.ui.AiAnalysisAwaitingSection.05d860'
                    ),
                })
            ).toBeEnabled();
            expect(
                screen.getByText(
                    koMessage('shared.ui.AiAnalysisAwaitingSection.3e7fd8')
                )
            ).toBeInTheDocument();
        });
    });
});
