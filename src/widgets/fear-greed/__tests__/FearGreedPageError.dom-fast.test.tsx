import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { koMessage } from '@/shared/test-utils/koMessage';
import koMessages from '../../../../messages/ko.json';
import { FearGreedPageError } from '../FearGreedPageError';

/**
 * 컴포넌트는 이제 **키가 아니라 번역된 문구**를 렌더한다. 키 상수를 그대로
 * 단언하면 번역 배선이 빠져도 통과한다(예전에는 상수가 곧 문구였다).
 */
const FMP_BUSY_TEXT = koMessages.shared.api.fmpBusy;

describe('FearGreedPageError 컴포넌트는', () => {
    describe('에러 메시지 표시에서', () => {
        it('일반 오류에는 고정 한국어 안내를 표시한다', () => {
            const error = new Error('boom');
            render(
                <FearGreedPageError
                    error={error}
                    resetErrorBoundary={vi.fn()}
                />
            );
            expect(
                screen.getByText(
                    koMessage('widgets.fear-greed.FearGreedPageError.f929f0')
                )
            ).toBeInTheDocument();
        });

        it('FMP 요청이 끝내 실패하면 데이터 서버 안내 문구를 표시한다', () => {
            render(
                <FearGreedPageError
                    error={new Error('FMP API error: 429 Too Many Requests')}
                    resetErrorBoundary={vi.fn()}
                />
            );

            expect(screen.getByText(FMP_BUSY_TEXT)).toBeInTheDocument();
        });

        it('alert 역할을 가진다', () => {
            render(
                <FearGreedPageError
                    error={new Error('test')}
                    resetErrorBoundary={vi.fn()}
                />
            );
            expect(screen.getByRole('alert')).toBeInTheDocument();
        });
    });

    describe('다시 시도 버튼은', () => {
        it('클릭하면 resetErrorBoundary를 호출한다', async () => {
            const resetFn = vi.fn();
            render(
                <FearGreedPageError
                    error={new Error('test')}
                    resetErrorBoundary={resetFn}
                />
            );
            const user = userEvent.setup();
            await user.click(
                screen.getByRole('button', {
                    name: koMessage('widgets.news.NewsAiSummary.0c767c'),
                })
            );
            expect(resetFn).toHaveBeenCalledTimes(1);
        });

        // 회귀: `py-1.5 text-xs`만으로는 ~28px라 44px 탭 타깃 미달이었다.
        it('44px 탭 타깃(min-h-11)을 갖는다', () => {
            render(
                <FearGreedPageError
                    error={new Error('test')}
                    resetErrorBoundary={vi.fn()}
                />
            );
            expect(
                screen.getByRole('button', {
                    name: koMessage('widgets.news.NewsAiSummary.0c767c'),
                }).className
            ).toContain('min-h-11');
        });
    });
});
