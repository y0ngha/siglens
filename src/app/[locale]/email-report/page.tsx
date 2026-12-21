import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { resolveLocale } from '@/shared/i18n/locales';
import { enterLocale } from '@/shared/lib/enterLocale';
import { localeCanonical, localePageSocial } from '@/shared/lib/seoAlternates';
import {
    EmailReportGuard,
    EmailReportSkeleton,
} from './_components/EmailReportGuard';
import { EMAIL_REPORT_PATH } from './_lib/paths';

/** 개인 설정 페이지(비회원에게는 안내만 보인다) — 색인하지 않는다(포트폴리오·계정 설정과 같은 취급). */
export async function generateMetadata({
    params,
}: {
    readonly params: Promise<{ locale: string }>;
}): Promise<Metadata> {
    const { locale: rawLocale } = await params;
    const locale = resolveLocale(rawLocale);
    const tSeo = await getTranslations({ locale, namespace: 'shared.seo' });
    const title = tSeo('emailReport.title');
    const description = tSeo('emailReport.description');
    return {
        title,
        description,
        alternates: { canonical: localeCanonical(locale, EMAIL_REPORT_PATH) },
        ...localePageSocial(locale, EMAIL_REPORT_PATH, { title, description }),
        robots: { index: false, follow: false },
    };
}

/**
 * 메일과 알림 페이지. 회원에게는 두 구역이다: "정기 리포트"(수신 스위치, 요일, 시각, 리포트에 담기는 종목)와 "알림"
 * (종목·시장·신호 알림 스위치). 비회원에게는 샘플 메일과 가입 안내를 보인다. 제목은 세션과 무관해 먼저 그리고,
 * 세션 가드(`EmailReportGuard`)는 회원 화면과 같은 배치의 골격을 fallback으로 둔 Suspense 안에서 채운다. 알림 구역은
 * 공개 전에는 그리지 않는다.
 */
export default async function EmailReportPage({
    params,
}: {
    readonly params: Promise<{ locale: string }>;
}) {
    const t = await getTranslations('app.email-report');
    const { locale: rawLocale } = await params;
    const locale = enterLocale(rawLocale);
    return (
        <main className="min-h-[calc(100dvh-var(--header-h))] bg-secondary-950 px-4 py-12">
            <div className="mx-auto w-full max-w-2xl space-y-6">
                <h1 className="text-2xl font-semibold text-secondary-50">
                    {t('page.411c76')}
                </h1>
                <Suspense fallback={<EmailReportSkeleton />}>
                    <EmailReportGuard locale={locale} />
                </Suspense>
            </div>
        </main>
    );
}
