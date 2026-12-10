import 'server-only';
import { getMarketSummary } from '@y0ngha/siglens-core';
import { getTranslations } from 'next-intl/server';
import { getCalendarFromDb } from '@/entities/economy/api/getCalendarFromDb';
import { resolveIndicatorLabels } from '@/entities/economy/api/resolveIndicatorLabels';
import { getFreshTreasuryRates } from '@/entities/economy/api/treasuryRatesCache';
import { DrizzleMacroSnapshotRepository } from '@/entities/macro-snapshot/api/macroSnapshotRepository';
import { DrizzleMarketArticleRepository } from '@/entities/market-article/api/marketArticleRepository';
import { revalidateMarketArticle } from '@/entities/market-article/api/marketArticleStaticCache';
import {
    buildArticleTitle,
    type ArticleTitleTranslator,
} from '@/entities/market-article/lib/buildArticleTitle';
import { loadNextSessionCalendar } from '@/entities/market-calendar/api/loadNextSessionCalendar';
import { ingestMarketNewsCategory } from '@/entities/market-news/api/ingestMarketNewsCategory';
import { readLatestMarketNewsDigest } from '@/entities/market-news/api/marketNewsDigestCooldown';
import { getMarketNewsList } from '@/entities/market-news/api/marketNewsRepository';
import { CATEGORY_CONFIG } from '@/entities/market-news/lib/categoryConfig';
import { readLatestMarketBriefing } from '@/entities/market-summary/api/latestMarketBriefing';
import { isIndexNowEnabled } from '@/shared/api/indexNow';
import { enqueueIndexNow } from '@/shared/api/indexNowQueue';
import { marketDataProviderFor } from '@/shared/api/market/getMarketDataProvider';
import { RUSSELL_2000 } from '@/shared/config/dashboard-tickers';
import { US_DASHBOARD_SCOPE } from '@/shared/config/dashboardScope';
import { getDatabaseClient } from '@/shared/db/client';
import { notifyOperator } from '@/shared/email/operatorNotifier';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import { collectUsCloseSnapshot } from './collectUsCloseSnapshot';
import { dataOnlyComposer } from './marketWrapComposer';
import type { MarketReportDeps } from './runMarketReport';

/** 일반 뉴스 적재 때 한 번에 AI로 보강할 기사 수(plan §3: `analyzeLimit: 8`). */
const INGEST_ANALYZE_LIMIT = 8;

/**
 * 실제 의존성을 엮는다. 호출될 때마다 새로 만든다(요청 사이에 상태를 공유하지 않는다).
 *
 * 작성기는 S4에서 표만 내는 `dataOnlyComposer`다. S5가 core `runMarketWrap`을 감싼 작성기로 이 한 줄을 바꾼다.
 */
export function createMarketReportDeps(): MarketReportDeps {
    const { db } = getDatabaseClient();
    const repository = new DrizzleMarketArticleRepository(db);
    const macroRepository = new DrizzleMacroSnapshotRepository(db);
    const provider = marketDataProviderFor('us');
    return {
        repository,
        collect: input =>
            collectUsCloseSnapshot(input, {
                ingestGeneralNews: () =>
                    ingestMarketNewsCategory('general', {
                        analyzeLimit: INGEST_ANALYZE_LIMIT,
                        logLabel: 'market-report',
                    }),
                getMarketSummary: () =>
                    getMarketSummary(
                        provider,
                        [...US_DASHBOARD_SCOPE.indices, RUSSELL_2000],
                        [...US_DASHBOARD_SCOPE.sectorEtfs]
                    ),
                getQuote: symbol => provider.getQuote(symbol),
                getTreasury: () => getFreshTreasuryRates(input.now),
                loadPreviousTreasury: async sessionDate =>
                    (await repository.findPreviousPublished(sessionDate))?.data
                        .treasury ?? null,
                getCalendar: anchorEt =>
                    getCalendarFromDb(anchorEt, 'US', DEFAULT_LOCALE),
                resolveEventLabels: events =>
                    resolveIndicatorLabels(events, DEFAULT_LOCALE),
                loadNextSessionCalendar,
                readBriefing: () =>
                    readLatestMarketBriefing(US_DASHBOARD_SCOPE),
                readDigest: () =>
                    readLatestMarketNewsDigest('general', DEFAULT_LOCALE),
                listGeneralNews: () =>
                    getMarketNewsList(CATEGORY_CONFIG.general.sentinel),
                readMacroNearest: (instrument, at, toleranceMin) =>
                    macroRepository.readNearest(instrument, at, toleranceMin),
            }),
        buildTitle: async snapshot => {
            const t = await getTranslations({
                locale: DEFAULT_LOCALE,
                namespace: 'entities.market-article.title',
            });
            // next-intl의 키 타입은 카탈로그에서 오고, 제목 함수는 같은 키 집합을 좁은 시그니처로 받는다.
            return buildArticleTitle(snapshot, t as ArticleTitleTranslator);
        },
        composer: dataOnlyComposer,
        revalidate: revalidateMarketArticle,
        // 운영 호스트에서만 제출한다(`isIndexNowEnabled`). 로컬·프리뷰는 대기열도 건드리지 않는다.
        enqueueIndexNow: (entries, now) =>
            isIndexNowEnabled()
                ? enqueueIndexNow(entries, now)
                : Promise.resolve(0),
        notify: notifyOperator,
    };
}
