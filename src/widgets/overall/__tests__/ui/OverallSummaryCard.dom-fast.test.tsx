import { render, screen } from '@testing-library/react';
import type { OverallAnalysisResponse } from '@y0ngha/siglens-core';
import { koMessage } from '@/shared/test-utils/koMessage';
import { OverallSummaryCard } from '@/widgets/overall/ui/summary/OverallSummaryCard';

const RESULT: OverallAnalysisResponse = {
    headlineKo:
        'NVDA는 하락 추세 속 **단기 반등**을 시도하는 자리에 있어요. 축 간 방향이 갈려요.',
    technicalBulletsKo: [],
    fundamentalBulletsKo: [],
    newsBulletsKo: [],
    optionsBulletsKo: [],
    financialsBulletsKo: [],
    integratedConclusionKo:
        '기술적 분석에 따르면 약세예요. 실적은 좋아지고 있어요.',
    scenarios: [],
    riskFactorsKo: [],
    analyzedAt: '2026-12-04T00:02:00.000Z',
};

describe('OverallSummaryCard', () => {
    it('헤드라인 첫 문장을 굵게, 나머지를 아래에, 분석 시각(KST)을 함께 보여 준다', () => {
        render(<OverallSummaryCard result={RESULT} />);

        const card = screen.getByRole('region', {
            name: koMessage('widgets.overall.summaryCard.title'),
        });
        const [first, rest] = card.querySelectorAll('p');
        expect(first).toHaveTextContent(
            'NVDA는 하락 추세 속 단기 반등을 시도하는 자리에 있어요.'
        );
        expect(rest).toHaveTextContent('축 간 방향이 갈려요.');
        expect(card).not.toHaveTextContent('기술적 분석에 따르면');
        const time = card.querySelector('time');
        expect(time?.getAttribute('dateTime')).toBe(RESULT.analyzedAt);
        expect(time).toHaveTextContent('분석 시각 2026-12-04 09:02');
    });

    it('헤드라인이 빈 옛 항목은 카드를 그리지 않는다 — 통합 결론의 출처 문장으로 대신하지 않는다', () => {
        const { container } = render(
            <OverallSummaryCard result={{ ...RESULT, headlineKo: '' }} />
        );
        expect(container).toBeEmptyDOMElement();
    });

    it('옛 캐시 항목처럼 analyzedAt이 없으면 시각 줄만 뺀다', () => {
        const { analyzedAt: _omit, ...legacy } = RESULT;
        render(<OverallSummaryCard result={legacy} />);

        const card = screen.getByRole('region', {
            name: koMessage('widgets.overall.summaryCard.title'),
        });
        expect(card.querySelector('time')).toBeNull();
        expect(card).toHaveTextContent('단기 반등을 시도하는 자리에 있어요.');
    });
});
