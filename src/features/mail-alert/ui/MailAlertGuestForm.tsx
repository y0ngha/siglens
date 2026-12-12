'use client';

import { useState } from 'react';
import { confirmMailAlertAction } from '@/entities/mail-alert/actions/confirmMailAlertAction';
import type { MailAlertConfirmState } from '@/entities/mail-alert/model';
import { useMailAlertCodeFlow } from '../hooks/useMailAlertCodeFlow';
import {
    requestFormFields,
    type MailAlertTopicRequest,
} from '../lib/topicRequest';
import { MailAlertCodeStep } from './MailAlertCodeStep';
import { MailAlertEmailStep } from './MailAlertEmailStep';
import { MailAlertSuccess } from './MailAlertSuccess';

const IDLE_CONFIRM: MailAlertConfirmState = { status: 'idle' };

interface MailAlertGuestFormProps {
    readonly topic: MailAlertTopicRequest;
    /** 이메일 인증 전 회원이면 계정 주소 — 입력 칸에 채워 고정한다. */
    readonly accountEmail: string | null;
    /**
     * 코드 확인이 끝나 이 항목을 받게 된 직후 한 번 불린다(가린 주소를 받는다). 주면 완료 문구 대신 호출자가 다음
     * 화면을 그린다 — 종목 알림 패널은 스위치 화면으로 넘어간다. 확인한 주소가 로그인하지 않은 회원 계정에 연결돼
     * 있으면(`signInToManage`) 이 화면에서는 고칠 수 없어 부르지 않고 로그인 안내가 있는 완료 문구를 보인다.
     */
    readonly onSubscribed?: (maskedEmail: string) => void;
}

/**
 * 코드로 주소를 확인하는 신청: 주소 입력 → 코드 입력 → 완료. 코드 단계에서 "이메일 바꾸기"를 누르면
 * 주소 입력으로 돌아가고, 새로 제출하면 다시 코드 단계가 된다(결과 상태는 훅이 들고 있고 이 컴포넌트는
 * 어느 단계를 보일지만 정한다).
 */
export function MailAlertGuestForm({
    topic,
    accountEmail,
    onSubscribed,
}: MailAlertGuestFormProps) {
    const [isEditingEmail, setIsEditingEmail] = useState(false);
    // 확인 액션의 결과가 돌아온 그 자리에서 알린다(effect로 한 박자 늦추지 않는다).
    const confirm = async (
        previous: MailAlertConfirmState,
        formData: FormData
    ): Promise<MailAlertConfirmState> => {
        const next = await confirmMailAlertAction(previous, formData);
        if (next.status === 'subscribed' && !next.signInToManage) {
            onSubscribed?.(next.maskedEmail);
        }
        return next;
    };
    // `confirm`을 받는 훅이라 그 선언 바로 뒤에 둔다.
    const flow = useMailAlertCodeFlow(confirm, IDLE_CONFIRM);

    if (
        flow.confirmState.status === 'subscribed' &&
        (onSubscribed === undefined || flow.confirmState.signInToManage)
    ) {
        return (
            <MailAlertSuccess
                maskedEmail={flow.confirmState.maskedEmail}
                offer={flow.confirmState.signInToManage ? 'login' : 'signup'}
            />
        );
    }
    if (flow.requestState.status === 'code_sent' && !isEditingEmail) {
        return (
            <MailAlertCodeStep
                hiddenFields={requestFormFields(topic)}
                email={flow.requestState.email}
                confirmAction={flow.confirmAction}
                isConfirming={flow.isConfirming}
                confirmState={flow.confirmState}
                confirmError={
                    // 호출자가 완료 화면을 맡은 경우(`onSubscribed`) 넘어가기 전 한 번은 완료 상태로 이 단계를 그린다.
                    flow.confirmState.status === 'idle' ||
                    flow.confirmState.status === 'subscribed'
                        ? null
                        : flow.confirmState.status
                }
                resendAction={flow.resendAction}
                resendState={flow.resendState}
                isResending={flow.isResending}
                resendRemainingSeconds={flow.resendRemainingSeconds}
                onChangeEmail={() => setIsEditingEmail(true)}
            />
        );
    }
    return (
        <MailAlertEmailStep
            action={flow.requestAction}
            isPending={flow.isRequesting}
            state={flow.requestState}
            defaultEmail={
                flow.requestState.status === 'code_sent'
                    ? flow.requestState.email
                    : (accountEmail ?? '')
            }
            emailLocked={accountEmail !== null}
            honeypotField={flow.honeypotField}
            onSubmit={() => setIsEditingEmail(false)}
        />
    );
}
