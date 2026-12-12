import { getTranslations } from 'next-intl/server';
import { marketDailyMarketHubPath } from '@/entities/market-article/lib/articlePaths';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import { LINK_ACTION } from '@/shared/lib/buttonStyles';
import { READING_COLUMN_CLASSES } from '@/shared/lib/readingColumnStyles';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';

/**
 * 글을 읽지 못한 렌더(DB 오류, 마이그레이션 전, 오프라인 빌드)의 안내. 404도 500도 아니다 — 글이 있는 날짜일 수 있어
 * 404로 굳히지 않는다. 라우트가 이 렌더의 revalidate를 짧게 낮추고 noindex를 건다. 한 문장과 목록으로 가는 링크 하나로 끝난다(`UX.md#UX-4`).
 */
export async function MarketArticleUnavailablePage() {
    const t = await getTranslations({
        locale: DEFAULT_LOCALE,
        namespace: 'views.market-daily',
    });
    return (
        <main className="page-container flex flex-1 flex-col pt-8 pb-24 sm:pt-12">
            <div lang="ko" className={READING_COLUMN_CLASSES}>
                <h1 className="text-2xl font-bold tracking-tight text-balance text-secondary-50 sm:text-3xl">
                    {t('hubTitle')}
                </h1>
                <p className="mt-4 text-sm text-secondary-300">
                    {t('unavailable')}
                </p>
                <Link
                    href={marketDailyMarketHubPath('us')}
                    prefetch={false}
                    className={LINK_ACTION}
                >
                    {t('unavailableLink')} <span aria-hidden="true">→</span>
                </Link>
            </div>
        </main>
    );
}
