import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { getCurrentUser } from '@/entities/auth/server/getCurrentUser';
import {
    EMAIL_REPORT_MAX_EXCLUDED_SYMBOLS,
    EMAIL_REPORT_MAX_SYMBOLS,
} from '@/entities/email-report/lib/emailReportConstants';
import { REPORT_SYMBOLS_HEADING_ID } from '@/features/email-report-settings/lib/reportSymbolsPreviewIds';
import { ReportSymbolsPreview } from '@/features/email-report-settings/ui/ReportSymbolsPreview';
import { LINK_ACTION } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { PLACEHOLDER_ON_INSET } from '@/shared/lib/surfaceStyles';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { loadReportPreview } from '../_lib/loadReportPreview';

/**
 * 수신 대상 미리보기. 폼과 별개의 Suspense 안에서 읽어, DB가 느려도 폼이 먼저 뜬다.
 * 세션은 `getCurrentUser`(React `cache`)가 요청당 한 번만 읽는다. 비회원은 종목을 읽지 않는다
 * (같은 요청의 `EmailReportGuard`가 회원에게만 이 구역을 그린다).
 */
export async function ReportPreviewLoader() {
    const user = await getCurrentUser();
    return (
        <ReportSymbolsPreview
            preview={user ? await loadReportPreview(user.id) : null}
            detailLimit={EMAIL_REPORT_MAX_SYMBOLS}
            excludedLimit={EMAIL_REPORT_MAX_EXCLUDED_SYMBOLS}
        />
    );
}

/** `ReportPreviewLoader`가 읽는 동안의 자리 표시. 회원 화면과 페이지 골격이 함께 쓴다. */
export function ReportPreviewSkeleton() {
    return (
        <div aria-hidden="true" className="animate-pulse space-y-4">
            <div className={cn('h-5 w-3/4 rounded', PLACEHOLDER_ON_INSET)} />
            <div className={cn('h-11 rounded-lg', PLACEHOLDER_ON_INSET)} />
            <div className={cn('h-11 rounded-lg', PLACEHOLDER_ON_INSET)} />
        </div>
    );
}

interface IncludedSymbolsNoteProps {
    /**
     * 대상 목록 자리. 회원 화면은 `ReportPreviewLoader`를 Suspense로 감싸 넘기고, 세션을 읽기 전의 페이지 골격은
     * `ReportPreviewSkeleton`만 넘긴다 — 골격 안에서 로더를 돌리면 같은 요청에 대상 종목을 두 번 읽는다.
     */
    readonly preview: ReactNode;
}

/**
 * 정기 리포트 구역 안의 "리포트에 담기는 종목": 현재 대상 목록(상세 스위치, 빼기)과 관리 화면 링크. 리포트 종목은
 * 관심종목과 보유종목의 합이라 관리 화면 링크도 둘이다. 고르는 규칙은 문장으로 설명하지 않는다 — 줄마다 있는
 * "상세" 스위치가 결과를 보여 준다.
 */
export function IncludedSymbolsNote({ preview }: IncludedSymbolsNoteProps) {
    const t = useTranslations('app.email-report');
    return (
        <div className="space-y-3 border-t border-secondary-700 pt-5">
            <h3
                id={REPORT_SYMBOLS_HEADING_ID}
                className="text-sm font-semibold text-secondary-100"
            >
                {t('page.190fd1')}
            </h3>
            {preview}
            <p className="flex flex-wrap gap-x-5">
                <Link href="/watchlist" className={LINK_ACTION}>
                    {t('page.manageWatchlist')}{' '}
                    <span aria-hidden="true">→</span>
                </Link>
                <Link href="/portfolio" className={LINK_ACTION}>
                    {t('page.managePortfolio')}{' '}
                    <span aria-hidden="true">→</span>
                </Link>
            </p>
        </div>
    );
}
