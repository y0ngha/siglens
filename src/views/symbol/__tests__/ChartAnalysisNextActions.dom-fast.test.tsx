// 신뢰 입력·시행 게이트는 `trackPathClick` 자체 테스트가 본다(테스트 클릭은 isTrusted=false). 여기선 배선만 본다.
const { trackPathClick } = vi.hoisted(() => ({ trackPathClick: vi.fn() }));
vi.mock('@/shared/lib/funnel/usageEvents', () => ({ trackPathClick }));

import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { koMessage } from '@/shared/test-utils/koMessage';
import { ChartAnalysisNextActions } from '../ui/chart/ChartAnalysisNextActions';
import { ChartSignupCtaProvider } from '../ui/chart/chartSignupCtaContext';

function view(signupShown: boolean | undefined) {
    const actions = (
        <ChartAnalysisNextActions
            overallHref="/AAPL/overall"
            askAiLink={null}
        />
    );
    return signupShown === undefined ? (
        actions
    ) : (
        <ChartSignupCtaProvider value={signupShown}>
            {actions}
        </ChartSignupCtaProvider>
    );
}

describe('ChartAnalysisNextActions', () => {
    /** 위쪽 카드에 채움 "가입하고 가격대 보기"가 있으면 한 화면의 채움 버튼은 그것 하나다(DS-20). */
    it('카드에 가입 버튼이 있으면 "종합 분석 보기"는 테두리다', () => {
        render(view(true));
        const link = screen.getByRole('link', {
            name: koMessage('views.symbol.SymbolPageClient.overallCta'),
        });
        expect(link.className).toContain('border-border-control');
        expect(link.className).not.toContain('bg-primary-600');
    });

    it('가입 버튼이 없으면(회원, 비회원의 무료 공개) 채움이다', () => {
        render(view(false));
        expect(
            screen.getByRole('link', {
                name: koMessage('views.symbol.SymbolPageClient.overallCta'),
            }).className
        ).toContain('bg-primary-600');
    });

    it('카드가 없는 화면(Provider 없음)은 채움이다', () => {
        render(view(undefined));
        expect(
            screen.getByRole('link', {
                name: koMessage('views.symbol.SymbolPageClient.overallCta'),
            }).className
        ).toContain('bg-primary-600');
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
