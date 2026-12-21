import { Suspense } from 'react';
import { getCurrentUser } from '@/entities/auth/server/getCurrentUser';
import { EmailReportSettingsHeading } from '@/features/email-report-settings/ui/EmailReportSettingsHeading';
import { EmailReportSettingsSection } from '@/features/email-report-settings/ui/EmailReportSettingsSection';
import type { Locale } from '@/shared/i18n/locales';
import { cn } from '@/shared/lib/cn';
import { PLACEHOLDER_ON_INSET } from '@/shared/lib/surfaceStyles';
import { EmailReportGuestView } from './EmailReportGuestView';
import { EmailReportSections } from './EmailReportSections';
import {
    ReportPreviewLoader,
    ReportPreviewSkeleton,
} from './IncludedSymbolsNote';
import { MemberMailAlerts, MemberMailAlertsSkeleton } from './MemberMailAlerts';

/** 요청 로케일 — 알림 문구와 비회원 가입·로그인의 돌아올 경로를 같은 로케일로 만든다. */
export interface EmailReportGuardProps {
    readonly locale: Locale;
}

/**
 * 메일과 알림 화면의 세션 가드. 회원이면 두 구역(정기 리포트, 알림)을, 비회원이면 그 자리에서 샘플 메일과 가입
 * 안내(`EmailReportGuestView`)를 그린다 — 로그인으로 튕겨 내지 않아야 무엇을 받는지 보고 가입을 고를 수 있다.
 *
 * 이 경로는 프록시의 `AUTH_REQUIRED_PATHS`에 넣지 않는다: 그 목록은 앞부분 일치라 로그인 없이 열려야 하는
 * `/email-report/unsubscribe`·`/email-report/sample`까지 막는다. 쿠키를 읽으므로 페이지의 Suspense 안에서 그린다.
 * 대상 종목과 알림 목록은 회원 화면 안에서 각자의 Suspense로 따로 채워, DB 조회가 폼을 붙잡지 않는다.
 */
export async function EmailReportGuard({ locale }: EmailReportGuardProps) {
    const user = await getCurrentUser();
    if (!user) return <EmailReportGuestView locale={locale} />;
    return (
        <EmailReportSections
            form={<EmailReportSettingsSection />}
            preview={
                <Suspense fallback={<ReportPreviewSkeleton />}>
                    <ReportPreviewLoader />
                </Suspense>
            }
            alerts={
                <Suspense fallback={<MemberMailAlertsSkeleton />}>
                    <MemberMailAlerts locale={locale} />
                </Suspense>
            }
        />
    );
}

/**
 * `EmailReportGuard`가 세션을 읽는 동안의 페이지 골격. 회원 화면과 같은 구역·제목 줄에 자리 표시만 채운다 —
 * 대부분의 방문자인 회원에게 화면이 도착할 때 움직이지 않는다. 비회원은 이 골격이 안내 카드 하나로 바뀐다.
 */
export function EmailReportSkeleton() {
    return (
        <EmailReportSections
            form={<EmailReportSettingsSkeleton />}
            preview={<ReportPreviewSkeleton />}
            alerts={<MemberMailAlertsSkeleton />}
        />
    );
}

/**
 * 정기 리포트 구역의 폼 자리 표시. 제목 줄은 실제와 같은 것을 그려(구역의 `aria-labelledby`가 가리키는 제목이
 * 처음부터 있다) 폼으로 바뀔 때 움직이지 않는다.
 */
function EmailReportSettingsSkeleton() {
    return (
        <div className="space-y-5">
            <EmailReportSettingsHeading>
                <span
                    aria-hidden="true"
                    className={cn(
                        'inline-block h-6 w-11 animate-pulse rounded-full',
                        PLACEHOLDER_ON_INSET
                    )}
                />
            </EmailReportSettingsHeading>
            <div aria-hidden="true" className="animate-pulse space-y-3">
                <div className={cn('h-16 rounded-lg', PLACEHOLDER_ON_INSET)} />
                <div
                    className={cn(
                        'h-10 w-2/3 rounded-lg',
                        PLACEHOLDER_ON_INSET
                    )}
                />
            </div>
        </div>
    );
}
