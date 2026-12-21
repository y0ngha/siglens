// 신뢰 입력·시행 게이트는 `trackPathClick` 자체 테스트가 본다(테스트 클릭은 isTrusted=false). 여기선 배선만 본다.
const { trackPathClick } = vi.hoisted(() => ({ trackPathClick: vi.fn() }));
vi.mock('@/shared/lib/funnel/usageEvents', () => ({ trackPathClick }));

import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { koMessage } from '@/shared/test-utils/koMessage';
import { ChartAnalysisNextActions } from '../ui/chart/ChartAnalysisNextActions';

function view() {
    return (
        <ChartAnalysisNextActions
            overallHref="/AAPL/overall"
            askAiLink={null}
        />
    );
}

describe('ChartAnalysisNextActions', () => {
    /**
     * 위쪽 카드의 가입 링크는 누르지 않았는데 나오는 안내라 테두리다(UX-3). 그래서 이 화면의 채움 버튼은 늘
     * "종합 분석 보기"다(DS-20) — 잠금 여부에 따라 모양이 바뀌지 않는다.
     */
    it('"종합 분석 보기"는 늘 채움이다', () => {
        render(view());
        const link = screen.getByRole('link', {
            name: koMessage('views.symbol.SymbolPageClient.overallCta'),
        });
        expect(link.className).toContain('bg-primary-600');
        expect(link.className).not.toContain('border-border-control');
    });

    it('종합 탭이 없는 자산이면 링크를 그리지 않는다', () => {
        render(
            <ChartAnalysisNextActions overallHref={null} askAiLink={null} />
        );
        expect(screen.queryByRole('link')).toBeNull();
    });
});

describe('ChartAnalysisNextActions 화면 이동 클릭', () => {
    beforeEach(() => {
        trackPathClick.mockReset();
    });

    it('"종합 분석 보기"는 chart_overall, 감싼 AI 링크는 symbol_ai로 센다', () => {
        render(
            <ChartAnalysisNextActions
                overallHref="/AAPL/overall"
                askAiLink={<a href="https://ai.siglens.io/?q=x">AI</a>}
            />
        );

        fireEvent.click(
            screen.getByRole('link', {
                name: koMessage('views.symbol.SymbolPageClient.overallCta'),
            })
        );
        fireEvent.click(screen.getByRole('link', { name: 'AI' }));

        expect(trackPathClick.mock.calls.map(([path]) => path)).toEqual([
            'chart_overall',
            'symbol_ai',
        ]);
    });
});
