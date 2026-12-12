import type { ReadySymbolAlertState } from './symbolAlertState';

/** 회원은 정기 리포트와 알림이 함께 있는 메일 설정, 비회원은 알림만 있는 설정 화면으로 간다. */
export const SYMBOL_ALERT_SETTINGS_PATH: Record<
    ReadySymbolAlertState['owner'],
    string
> = {
    member: '/email-report',
    guest: '/email-report/alerts',
};
