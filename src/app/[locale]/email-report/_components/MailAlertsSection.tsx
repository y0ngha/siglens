import { useTranslations } from 'next-intl';
import { useId, type ReactNode } from 'react';
import { cn } from '@/shared/lib/cn';
import { SURFACE_CARD } from '@/shared/lib/surfaceStyles';

interface MailAlertsSectionProps {
    /** 구역 본문 — 서버가 읽은 상태에 맞는 목록이나 안내(`MailAlertsBody`). */
    readonly children: ReactNode;
}

/**
 * 메일 설정의 "알림" 구역 껍데기: 제목과 한 줄 안내, 그 아래 본문. 회원의 `/email-report`와 메일 속 링크로 여는
 * `/email-report/alerts`가 같은 껍데기와 같은 본문 부품을 쓴다.
 */
export function MailAlertsSection({ children }: MailAlertsSectionProps) {
    const t = useTranslations('app.email-report.alerts');
    const headingId = useId();
    return (
        <section
            aria-labelledby={headingId}
            className={cn(SURFACE_CARD, 'space-y-4 p-6')}
        >
            <div>
                <h2
                    id={headingId}
                    className="text-lg font-semibold text-secondary-50"
                >
                    {t('heading')}
                </h2>
                <p className="mt-1 text-sm text-secondary-400">{t('intro')}</p>
            </div>
            {children}
        </section>
    );
}
