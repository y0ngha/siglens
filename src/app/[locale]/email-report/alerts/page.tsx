import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { loadMailAlertManageView } from '@/entities/mail-alert/server/loadMailAlertManageView';
import { resolveLocale } from '@/shared/i18n/locales';
import { enterLocale } from '@/shared/lib/enterLocale';
import { localeCanonical, localePageSocial } from '@/shared/lib/seoAlternates';
import { MailAlertsBody } from '../_components/MailAlertsBody';
import { MailAlertsSection } from '../_components/MailAlertsSection';
import { MAIL_ALERTS_PATH } from '../_lib/mailAlertPaths';
import { readAlertLink } from '../_lib/readAlertLink';

// 세션·쿠키·서명 링크로 소유자를 정하는 개인 화면이라 요청마다 렌더한다(ISR 대상이 아니다).
export const dynamic = 'force-dynamic';

/** 개인 설정 화면 — 색인하지 않고 사이트맵에도 넣지 않는다(회원 메일 설정과 같은 취급). */
export async function generateMetadata({
    params,
}: {
    readonly params: Promise<{ locale: string }>;
}): Promise<Metadata> {
    const { locale: rawLocale } = await params;
    const locale = resolveLocale(rawLocale);
    const t = await getTranslations({
        locale,
        namespace: 'app.email-report.alerts',
    });
    const title = t('page.title');
    const description = t('page.description');
    return {
        title,
        description,
        alternates: { canonical: localeCanonical(locale, MAIL_ALERTS_PATH) },
        ...localePageSocial(locale, MAIL_ALERTS_PATH, { title, description }),
        robots: { index: false, follow: false },
    };
}

/**
 * 메일 설정의 "알림" 구역만 있는 페이지 — 알림 메일 속 설정 링크와 비회원이 여는 곳이다. 회원의 `/email-report`와
 * 같은 구역 껍데기·같은 본문 부품을 쓴다. 소유자는 메일 속 서명 링크(`?s=&sig=`) → 세션(회원) → 같은 브라우저의 쿠키
 * 순으로 서버가 정한다. 알아보지 못하면 "메일 속 링크로 열어 주세요" 안내만 나온다.
 */
export default async function MailAlertsPage({
    params,
    searchParams,
}: {
    readonly params: Promise<{ locale: string }>;
    readonly searchParams: Promise<{
        s?: string | string[];
        sig?: string | string[];
    }>;
}) {
    const { locale: rawLocale } = await params;
    enterLocale(rawLocale);
    const link = readAlertLink(await searchParams);
    const [t, load] = await Promise.all([
        getTranslations('app.email-report.alerts'),
        loadMailAlertManageView(link),
    ]);
    return (
        <main className="min-h-[calc(100dvh-var(--header-h))] bg-secondary-950 px-4 py-12">
            <div className="mx-auto w-full max-w-2xl space-y-6">
                <h1 className="text-2xl font-semibold text-secondary-50">
                    {t('page.title')}
                </h1>
                <MailAlertsSection>
                    <MailAlertsBody
                        load={load}
                        link={link}
                        locale={resolveLocale(rawLocale)}
                        surface="alerts"
                    />
                </MailAlertsSection>
            </div>
        </main>
    );
}
