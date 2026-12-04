import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/entities/auth/server/getCurrentUser';
import { EmailReportSettingsHeading } from '@/features/email-report-settings/ui/EmailReportSettingsHeading';
import { EmailReportSettingsSection } from '@/features/email-report-settings/ui/EmailReportSettingsSection';
import type { Locale } from '@/shared/i18n/locales';
import { cn } from '@/shared/lib/cn';
import { PLACEHOLDER_ON_INSET } from '@/shared/lib/surfaceStyles';
import { localePathToLogin } from '../../_personal/localePathToLogin';
import { EMAIL_REPORT_PATH } from '../_lib/paths';

/** 요청 로케일 — 비회원을 같은 로케일의 로그인으로 보내는 데 쓴다. */
export interface EmailReportGuardProps {
    readonly locale: Locale;
}

/**
 * 수신 설정 폼의 회원 가드 — 비회원이면 로그인으로 보낸다. 이 경로는 프록시의
 * `AUTH_REQUIRED_PATHS`에 넣지 않는다: 그 목록은 앞부분 일치라 로그인 없이 열려야 하는
 * `/email-report/unsubscribe`·`/email-report/sample`까지 막는다. 쿠키를 읽으므로 페이지의
 * Suspense 안에서 그린다. 카드 껍데기는 페이지의 정적 셸에 있고 여기서는 제목 줄과 폼만 그린다 —
 * 대상 종목 조회가 폼을 붙잡지 않게.
 */
export async function EmailReportGuard({ locale }: EmailReportGuardProps) {
    const user = await getCurrentUser();
    if (!user) redirect(localePathToLogin(locale, EMAIL_REPORT_PATH));
    return <EmailReportSettingsSection />;
}

/**
 * `EmailReportGuard`가 세션을 읽는 동안 정기 리포트 구역을 채우는 fallback. 제목 줄은 실제와 같은 것을 그려(구역의
 * `aria-labelledby`가 가리키는 제목이 처음부터 있다) 폼으로 바뀔 때 움직이지 않는다.
 */
export function EmailReportSettingsSkeleton() {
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
