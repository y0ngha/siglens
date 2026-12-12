'use client';

import { useTranslations } from 'next-intl';
import { BUTTON_OUTLINE, BUTTON_PRIMARY } from '@/shared/lib/buttonStyles';
import { cn } from '@/shared/lib/cn';
import { useMailAlertErrorText } from '../hooks/useMailAlertErrorText';
import { useMailAlertTopicChange } from '../hooks/useMailAlertTopicChange';
import type { MailAlertTopicRequest } from '../lib/topicRequest';
import { MailAlertSuccess } from './MailAlertSuccess';

interface AddPanelState {
    readonly status: 'member' | 'known';
    readonly maskedEmail: string;
}

interface MailAlertAddPanelProps {
    readonly topic: MailAlertTopicRequest;
    readonly state: AddPanelState;
    /** `known`일 때만 — 같은 브라우저의 주소 말고 다른 주소로 코드를 받으러 간다. */
    readonly onOtherEmail: () => void;
}

/**
 * 코드 없이 받는 두 경우. 회원(`member`)은 계정 주소로 한 번에 받고, 같은 브라우저에서 신청한 적이 있으면
 * (`known`) 그 주소로 이 항목만 더한다. 보유종목과 관심종목 전체 받기는 메일 설정 화면의 스위치로만 켠다.
 */
export function MailAlertAddPanel({
    topic,
    state,
    onOtherEmail,
}: MailAlertAddPanelProps) {
    const t = useTranslations('features.mail-alert');
    const errorText = useMailAlertErrorText();
    const { add } = useMailAlertTopicChange(topic);
    const result = add.data;

    if (result?.status === 'subscribed') {
        return (
            <MailAlertSuccess
                maskedEmail={result.maskedEmail}
                offerSignup={false}
            />
        );
    }
    return (
        <div className="space-y-3">
            <p className="text-sm text-secondary-200">
                {state.status === 'member'
                    ? t('member', { email: state.maskedEmail })
                    : t('known', { email: state.maskedEmail })}
            </p>
            <button
                type="button"
                aria-disabled={add.isPending}
                onClick={() => {
                    if (!add.isPending) add.mutate();
                }}
                className={cn(BUTTON_PRIMARY, 'h-11 w-full px-4 text-sm')}
            >
                {state.status === 'member' ? t('receive') : t('addThis')}
            </button>
            {state.status === 'known' && (
                <button
                    type="button"
                    onClick={onOtherEmail}
                    className={cn(BUTTON_OUTLINE, 'h-11 w-full px-4 text-sm')}
                >
                    {t('otherEmail')}
                </button>
            )}
            <p
                aria-live="polite"
                className="min-h-5 text-sm text-ui-danger-text"
            >
                {result === undefined ? null : errorText(result.status)}
            </p>
        </div>
    );
}
