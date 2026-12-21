import { render, screen } from '@testing-library/react';
import { koMessage } from '@/shared/test-utils/koMessage';
import { TrendHeadline } from '@/widgets/analysis/sections/TrendHeadline';
import type { ConclusionModel } from '@/widgets/analysis/utils/conclusionModel';

const NONE = { kind: 'none' } as const;

function modelOf(trend: ConclusionModel['trend']): ConclusionModel {
    return {
        trend,
        resistance: NONE,
        support: NONE,
        invalidation: NONE,
        isPlanVoid: false,
    };
}

describe('TrendHeadline', () => {
    it('추세와 이름이 있으면 접두어와 추세 값을 나눠 그린다', () => {
        render(<TrendHeadline model={modelOf('bearish')} trendLabel="약세" />);

        const value = screen.getByText('약세');
        expect(value.className).toContain('shrink-0');
        expect(value.className).toContain('text-ui-danger-text');
    });

    // 이름만 있고 추세를 모르면 색과 판정을 지어내지 않는다.
    it('추세를 모르면 이름이 있어도 추세 정보 없음이다', () => {
        render(<TrendHeadline model={modelOf(null)} trendLabel="약세" />);

        expect(
            screen.getByText(
                koMessage('widgets.analysis.conclusion.trendUnknown')
            )
        ).toBeInTheDocument();
        expect(screen.queryByText('약세')).toBeNull();
    });

    it('이름이 없으면 추세 정보 없음이다', () => {
        render(<TrendHeadline model={modelOf('bullish')} trendLabel={null} />);

        expect(
            screen.getByText(
                koMessage('widgets.analysis.conclusion.trendUnknown')
            )
        ).toBeInTheDocument();
    });
});
