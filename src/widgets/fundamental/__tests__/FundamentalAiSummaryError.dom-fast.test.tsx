import { render, screen, fireEvent } from '@testing-library/react';
import { koMessage } from '@/shared/test-utils/koMessage';
import koMessages from '../../../../messages/ko.json';
import { FundamentalAiSummaryError } from '../FundamentalAiSummaryError';

/**
 * 컴포넌트는 이제 **키가 아니라 번역된 문구**를 렌더한다. 키 상수를 그대로
 * 단언하면 번역 배선이 빠져도 통과한다(예전에는 상수가 곧 문구였다).
 */
const FMP_BUSY_TEXT = koMessages.shared.api.fmpBusy;

describe('FundamentalAiSummaryError 컴포넌트는', () => {
    describe('에러 메시지 표시에서', () => {
        it('Error 인스턴스의 메시지를 표시한다', () => {
            render(
                <FundamentalAiSummaryError
                    error={new Error('네트워크 오류')}
                    resetErrorBoundary={vi.fn()}
                />
            );

            expect(screen.getByRole('alert')).toHaveTextContent(
                '네트워크 오류'
            );
        });

        it('Error가 아닌 값에는 기본 메시지를 표시한다', () => {
            render(
                <FundamentalAiSummaryError
                    error="string error"
                    resetErrorBoundary={vi.fn()}
                />
            );

            expect(screen.getByRole('alert')).toHaveTextContent(
                koMessage('shared.ui.misc.analysisErrorDefault')
            );
        });

        it('FMP 요청이 끝내 실패하면 데이터 서버 안내 문구를 표시한다', () => {
            render(
                <FundamentalAiSummaryError
                    error={new Error('FMP profile 429')}
                    resetErrorBoundary={vi.fn()}
                />
            );

            expect(screen.getByRole('alert')).toHaveTextContent(FMP_BUSY_TEXT);
        });

        it('제목을 표시한다', () => {
            render(
                <FundamentalAiSummaryError
                    error={new Error('err')}
                    resetErrorBoundary={vi.fn()}
                />
            );

            expect(
                screen.getByRole('heading', { name: /AI 펀더멘털 분석/ })
            ).toBeInTheDocument();
        });
    });

    describe('다시 시도 버튼은', () => {
        it('클릭하면 resetErrorBoundary를 호출한다', () => {
            const handleRetry = vi.fn();
            render(
                <FundamentalAiSummaryError
                    error={new Error('err')}
                    resetErrorBoundary={handleRetry}
                />
            );

            fireEvent.click(screen.getByRole('button', { name: /다시 시도/ }));

            expect(handleRetry).toHaveBeenCalledTimes(1);
        });
    });
});
