'use client';

import { useTranslations } from 'next-intl';
import { useAuthReturnHref } from '@/shared/hooks/useAuthReturnHref';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';

const LINK_CLASS =
    'text-primary-400 underline underline-offset-2 hover:text-primary-300 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none';

interface MailAlertSuccessProps {
    readonly maskedEmail: string;
    /**
     * 완료 문구 아래의 다음 길. `signup`은 비회원 신청 직후의 가입 제안이다(메일에는 홍보를 싣지 않는다, 가입 제안은 이
     * 화면에만). `login`은 확인한 주소가 회원 계정에 연결돼 있어 로그인해야 받을 항목을 고칠 수 있을 때다. 회원·같은
     * 브라우저처럼 코드 없이 받은 경우는 `none`이다.
     */
    readonly offer: 'signup' | 'login' | 'none';
}

/** 신청 완료. 알림 영역(`role="status"`)이라 나타나면 읽힌다. */
export function MailAlertSuccess({
    maskedEmail,
    offer,
}: MailAlertSuccessProps) {
    const t = useTranslations('features.mail-alert');
    const signupHref = useAuthReturnHref('/signup');
    const loginHref = useAuthReturnHref('/login');
    return (
        <div role="status" className="space-y-3 text-sm text-secondary-200">
            <p>{t('successGuest', { email: maskedEmail })}</p>
            {offer === 'signup' && (
                <p className="text-secondary-400">
                    {t('successSignup')}{' '}
                    <Link href={signupHref} className={LINK_CLASS}>
                        {t('signupLink')}
                    </Link>
                </p>
            )}
            {offer === 'login' && (
                <p className="text-secondary-400">
                    {t('successLogin')}{' '}
                    <Link href={loginHref} className={LINK_CLASS}>
                        {t('loginLink')}
                    </Link>
                </p>
            )}
            <Link
                href="/email-report/alerts"
                prefetch={false}
                className={LINK_CLASS}
            >
                {t('manage')}
            </Link>
        </div>
    );
}
