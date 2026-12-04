import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { REPORT_SETTINGS_HEADING_ID } from '../lib/reportSymbolsPreviewIds';

interface EmailReportSettingsHeadingProps {
    /** 제목 줄 오른쪽 자리 — 수신 스위치, 또는 조회 중의 자리 표시. */
    readonly children?: ReactNode;
}

/**
 * "정기 리포트" 구역의 제목 줄: 제목과 한 줄 설명, 오른쪽에 수신 스위치 자리. 페이지의 Suspense 폴백, 조회 중 골격,
 * 조회 실패, 폼이 모두 같은 제목 줄을 그려 단계가 바뀌어도 제목이 움직이지 않는다(DESIGN.md#DS-5).
 */
export function EmailReportSettingsHeading({
    children,
}: EmailReportSettingsHeadingProps) {
    const t = useTranslations('features.email-report-settings');
    return (
        <div className="flex items-start justify-between gap-4">
            <div>
                {/* `tabIndex={-1}`: 받기 버튼이나 스위치가 눌린 뒤 사라질 때 포커스를 이 제목으로 옮긴다(프로그램 포커스만). */}
                <h2
                    id={REPORT_SETTINGS_HEADING_ID}
                    tabIndex={-1}
                    className="rounded text-lg font-semibold text-secondary-50 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none"
                >
                    {t('EmailReportSettingsSection.heading')}
                </h2>
                <p className="mt-1 text-sm text-secondary-400">
                    {t('EmailReportSettingsSection.description')}
                </p>
            </div>
            {children !== undefined && (
                <div className="flex h-7 shrink-0 items-center">{children}</div>
            )}
        </div>
    );
}
