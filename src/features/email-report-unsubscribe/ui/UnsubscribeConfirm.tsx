'use client';

import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { BUTTON_OUTLINE, BUTTON_PRIMARY } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { ErrorAlert } from '@/shared/ui/ErrorAlert';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { SuccessNotice } from '@/shared/ui/SuccessNotice';
import { useUnsubscribeEmailReport } from '../hooks/useUnsubscribeEmailReport';
import {
    readUnsubscribeInput,
    resolveUnsubscribeErrorMessage,
} from '../lib/unsubscribeConfirmState';

// 처리 중에는 네이티브 `disabled` 대신 `aria-disabled`로 막는다 — 포커스를 쥔 버튼이
// disabled가 되면 포커스가 `<body>`로 떨어져, 실패 후 다시 시도하려면 처음부터 Tab해야 한다.
const CONFIRM_BUTTON = cn(
    BUTTON_PRIMARY,
    'h-11 w-full px-4 text-sm aria-disabled:cursor-not-allowed aria-disabled:bg-secondary-700 aria-disabled:text-secondary-500'
);
// 확인이 끝났거나 링크가 잘못됐을 때 남는 유일한 출구. 회원 가드가 로그인으로 보냈다가 돌려보낸다.
const SETTINGS_BUTTON = cn(BUTTON_OUTLINE, 'h-11 w-full px-4 text-sm');
const SETTINGS_PATH = '/email-report';

/**
 * 메일 수신거부 확인. 링크를 여는 것만으로는 끄지 않고 버튼을 눌러야 끈다 — 메일
 * 보안 스캐너가 링크를 미리 열어도 수신이 꺼지지 않게 한다.
 *
 * "아래 버튼을 누르면…" 안내는 버튼이 있는 확인 전 상태에만 둔다. 페이지 부제목으로 두었을 때는 버튼이 없는
 * 잘못된 링크 화면과 끝난 화면에도 남았다.
 *
 * 쿼리는 이 컴포넌트에서만 읽는다(`useSearchParams`) — 페이지는 정적으로 남는다.
 */
export function UnsubscribeConfirm() {
    const t = useTranslations('features.email-report-unsubscribe');
    const input = readUnsubscribeInput(useSearchParams());
    const mutation = useUnsubscribeEmailReport();
    const result = mutation.data;
    const done = result?.status === 'ok';

    if (input === null) {
        return (
            <div className="space-y-4">
                <ErrorAlert message={t('UnsubscribeConfirm.5b4a51')} />
                <Link href={SETTINGS_PATH} className={SETTINGS_BUTTON}>
                    {t('UnsubscribeConfirm.83a2ba')}
                </Link>
            </div>
        );
    }

    const errorMessage = resolveUnsubscribeErrorMessage(
        result,
        mutation.isError,
        t('UnsubscribeConfirm.24d0de')
    );

    const confirm = () => {
        if (mutation.isPending) return;
        mutation.mutate(input);
    };

    return (
        <div className="space-y-4">
            <SuccessNotice
                show={done}
                title={t('UnsubscribeConfirm.c13cc8')}
                messages={[t('UnsubscribeConfirm.036dda')]}
            />
            {done ? (
                <Link href={SETTINGS_PATH} className={SETTINGS_BUTTON}>
                    {t('UnsubscribeConfirm.83a2ba')}
                </Link>
            ) : (
                <>
                    <p className="text-sm text-secondary-300">
                        {t('UnsubscribeConfirm.intro')}
                    </p>
                    {errorMessage !== null ? (
                        <ErrorAlert message={errorMessage} />
                    ) : null}
                    <button
                        type="button"
                        className={CONFIRM_BUTTON}
                        aria-disabled={mutation.isPending || undefined}
                        onClick={confirm}
                    >
                        {mutation.isPending
                            ? t('UnsubscribeConfirm.24cd06')
                            : t('UnsubscribeConfirm.0fcf72')}
                    </button>
                </>
            )}
        </div>
    );
}
