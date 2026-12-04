'use client';

import { useTranslations } from 'next-intl';
import { cn } from '@/shared/lib/cn';
import { HEADING_SECTION } from '@/shared/lib/typographyStyles';

export interface AiSummaryErrorSectionProps {
    /** 경계가 잡은 오류. 메시지 추출에만 쓴다. */
    error: unknown;
    /** 재시도. 없으면 버튼을 그리지 않는다(재시도할 수단이 없는 서피스). */
    onRetry?: () => void;
    /**
     * 섹션 제목 (예: "AI 펀더멘털 분석").
     * `aria-labelledby` 연결에도 사용되므로 각 서피스가 고유한 값을 전달해야 한다.
     */
    heading: string;
    /**
     * `aria-labelledby`에 쓰이는 heading 요소의 id.
     * 각 서피스가 문서 내에서 유일한 값을 전달한다.
     */
    idPrefix: string;
    /**
     * error instanceof Error도 아니고 getErrorMessage도 null을 반환할 때
     * 보여줄 마지막 폴백 메시지.
     * 기본값: '분석하는 중에 문제가 생겼어요.'
     */
    fallbackMessage?: string;
    /**
     * 섹션에 추가할 className (예: 너비 제약이 필요한 뉴스 서피스).
     */
    className?: string;
    /**
     * 서피스별 에러 메시지 추출기. 전달하지 않으면 error.message → fallbackMessage로 폴백한다.
     * FMP 서피스(fundamental / financials / congress)는 getFmpUserFacingMessage를 주입하고,
     * FMP와 무관한 서피스(news 등)는 생략하여 기본 폴백을 사용한다.
     */
    getErrorMessage?: (error: unknown) => string | null;
}

/**
 * AI 분석 위젯(fundamental / financials / news / congress / options 등)이 공유하는 에러 셸.
 *
 * 단일 소스로 아래 세 가지 표준화를 보장한다:
 * - 메시지: getErrorMessage(주입 시) → error.message → fallbackMessage 우선순위.
 * - 에러 텍스트 색: `text-ui-danger-text` (danger-on-surface 토큰).
 * - 재시도 버튼: 44px 최소 탭 타깃 (`min-h-11 inline-flex items-center px-3 py-2`). `onRetry`가 없으면 생략.
 */
export function AiSummaryErrorSection({
    error,
    onRetry,
    heading,
    idPrefix,
    fallbackMessage,
    className,
    getErrorMessage,
}: AiSummaryErrorSectionProps) {
    const t = useTranslations('shared.ui');
    // 기본값을 파라미터 자리에 둘 수 없다 — 컴포넌트 본문 밖이라 훅이 아직 없다.
    const tError = useTranslations('shared.ui.analysisError');
    const resolvedFallback = fallbackMessage ?? tError('analysisFailed');
    const headingId = `${idPrefix}-error-heading`;

    const message =
        getErrorMessage?.(error) ??
        (error instanceof Error ? error.message : resolvedFallback);

    return (
        <section
            aria-labelledby={headingId}
            className={cn(
                'border-ui-danger/30 bg-secondary-800 rounded-lg border p-6',
                className
            )}
        >
            <h2 id={headingId} className={cn('mb-2', HEADING_SECTION)}>
                {heading}
            </h2>
            <p className="text-sm text-ui-danger-text" role="alert">
                {message}
            </p>
            {onRetry ? (
                <button
                    type="button"
                    onClick={onRetry}
                    className="mt-4 inline-flex min-h-11 items-center rounded bg-primary-600 px-3 py-2 text-xs text-white transition-colors hover:bg-primary-700 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:ring-offset-secondary-800 focus-visible:outline-none"
                >
                    {t('AiSummaryErrorSection.0c767c')}
                </button>
            ) : null}
        </section>
    );
}
