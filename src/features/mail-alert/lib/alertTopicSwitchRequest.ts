/**
 * @file 알림 항목 스위치 하나의 저장 요청과 그 결과 모양. 종목 화면의 패널과 메일 설정 화면의 목록이 같은 요청을 쓴다.
 */

import { addMailAlertTopicAction } from '@/entities/mail-alert/actions/addMailAlertTopicAction';
import { removeMailAlertTopicAction } from '@/entities/mail-alert/actions/removeMailAlertTopicAction';
import type {
    MailAlertLinkAuth,
    MailAlertTopic,
} from '@/entities/mail-alert/model';
import type { MailAlertErrorStatus } from '../hooks/useMailAlertErrorText';

/** 스위치 하나의 저장 결과. `stopped`는 마지막 받을 것을 꺼서 구독자 행이 지워졌다는 뜻이다. */
export type AlertTopicSwitchOutcome =
    | { readonly kind: 'saved' }
    | { readonly kind: 'stopped' }
    | { readonly kind: 'failed'; readonly status: MailAlertErrorStatus };

/**
 * 항목을 켜거나(코드 없이 더하기) 끈다. 끄는 쪽만 메일 속 서명 링크(`link`)를 받는다 — 링크의 권한은 지우는 것뿐이라
 * 켜는 요청에는 싣지 않는다. 이미 없는 항목을 끈 경우(`not_found`)는 목적이 이뤄진 것이라 저장으로 본다.
 */
export async function requestAlertTopicSwitch(
    topic: MailAlertTopic,
    next: boolean,
    link?: MailAlertLinkAuth
): Promise<AlertTopicSwitchOutcome> {
    if (next) {
        const added = await addMailAlertTopicAction(topic);
        return added.status === 'subscribed'
            ? { kind: 'saved' }
            : { kind: 'failed', status: added.status };
    }
    const removed = await removeMailAlertTopicAction(topic, link);
    switch (removed.status) {
        case 'ok':
        case 'not_found':
            return { kind: 'saved' };
        case 'subscriber_removed':
            return { kind: 'stopped' };
        case 'invalid':
        case 'unavailable':
            return { kind: 'failed', status: removed.status };
    }
}
