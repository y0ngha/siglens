import type { ReactNode } from 'react';
import { isMailAlertLaunched } from '@/entities/mail-alert/lib/mailAlertConstants';
import { REPORT_SETTINGS_HEADING_ID } from '@/features/email-report-settings/lib/reportSymbolsPreviewIds';
import { cn } from '@/shared/lib/cn';
import { SURFACE_CARD } from '@/shared/lib/surfaceStyles';
import { IncludedSymbolsNote } from './IncludedSymbolsNote';
import { MailAlertsSection } from './MailAlertsSection';

interface EmailReportSectionsProps {
    /** 정기 리포트 구역의 수신 설정 폼 자리. */
    readonly form: ReactNode;
    /** "리포트에 담기는 종목"의 대상 목록 자리. */
    readonly preview: ReactNode;
    /** 알림 구역 본문 자리. 알림 공개 전에는 구역째 그리지 않는다. */
    readonly alerts: ReactNode;
}

/**
 * 회원의 메일과 알림 화면 구역 배치: "정기 리포트"(수신 스위치, 요일, 시각, 리포트에 담기는 종목)와 "알림"(종목·시장·
 * 신호 알림 스위치).
 *
 * 세션 가드(`EmailReportGuard`)의 회원 화면과, 세션을 읽기 전의 페이지 골격(`EmailReportSkeleton`)이 같은 배치를 쓴다.
 * 자리만 실제 부품이냐 자리 표시냐가 다르다 — 골격과 실제의 구역·제목 줄이 같아야 회원 화면이 도착할 때 움직이지
 * 않는다(DESIGN.md#DS-5).
 */
export function EmailReportSections({
    form,
    preview,
    alerts,
}: EmailReportSectionsProps) {
    return (
        <>
            <section
                aria-labelledby={REPORT_SETTINGS_HEADING_ID}
                className={cn(SURFACE_CARD, 'space-y-6 p-6')}
            >
                {form}
                <IncludedSymbolsNote preview={preview} />
            </section>
            {isMailAlertLaunched() && (
                <MailAlertsSection>{alerts}</MailAlertsSection>
            )}
        </>
    );
}
