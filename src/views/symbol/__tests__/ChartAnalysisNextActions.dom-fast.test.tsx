import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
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
