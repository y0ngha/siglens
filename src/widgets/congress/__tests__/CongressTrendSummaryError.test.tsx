// vi.mock → imports 순서 (TESTING.md#TE-1)
const { mockGetFmpMsg } = vi.hoisted(() => ({ mockGetFmpMsg: vi.fn() }));

vi.mock('@/shared/api/fmp/fmpUserMessage', () => ({
    getFmpUserFacingKey: vi.fn().mockReturnValue(null),
    // 컴포넌트가 실제로 부르는 건 이쪽이다(키를 번역해 문구로 만든다).
    translateFmpError: mockGetFmpMsg,
}));

import { render, screen, fireEvent } from '@testing-library/react';
import type { FallbackProps } from 'react-error-boundary';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { koMessage } from '@/shared/test-utils/koMessage';
import { CongressTrendSummaryError } from '../CongressTrendSummaryError';

// FallbackProps.error is typed `any`; helper keeps the test call sites readable.
const renderError = (error: unknown, reset = vi.fn()) =>
    render(
        <CongressTrendSummaryError
            {...({ error, resetErrorBoundary: reset } as FallbackProps)}
        />
    );

describe('CongressTrendSummaryError', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('shows the FMP user-facing message when one is available', () => {
        mockGetFmpMsg.mockReturnValue('FMP 사용량을 초과했어요');

        renderError(new Error('raw transport error'));

        expect(screen.getByRole('alert')).toHaveTextContent(
            'FMP 사용량을 초과했어요'
        );
    });

    it('falls back to error.message when no FMP message and error is an Error', () => {
        mockGetFmpMsg.mockReturnValue(null);

        renderError(new Error('상세 오류 메시지'));

        expect(screen.getByRole('alert')).toHaveTextContent('상세 오류 메시지');
    });

    it('falls back to the generic congress message for non-Error values', () => {
        // Congress generic fallback differs from financials:
        //   financials → '분석하는 중에 문제가 생겼어요.'
        //   congress   → '동향을 해석하는 중에 문제가 생겼어요.'
        mockGetFmpMsg.mockReturnValue(null);

        renderError('just a string');

        expect(screen.getByRole('alert')).toHaveTextContent(
            koMessage('widgets.congress.CongressTrendSummaryError.dafb12')
        );
    });

    it('invokes resetErrorBoundary when 다시 시도 is clicked', () => {
        mockGetFmpMsg.mockReturnValue('err');
        const reset = vi.fn();

        renderError(new Error('x'), reset);
        fireEvent.click(
            screen.getByRole('button', {
                name: koMessage('widgets.news.NewsAiSummary.0c767c'),
            })
        );

        expect(reset).toHaveBeenCalledTimes(1);
    });
});
