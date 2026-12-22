// 신뢰 입력·시행 게이트는 `trackPathClick` 자체 테스트가 본다(테스트 클릭은 isTrusted=false). 여기선 배선만 본다.
const { trackPathClick } = vi.hoisted(() => ({ trackPathClick: vi.fn() }));
vi.mock('@/shared/lib/funnel/usageEvents', () => ({ trackPathClick }));

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { koMessage } from '@/shared/test-utils/koMessage';
import { renderWithIntl } from '@/shared/test-utils/renderWithIntl';
import {
    clearOverallAnalysisRequest,
    hasOverallAnalysisRequest,
} from '@/widgets/overall/utils/overallAnalysisRequest';
import { ChartAlertLevelsProvider } from '../ui/chart/ChartAlertLevelsContext';
import { ChartAnalysisNextActions } from '../ui/chart/ChartAnalysisNextActions';

function view() {
    return (
        <ChartAnalysisNextActions
            symbol="AAPL"
            overallHref="/AAPL/overall"
            askAiLink={null}
            alert={null}
            questionChips={null}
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
            <ChartAnalysisNextActions
                symbol="AAPL"
                overallHref={null}
                askAiLink={null}
                alert={null}
                questionChips={null}
            />
        );
        expect(screen.queryByRole('link')).toBeNull();
    });
});

describe('ChartAnalysisNextActions 화면 이동 클릭', () => {
    beforeEach(() => {
        trackPathClick.mockReset();
        clearOverallAnalysisRequest();
    });

    it('"종합 분석 보기"를 누르면 그 종목의 분석 요청을 남긴다', () => {
        render(view());
        expect(hasOverallAnalysisRequest('AAPL')).toBe(false);

        fireEvent.click(
            screen.getByRole('link', {
                name: koMessage('views.symbol.SymbolPageClient.overallCta'),
            })
        );

        expect(hasOverallAnalysisRequest('AAPL')).toBe(true);
    });

    it.each([{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }])(
        '새 탭으로 여는 클릭(%o)은 요청을 남기지 않는다',
        modifier => {
            render(view());
            fireEvent.click(
                screen.getByRole('link', {
                    name: koMessage('views.symbol.SymbolPageClient.overallCta'),
                }),
                modifier
            );
            expect(hasOverallAnalysisRequest('AAPL')).toBe(false);
        }
    );

    it('"종합 분석 보기"는 chart_overall, 감싼 AI 링크는 symbol_ai로 센다', () => {
        render(
            <ChartAnalysisNextActions
                symbol="AAPL"
                overallHref="/AAPL/overall"
                askAiLink={<a href="https://ai.siglens.io/?q=x">AI</a>}
                alert={null}
                questionChips={null}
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

describe('ChartAnalysisNextActions 알림 버튼과 질문 칩', () => {
    beforeEach(() => {
        trackPathClick.mockReset();
    });

    const alertCta = () =>
        screen.queryByRole('button', {
            name: koMessage('features.mail-alert.chartAlertCta'),
        });

    function withLevels(
        levels: ComponentProps<typeof ChartAlertLevelsProvider>['value'],
        alert: ComponentProps<typeof ChartAnalysisNextActions>['alert']
    ) {
        renderWithIntl(
            <QueryClientProvider client={new QueryClient()}>
                <ChartAlertLevelsProvider value={levels}>
                    <ChartAnalysisNextActions
                        symbol="AAPL"
                        overallHref="/AAPL/overall"
                        askAiLink={null}
                        alert={alert}
                        questionChips={
                            <a href="https://ai.siglens.io/?q=c">칩</a>
                        }
                    />
                </ChartAlertLevelsProvider>
            </QueryClientProvider>
        );
    }

    it('주식에서 보이는 가격대가 있으면 테두리 버튼이 나오고, 채움은 여전히 종합 분석 하나다', () => {
        withLevels([{ kind: 'support', price: 170 }], {
            symbol: 'AAPL',
            market: 'us',
        });

        expect(alertCta()).not.toBeNull();
        expect(alertCta()?.className).not.toContain('bg-primary-600');
        const filled = screen
            .getAllByRole('link')
            .concat(screen.getAllByRole('button'))
            .filter(node => node.className.includes('bg-primary-600'));
        expect(filled).toHaveLength(1);
    });

    it('고를 가격대가 없으면(전부 가려짐·로딩) 버튼이 없다', () => {
        withLevels([], { symbol: 'AAPL', market: 'us' });

        expect(alertCta()).toBeNull();
    });

    it('알림을 걸 수 없는 자산(코인 등)이면 가격대가 있어도 버튼이 없다', () => {
        withLevels([{ kind: 'support', price: 170 }], null);

        expect(alertCta()).toBeNull();
    });

    it('알림 패널은 칩 앞에 있어 열려도 칩만 아래로 밀린다', () => {
        withLevels([{ kind: 'support', price: 170 }], {
            symbol: 'AAPL',
            market: 'us',
        });
        const chip = screen.getByRole('link', { name: '칩' });

        expect(
            (alertCta() as HTMLElement).compareDocumentPosition(chip) &
                Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();
    });

    it('질문 칩 클릭은 chip_ai로 센다', () => {
        withLevels([], null);

        fireEvent.click(screen.getByRole('link', { name: '칩' }));

        expect(trackPathClick.mock.calls.map(([path]) => path)).toEqual([
            'chip_ai',
        ]);
    });
});
