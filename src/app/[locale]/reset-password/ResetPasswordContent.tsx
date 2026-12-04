'use client';

import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { ResetPasswordForm } from '@/features/auth-password-reset/ui/ResetPasswordForm';
import { BUTTON_PRIMARY } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { LINK_ACCENT } from '@/shared/lib/linkStyles';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';

const FORGOT_PASSWORD_PATH = '/forgot-password';

/**
 * 재설정 링크의 `email`·`token`으로 새 비밀번호 폼을 그리고, 둘 중 하나라도 없으면 잘못된 링크
 * 안내를 띄운다. `useSearchParams`를 읽어 이 서브트리만 CSR로 떨구고 라우트는 정적으로 남는다 —
 * token은 원래 URL(클라이언트에 보이는) 값이라 클라이언트에서 읽어도 새로 노출되는 것은 없다.
 *
 * 잘못된 링크로 온 사람이 할 일은 링크를 다시 받는 것 하나라 그때는 "재설정 링크 다시 받기"가 주 버튼이다.
 * 링크가 맞으면 할 일은 새 비밀번호 저장이고, 다시 받기는 폼 아래 보조 링크로 남는다.
 */
export function ResetPasswordContent() {
    const tAuth = useTranslations('entities.auth.error');
    const t = useTranslations('app.reset-password');
    const params = useSearchParams();
    const email = params.get('email') ?? '';
    const token = params.get('token') ?? '';
    const ready = email.length > 0 && token.length > 0;
    if (!ready) {
        return (
            <div className="space-y-4">
                <div
                    role="alert"
                    className="rounded-lg border border-ui-danger/30 bg-ui-danger/5 p-3 text-sm text-ui-danger-text"
                >
                    {tAuth('invalidResetLink')}
                </div>
                <Link
                    href={FORGOT_PASSWORD_PATH}
                    className={cn(BUTTON_PRIMARY, 'h-11 w-full px-5 text-sm')}
                >
                    {t('page.requestNewLink')}
                </Link>
            </div>
        );
    }
    return (
        <>
            <ResetPasswordForm email={email} token={token} />
            <p className="mt-6 text-sm">
                <Link
                    href={FORGOT_PASSWORD_PATH}
                    className={cn(
                        LINK_ACCENT,
                        'inline-flex min-h-11 items-center'
                    )}
                >
                    {t('page.7ba818')}
                </Link>
            </p>
        </>
    );
}
