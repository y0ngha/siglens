import type { EmailReportSettingsView } from '@/entities/email-report/model';
import type { SymbolMailAlertState } from '@/entities/mail-alert/model';

/**
 * ☆로 종목을 담은 회원에게 담기 토스트의 동작을 "메일로 받기"(이 종목의 알림 패널)로 바꿔 보일지.
 *
 * 정기 리포트도, 이 종목을 덮는 알림(이 종목의 추세·신호나 공포 탐욕, "보유종목과 관심종목 전체")도 없을 때만
 * 참이다. 이미 메일로 받고 있으면 평소대로 "관심종목 보기"를 둔다. 알림을 받을 수 없는 상태(`unavailable`)나
 * 회원이 아니면(`report === null`) 권하지 않는다. 이메일 인증 전 회원(`new`)은 권한다 — 패널이 인증부터 안내한다.
 */
export function shouldOfferMailAlert(
    report: EmailReportSettingsView | null,
    alert: SymbolMailAlertState
): boolean {
    if (report === null || report.enabled) return false;
    if (alert.status === 'unavailable') return false;
    if (alert.status === 'new') return true;
    return !(alert.signals || alert.fearGreed || alert.portfolio);
}
