import { useTranslations } from 'next-intl';
import { localePath, type Locale } from '@/shared/i18n/locales';
import { authNextQuery } from '@/shared/lib/auth/redirect';
import { BUTTON_OUTLINE, LINK_ACTION } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { SURFACE_CARD } from '@/shared/lib/surfaceStyles';
import { HEADING_SECTION } from '@/shared/lib/typographyStyles';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { MAIL_ALERTS_PATH } from '../_lib/mailAlertPaths';
import { EMAIL_REPORT_PATH, EMAIL_REPORT_SAMPLE_PATH } from '../_lib/paths';

const GUEST_HEADING_ID = 'email-report-guest-heading';

interface EmailReportGuestViewProps {
    /** 가입·로그인 뒤 돌아올 경로(`?next=`)를 같은 로케일로 만든다. */
    readonly locale: Locale;
}

/**
 * 비회원이 연 메일과 알림 화면. 로그인으로 튕겨 내지 않고 그 자리에서 무엇을 받는지 보여 준다.
 *
 * 정기 리포트는 회원에게만 보내므로 샘플 메일 링크와 가입 안내를 둔다. 가입은 테두리 버튼이다 — 이 화면에 온 사람이
 * 먼저 하려는 일은 어떤 메일인지 보는 것이고, 가입은 선택이다(UX.md#UX-3). 가입·로그인은 `?next=`로 이 화면에
 * 돌아온다. 알림은 비회원도 메일로 받는 길이 있어(메일 속 서명 링크·같은 브라우저의 쿠키) 그 설정 화면
 * (`/email-report/alerts`)으로 가는 링크를 따로 둔다.
 */
export function EmailReportGuestView({ locale }: EmailReportGuestViewProps) {
    const t = useTranslations('app.email-report');
    const authQuery = authNextQuery(localePath(locale, EMAIL_REPORT_PATH));
    return (
        <section
            aria-labelledby={GUEST_HEADING_ID}
            className={cn(SURFACE_CARD, 'space-y-4 p-6')}
        >
            <div className="space-y-2">
                <h2 id={GUEST_HEADING_ID} className={HEADING_SECTION}>
                    {t('guest.title')}
                </h2>
                <p className="text-sm leading-relaxed text-secondary-300">
                    {t('guest.body')}
                </p>
                <Link
                    href={EMAIL_REPORT_SAMPLE_PATH}
                    prefetch={false}
                    className={LINK_ACTION}
                >
                    {t('guest.sample')} <span aria-hidden="true">→</span>
                </Link>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <Link
                    href={`/signup${authQuery}`}
                    prefetch={false}
                    className={cn(BUTTON_OUTLINE, 'h-11 px-4 text-sm')}
                >
                    {t('guest.signup')}
                </Link>
                <Link
                    href={`/login${authQuery}`}
                    prefetch={false}
                    className={LINK_ACTION}
                >
                    {t('guest.login')}
                </Link>
            </div>
            {/* 링크는 문장과 다른 줄에 둔다. 문장 안의 44px 링크는 줄 높이를 벌린다. */}
            <div className="border-t border-secondary-700 pt-4 text-sm text-secondary-400">
                <p>{t('guest.alertsHint')}</p>
                <Link
                    href={MAIL_ALERTS_PATH}
                    prefetch={false}
                    className={LINK_ACTION}
                >
                    {t('guest.alertsLink')} <span aria-hidden="true">→</span>
                </Link>
            </div>
        </section>
    );
}
