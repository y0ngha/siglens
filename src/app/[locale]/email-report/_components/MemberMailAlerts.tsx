import { getCurrentUser } from '@/entities/auth/server/getCurrentUser';
import { loadMailAlertManageView } from '@/entities/mail-alert/server/loadMailAlertManageView';
import type { Locale } from '@/shared/i18n/locales';
import { cn } from '@/shared/lib/cn';
import { PLACEHOLDER_ON_INSET } from '@/shared/lib/surfaceStyles';
import { MailAlertsBody } from './MailAlertsBody';

interface MemberMailAlertsProps {
    /** 날짜·가격·종목 이름을 쓰는 로케일. */
    readonly locale: Locale;
}

/**
 * 회원 메일 설정 화면의 알림 구역 본문. 세션으로 소유자를 정해 읽는다(서명 링크 없음). 세션은 `getCurrentUser`
 * (React `cache`)가 요청당 한 번만 읽고, 비회원은 아무것도 읽지 않는다 — 같은 요청의 `EmailReportGuard`가 회원에게만
 * 이 구역을 그린다. 쿠키를 읽으므로 페이지의 Suspense 안에서 그린다.
 */
export async function MemberMailAlerts({ locale }: MemberMailAlertsProps) {
    const user = await getCurrentUser();
    if (user === null) return null;
    return (
        <MailAlertsBody
            load={await loadMailAlertManageView(undefined)}
            link={undefined}
            locale={locale}
            surface="settings"
        />
    );
}

/** `MemberMailAlerts`가 세션과 알림 목록을 읽는 동안의 자리 표시: 받는 주소 한 줄과 스위치 줄 둘. */
export function MemberMailAlertsSkeleton() {
    return (
        <div aria-hidden="true" className="animate-pulse space-y-4">
            <div className={cn('h-5 w-1/2 rounded', PLACEHOLDER_ON_INSET)} />
            <div className={cn('h-11 rounded-lg', PLACEHOLDER_ON_INSET)} />
            <div className={cn('h-11 rounded-lg', PLACEHOLDER_ON_INSET)} />
        </div>
    );
}
