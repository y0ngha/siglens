import { render, screen } from '@testing-library/react';
import type { NewsAnalysisResponse } from '@y0ngha/siglens-core';
import { SENTIMENT_CLASS } from '@/shared/lib/sentimentDisplay';
import { NewsAiSummaryView } from '@/widgets/news/ui/ai-summary/NewsAiSummaryView';

const BASE: NewsAnalysisResponse = {
    overallSentiment: 'neutral',
    currentDriverKo: '관망 구간입니다.',
    keyEventsKo: [],
    upcomingEventsKo: [],
};

describe('NewsAiSummaryView', () => {
    describe('감성 배지', () => {
        it('색은 공유 테이블(중립 -300)을 그대로 쓴다', () => {
            render(<NewsAiSummaryView result={BASE} />);

            const badge = screen.getByText('중립');
            expect(badge).toHaveClass('text-secondary-300');
            expect(badge).not.toHaveClass('text-secondary-400');
            expect(badge.className).toContain(SENTIMENT_CLASS.neutral);
        });
    });

    describe('AI가 같은 사건 문장을 반복할 때', () => {
        it('핵심·예정 사건을 모두 렌더하고 중복 키 경고가 없다', () => {
            const errorSpy = vi
                .spyOn(console, 'error')
                .mockImplementation(() => {});

            render(
                <NewsAiSummaryView
                    result={{
                        ...BASE,
                        keyEventsKo: ['실적 발표', '실적 발표'],
                        upcomingEventsKo: ['FOMC', 'FOMC'],
                    }}
                />
            );

            expect(screen.getAllByText('실적 발표')).toHaveLength(2);
            expect(screen.getAllByText('FOMC')).toHaveLength(2);
            expect(
                errorSpy.mock.calls.filter(call =>
                    String(call[0]).includes('same key')
                )
            ).toHaveLength(0);
            errorSpy.mockRestore();
        });
    });

    describe('결론 문장을 바깥 카드가 이미 보인 때(shownLead)', () => {
        it('제목과 배지를 그리지 않고, 보인 문장 뒤의 글만 잇는다', () => {
            render(
                <NewsAiSummaryView
                    result={{
                        ...BASE,
                        currentDriverKo:
                            '관망 구간입니다. 거래량이 줄었습니다.',
                        keyEventsKo: ['실적 발표'],
                    }}
                    shownLead="관망 구간입니다."
                />
            );

            expect(screen.queryByRole('region')).toBeNull();
            expect(screen.queryByText('중립')).toBeNull();
            expect(
                screen.getByText('거래량이 줄었습니다.')
            ).toBeInTheDocument();
            expect(screen.queryByText(/관망 구간입니다/)).toBeNull();
            expect(screen.getByText('실적 발표')).toBeInTheDocument();
        });

        it('보인 문장이 원문의 첫 문장이 아니면(쉬운 말에서 뽑은 경우) 원문을 모두 보인다', () => {
            render(
                <NewsAiSummaryView
                    result={BASE}
                    shownLead="지금은 지켜보는 분위기예요."
                />
            );

            expect(screen.getByText('관망 구간입니다.')).toBeInTheDocument();
        });

        it('보인 문장이 원문 전부면 문단을 되풀이하지 않는다', () => {
            render(
                <NewsAiSummaryView result={BASE} shownLead="관망 구간입니다." />
            );

            expect(screen.queryByText(/관망 구간입니다/)).toBeNull();
        });
    });
});
