import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { buildExpectationsMetadata } from '@/app/[locale]/market/expectations/_lib/expectationsMetadata';
import { buildExpectationsSeo } from '@/app/[locale]/market/expectations/_lib/expectationsSeo';
import {
    hideUnlinkedGeopolitics,
    resolveEventIssueLinks,
} from '@/app/[locale]/market/expectations/_lib/resolveEventIssueLinks';
import { loadMarketExpectationsStatic } from '@/entities/market-expectations/api/loadMarketExpectations';
import { shortenRevalidateForRuntimeDegrade } from '@/shared/cache/buildDegradedRevalidate';
import { DEFAULT_LOCALE, resolveLocale } from '@/shared/i18n/locales';
import { enterLocale } from '@/shared/lib/enterLocale';
import { withMarketRssLink } from '@/shared/lib/withMarketRssLink';
import { JsonLd } from '@/shared/ui/JsonLd';
import {
    buildMarketExpectationsBreadcrumbJsonLd,
    buildMarketExpectationsJsonLd,
} from '@/views/market-expectations/lib/expectationsJsonLd';
import { MarketExpectationsPage } from '@/views/market-expectations/MarketExpectationsPage';

// 1h — 이 페이지가 읽는 데이터 캐시는 모두 1시간 이상이어야 한다(더 짧은 캐시를 하나라도 읽으면 페이지 주기가 그 값으로 내려간다):
// 화면 값(1h)·활성 이슈 목록(24h)·이슈별 이음(`loadIssueOddsLinksForExpectationsStatic`, 1h). 5%p 구간이 바뀐 tick이 `market-expectations` 태그로 먼저 무효화하므로 시간 기반은 상한선이다. 값이 저장소(Redis·DB)에서
// 오므로 리터럴이어야 ISR이 걸린다(src/app/CLAUDE.md#AP-1: import한 상수로 두면 조용히 무시된다).
export const revalidate = 3600;

interface ExpectationsRouteProps {
    readonly params: Promise<{ locale: string }>;
}

/** 값이 있을 때만 값 기반 제목·색인 판정을 쓴다. 읽지 못했거나 비었으면 noindex다. */
async function loadDisplay() {
    const load = await loadMarketExpectationsStatic();
    return load.status === 'found' ? load.value : null;
}

export async function generateMetadata({
    params,
}: ExpectationsRouteProps): Promise<Metadata> {
    const locale = resolveLocale((await params).locale);
    const display = await loadDisplay();
    const seo = await buildExpectationsSeo(display);
    const index = display?.indexable === true;
    // 시장 전용 RSS 발견 링크(`/rss/market.xml`)는 색인 대상 한국어 화면에만 건다.
    return withMarketRssLink(
        buildExpectationsMetadata({
            locale,
            title: seo.title,
            description: seo.description,
            index,
        }),
        locale,
        index
    );
}

/**
 * 시장 기대 — 읽기에 실패했거나 아직 수집 전이면 빈 화면으로 내리고 이 렌더의 재생성 주기를 짧게 건다(빈 화면이 1시간
 * 굳지 않게). 구조화 데이터는 메타데이터가 noindex를 거는 것과 같은 판정(`indexable`)이고 한국어 화면에만 낸다.
 */
export default async function MarketExpectationsRoute({
    params,
}: ExpectationsRouteProps) {
    const locale = enterLocale((await params).locale);
    const load = await loadMarketExpectationsStatic();
    if (load.status !== 'found') await shortenRevalidateForRuntimeDegrade();
    const display = load.status === 'found' ? load.value : null;
    const [seo, t, issueLinks] = await Promise.all([
        buildExpectationsSeo(display),
        getTranslations({
            locale: DEFAULT_LOCALE,
            namespace: 'views.market-expectations',
        }),
        resolveEventIssueLinks(display),
    ]);
    const withJsonLd =
        display !== null &&
        display.indexable &&
        display.asOf !== null &&
        locale === DEFAULT_LOCALE;
    return (
        <>
            {withJsonLd && (
                <>
                    <JsonLd
                        data={buildMarketExpectationsJsonLd({
                            name: seo.title,
                            description: seo.description,
                            dateModified: display.asOf,
                        })}
                    />
                    <JsonLd
                        data={buildMarketExpectationsBreadcrumbJsonLd(
                            t('title')
                        )}
                    />
                </>
            )}
            <MarketExpectationsPage
                locale={locale}
                display={hideUnlinkedGeopolitics(display, issueLinks)}
                issueLinks={issueLinks}
            />
        </>
    );
}
