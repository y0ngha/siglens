import { screen } from '@testing-library/react';
import { koMessage } from '@/shared/test-utils/koMessage';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import { BriefingSectors } from '@/widgets/dashboard/ui/briefing/BriefingSectors';

const LEADING = [{ symbol: 'XLK', name: '기술' }];
const LAGGING = [{ symbol: 'XLE', name: '에너지' }];

describe('BriefingSectors', () => {
    it('강세·약세 줄과 서술 문장을 함께 그린다', () => {
        renderWithIntl(
            <BriefingSectors
                leadingSectors={LEADING}
                laggingSectors={LAGGING}
                performanceDescription="Tech led the way"
            />
        );
        expect(
            screen.getByText(koMessage('widgets.dashboard.BriefingCard.e1760c'))
        ).toBeInTheDocument();
        expect(
            screen.getByText(koMessage('widgets.dashboard.BriefingCard.7bd647'))
        ).toBeInTheDocument();
        expect(screen.getByText('Tech led the way')).toBeInTheDocument();
    });

    it('섹터명이 모두 걸러져도 서술 문장은 남긴다', () => {
        renderWithIntl(
            <BriefingSectors
                leadingSectors={[]}
                laggingSectors={[]}
                performanceDescription="Tech led the way"
            />
        );
        expect(screen.getByText('Tech led the way')).toBeInTheDocument();
        expect(
            screen.queryByText(
                koMessage('widgets.dashboard.BriefingCard.e1760c')
            )
        ).not.toBeInTheDocument();
    });

    it('섹터명도 서술도 없으면 블록 전체를 그리지 않는다', () => {
        const { container } = renderWithIntl(
            <BriefingSectors
                leadingSectors={[]}
                laggingSectors={[]}
                performanceDescription=""
            />
        );
        expect(container).toBeEmptyDOMElement();
    });

    it('내린 섹터가 없는 날은 약세 줄을 "덜 오른 섹터"로 부른다', () => {
        renderWithIntl(
            <BriefingSectors
                leadingSectors={LEADING}
                laggingSectors={LAGGING}
                performanceDescription=""
                sectorChanges={
                    new Map([
                        ['XLK', 2.1],
                        ['XLE', 0.3],
                    ])
                }
            />
        );
        expect(
            screen.getByText(koMessage('widgets.dashboard.BriefingCard.e1760c'))
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                koMessage('widgets.dashboard.BriefingCard.lessRisen')
            )
        ).toBeInTheDocument();
        expect(
            screen.queryByText(
                koMessage('widgets.dashboard.BriefingCard.7bd647')
            )
        ).not.toBeInTheDocument();
    });
});
