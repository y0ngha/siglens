// react-markdown은 ESM-only라 vitest의 기본 transform이 처리하지 못한다.
// MarkdownText를 단순 wrapper로 대체해 inline markdown 렌더 경로를 우회한다.
// vi.mock은 vitest가 import 위로 hoist하지만, 가독성을 위해 소스 코드에서도 모든 import보다 위에 둔다.
vi.mock('@/shared/ui/MarkdownText', () => ({
    MarkdownText: ({ children }: { children: ReactNode }) => (
        <span>{children}</span>
    ),
}));

import { render, screen } from '@testing-library/react';
import type { OverallAnalysisResponse } from '@y0ngha/siglens-core';
import type { ReactNode } from 'react';
import { koMessage } from '@/shared/test-utils/koMessage';
import { OverallView } from '@/widgets/overall/OverallView';

function makeResult(
    overrides: Partial<OverallAnalysisResponse> = {}
): OverallAnalysisResponse {
    return {
        headlineKo: '헤드라인',
        technicalBulletsKo: ['기술적 신호'],
        fundamentalBulletsKo: ['펀더멘털 신호'],
        newsBulletsKo: ['뉴스 신호'],
        optionsBulletsKo: ['감마 상승'],
        financialsBulletsKo: ['재무 신호'],
        integratedConclusionKo: '통합 결론 텍스트',
        scenarios: [],
        riskFactorsKo: [],
        ...overrides,
    };
}

describe('OverallView — 수급(investorFlowsBulletsKo) 섹션', () => {
    it('core가 수급 요약을 채웠으면 섹션으로 렌더한다', () => {
        render(
            <OverallView
                result={makeResult({
                    investorFlowsBulletsKo: ['기관은 순매수'],
                })}
                assetClass="equity"
                hasOptions
            />
        );
        expect(
            screen.getByRole('heading', {
                name: koMessage('widgets.overall.InvestorFlowsSummary.title'),
            })
        ).toBeInTheDocument();
        expect(screen.getByText('기관은 순매수')).toBeInTheDocument();
    });

    it('필드가 없는 옛 캐시 결과(미통합)는 섹션째 뺀다', () => {
        render(
            <OverallView result={makeResult()} assetClass="equity" hasOptions />
        );
        expect(
            screen.queryByRole('heading', {
                name: koMessage('widgets.overall.InvestorFlowsSummary.title'),
            })
        ).not.toBeInTheDocument();
    });

    it('빈 배열(데이터 없음)도 섹션째 뺀다', () => {
        render(
            <OverallView
                result={makeResult({ investorFlowsBulletsKo: [] })}
                assetClass="equity"
                hasOptions
            />
        );
        expect(
            screen.queryByRole('heading', {
                name: koMessage('widgets.overall.InvestorFlowsSummary.title'),
            })
        ).not.toBeInTheDocument();
    });
});

/**
 * 회귀 가드(SEO 감사 finding 2, 2026-08-18): 한국 개별주식은 assetClass가
 * 'equity'라 예전 `isEquity` 단독 게이트로는 옵션 시장이 없는데도
 * OptionsSummary 섹션 헤딩("옵션 시장")이 그대로 남았다. `hasOptions=false`가
 * 그 섹션 자체를 렌더에서 빼는지, 다른 equity 전용 섹션(펀더멘털·재무)은
 * 그대로 남아 있는지 pin한다.
 */
describe('OverallView — hasOptions gating (SEO 감사 finding 2)', () => {
    it('kr-equity(hasOptions=false)에서는 옵션 시장 섹션 헤딩을 렌더하지 않는다', () => {
        render(
            <OverallView
                result={makeResult()}
                assetClass="equity"
                hasOptions={false}
            />
        );
        expect(
            screen.queryByRole('heading', { name: '옵션 시장' })
        ).not.toBeInTheDocument();
    });

    it('kr-equity(hasOptions=false)여도 펀더멘털·재무 섹션은 그대로 렌더한다', () => {
        render(
            <OverallView
                result={makeResult()}
                assetClass="equity"
                hasOptions={false}
            />
        );
        expect(screen.getByText('펀더멘털 신호')).toBeInTheDocument();
        expect(screen.getByText('재무 신호')).toBeInTheDocument();
    });

    it('us-equity(hasOptions=true)에서는 옵션 시장 섹션 헤딩을 렌더한다', () => {
        render(
            <OverallView
                result={makeResult()}
                assetClass="equity"
                hasOptions={true}
            />
        );
        expect(
            screen.getByRole('heading', { name: '옵션 시장' })
        ).toBeInTheDocument();
    });

    it('crypto는 hasOptions=true여도 옵션 시장 섹션을 렌더하지 않는다', () => {
        render(
            <OverallView
                result={makeResult()}
                assetClass="crypto"
                hasOptions={true}
            />
        );
        expect(
            screen.queryByRole('heading', { name: '옵션 시장' })
        ).not.toBeInTheDocument();
    });
});

describe('OverallView — bullet sections', () => {
    it('renders each non-empty bullet section under its own labelled heading', () => {
        render(
            <OverallView
                result={makeResult({ riskFactorsKo: ['금리 리스크'] })}
                assetClass="equity"
                hasOptions={true}
            />
        );
        for (const [heading, bullet] of [
            ['기술적 분석 요약', '기술적 신호'],
            ['옵션 시장', '감마 상승'],
            ['펀더멘털 분석 요약', '펀더멘털 신호'],
            ['재무 분석', '재무 신호'],
            ['뉴스 분석 요약', '뉴스 신호'],
            ['위험 요인', '금리 리스크'],
        ] as const) {
            expect(
                screen.getByRole('region', { name: heading })
            ).toHaveTextContent(bullet);
        }
    });

    it('drops a section whose bullets are empty', () => {
        render(
            <OverallView
                result={makeResult({ optionsBulletsKo: [], riskFactorsKo: [] })}
                assetClass="equity"
                hasOptions={true}
            />
        );
        expect(
            screen.queryByRole('heading', { name: '옵션 시장' })
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole('heading', { name: '위험 요인' })
        ).not.toBeInTheDocument();
    });

    it('shows the OI stale badge only when optionsOiStale is true', () => {
        const { rerender } = render(
            <OverallView
                result={makeResult({ optionsOiStale: true })}
                assetClass="equity"
                hasOptions={true}
            />
        );
        expect(screen.getByText(/미결제약정 데이터 지연/)).toBeInTheDocument();

        rerender(
            <OverallView
                result={makeResult({ optionsOiStale: false })}
                assetClass="equity"
                hasOptions={true}
            />
        );
        expect(
            screen.queryByText(/미결제약정 데이터 지연/)
        ).not.toBeInTheDocument();
    });
});

describe('OverallView — 헤드라인 카드', () => {
    it('기본으로 헤드라인 카드("종합 요약")를 그린다(공유 패널)', () => {
        render(<OverallView result={makeResult()} hasOptions={true} />);
        expect(
            screen.getByRole('heading', {
                name: koMessage('widgets.overall.OverallSummary.99a89d'),
            })
        ).toBeInTheDocument();
    });

    it('showHeadline={false}면 헤드라인 카드를 빼고 나머지 섹션은 그린다(종합 탭은 요약 카드가 대신한다)', () => {
        render(
            <OverallView
                result={makeResult()}
                hasOptions={true}
                showHeadline={false}
            />
        );
        expect(
            screen.queryByRole('heading', {
                name: koMessage('widgets.overall.OverallSummary.99a89d'),
            })
        ).not.toBeInTheDocument();
        expect(
            screen.getByRole('heading', { name: '통합 결론' })
        ).toBeInTheDocument();
    });
});
