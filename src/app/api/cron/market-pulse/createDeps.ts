import 'server-only';
import { runMarketIssueBrief } from '@y0ngha/siglens-core';
import { getTranslations } from 'next-intl/server';
import { DrizzleEconomicCalendarRepository } from '@/entities/economy/api/economicCalendarRepository';
import { DrizzleMacroSnapshotRepository } from '@/entities/macro-snapshot/api/macroSnapshotRepository';
import { DrizzleMarketArticleRepository } from '@/entities/market-article/api/marketArticleRepository';
import { redisBucketStore } from '@/entities/market-expectations/api/expectationBucketStore';
import { redisExpectationCache } from '@/entities/market-expectations/api/expectationCache';
import { redisHealthStore } from '@/entities/market-expectations/api/expectationHealthStore';
import { DrizzleExpectationRepository } from '@/entities/market-expectations/api/expectationRepository';
import { revalidateIssueOdds } from '@/entities/market-expectations/api/issueOddsStaticCache';
import { redisIssueOddsStore } from '@/entities/market-expectations/api/issueOddsStore';
import {
    liveAdapters,
    loadExpectations,
} from '@/entities/market-expectations/api/loadExpectations';
import { revalidateIfBucketChanged } from '@/entities/market-expectations/api/revalidateMarketExpectations';
import { DrizzleMarketIssueRepository } from '@/entities/market-issue/api/marketIssueRepository';
import {
    revalidateMarketIssue,
    revalidateMarketIssueList,
} from '@/entities/market-issue/api/marketIssueStaticCache';
import type { IssueLabelTranslator } from '@/entities/market-issue/lib/issueReactionLabels';
import { MARKET_ISSUE_ACTIVE_LIMIT } from '@/entities/market-issue/model';
import { ingestMarketNewsCategory } from '@/entities/market-news/api/ingestMarketNewsCategory';
import { markCronIngested } from '@/entities/market-news/api/marketNewsRefreshFlags';
import { CATEGORY_CONFIG } from '@/entities/market-news/lib/categoryConfig';
import { isIndexNowEnabled } from '@/shared/api/indexNow';
import { enqueueIndexNow } from '@/shared/api/indexNowQueue';
import { marketDataProviderFor } from '@/shared/api/market/getMarketDataProvider';
import { isMarketExpectationsEnabled } from '@/shared/api/marketExpectationsEnabled';
import {
    isMarketIssuesEnabled,
    isMarketIssuesKrEnabled,
} from '@/shared/api/marketIssuesEnabled';
import { isMarketPulseNewsEnabled } from '@/shared/api/marketPulseEnabled';
import { getYahooChartQuotes } from '@/shared/api/yahoo/yahooChartQuote';
import { isMarketReportEnabled } from '@/shared/config/marketArticle';
import { MARKET_ISSUE_WINDOW_ARTICLE_LIMIT } from '@/shared/config/marketIssues';
import { MS_PER_SECOND } from '@/shared/config/time';
import { getDatabaseClient } from '@/shared/db/client';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { notifyOperator } from '@/shared/email/operatorNotifier';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import { withConcurrencyLimit } from '@/shared/lib/withConcurrencyLimit';
import { createRedisNewsBudget } from './newsDailyBudget';
import { redisCloseWatchdogSlot } from './redisCloseWatchdogSlot';
import { redisExpectationsAlertSlot } from './redisExpectationsAlertSlot';
import { createRedisFailureTracker } from './redisFailureTracker';
import type { MarketPulseDeps, PulseQuote, PulseQuotes } from './types';

/** FMP `/quote`를 심볼마다 부르는 동시 수. 배치 엔드포인트는 플랜에 없다. */
const FMP_QUOTE_CONCURRENCY = 4;

async function fetchFmpQuotes(
    symbols: readonly string[]
): Promise<PulseQuotes> {
    const provider = marketDataProviderFor('us');
    const settled = await withConcurrencyLimit(
        symbols,
        FMP_QUOTE_CONCURRENCY,
        symbol => provider.getQuote(symbol)
    );
    return new Map(
        symbols.map((symbol, index): [string, PulseQuote | null] => {
            const result = settled[index];
            if (result?.status !== 'fulfilled') {
                console.warn(
                    '[market-pulse] fmp quote failed',
                    symbol,
                    redactDbErrorForLog(result?.reason)
                );
                return [symbol, null];
            }
            const quote = result.value;
            if (quote === null) return [symbol, null];
            return [
                symbol,
                {
                    price: quote.price,
                    changePct: Number.isFinite(quote.changesPercentage)
                        ? quote.changesPercentage
                        : null,
                    quoteAt:
                        quote.timestamp === undefined
                            ? null
                            : new Date(quote.timestamp * MS_PER_SECOND),
                },
            ];
        })
    );
}

async function fetchYahooQuotes(
    symbols: readonly string[]
): Promise<PulseQuotes> {
    const quotes = await getYahooChartQuotes(symbols);
    return new Map(
        symbols.map((symbol): [string, PulseQuote | null] => {
            const quote = quotes.get(symbol);
            if (quote === undefined || quote === null) return [symbol, null];
            return [
                symbol,
                {
                    price: quote.price,
                    changePct: quote.changePct,
                    quoteAt:
                        quote.timeIso === null ? null : new Date(quote.timeIso),
                },
            ];
        })
    );
}

/** 실제 의존성을 엮는다. 호출될 때마다 새로 만든다. */
export function createMarketPulseDeps(): MarketPulseDeps {
    const { db } = getDatabaseClient();
    const snapshots = new DrizzleMacroSnapshotRepository(db);
    const calendar = new DrizzleEconomicCalendarRepository(db);
    const issueRepo = new DrizzleMarketIssueRepository(db);
    const articleRepo = new DrizzleMarketArticleRepository(db);
    return {
        fetchFmpQuotes,
        fetchYahooQuotes,
        snapshots,
        ingestNews: (category, analyzeLimit) =>
            ingestMarketNewsCategory(category, {
                analyzeLimit,
                logLabel: 'market-pulse',
            }),
        isNewsEnabled: isMarketPulseNewsEnabled,
        newsBudget: createRedisNewsBudget(),
        markNewsIngested: category =>
            markCronIngested(CATEGORY_CONFIG[category].sentinel),
        failureTracker: createRedisFailureTracker(),
        notify: notifyOperator,
        closeWatchdog: {
            isEnabled: isMarketReportEnabled,
            hasCloseRow: async sessionDate =>
                (await articleRepo.findBySlug({
                    kind: 'close',
                    market: 'us',
                    slug: sessionDate,
                    locale: 'ko',
                })) !== null,
            ...redisCloseWatchdogSlot,
        },
        expectations: {
            isEnabled: isMarketExpectationsEnabled,
            load: (now, signal) =>
                loadExpectations(
                    liveAdapters,
                    redisExpectationCache,
                    now,
                    signal
                ),
            cache: redisExpectationCache,
            repo: new DrizzleExpectationRepository(db),
            health: redisHealthStore,
            bucketStore: redisBucketStore,
            revalidateIfBucketChanged: (previous, next) =>
                revalidateIfBucketChanged(previous, next),
            alertSlot: redisExpectationsAlertSlot,
            announcedSince: fromEt => calendar.listAnnouncedSince('US', fromEt),
            readMacroRange: (instrument, from, to) =>
                snapshots.readRange(instrument, from, to),
        },
        issueOdds: {
            listActive: async now =>
                (
                    await issueRepo.listActivePublic(
                        'us',
                        MARKET_ISSUE_ACTIVE_LIMIT,
                        now
                    )
                ).map(issue => ({
                    slug: issue.slug,
                    titleKo: issue.titleKo,
                    eventKey: issue.eventKey,
                    topic: issue.topic,
                    firstSeen: issue.firstSeen,
                    lastSeen: issue.lastSeen,
                })),
            readEventOdds: async () =>
                (await redisExpectationCache.readLatest('event_odds'))?.items ??
                null,
            store: redisIssueOddsStore,
            revalidate: revalidateIssueOdds,
        },
        issues: {
            isEnabled: isMarketIssuesEnabled,
            isKrEnabled: isMarketIssuesKrEnabled,
            repo: issueRepo,
            listWindowArticles: (market, since, until) =>
                issueRepo.listWindowArticles(
                    market === 'kr'
                        ? CATEGORY_CONFIG.kr.sentinel
                        : CATEGORY_CONFIG.general.sentinel,
                    since,
                    until,
                    MARKET_ISSUE_WINDOW_ARTICLE_LIMIT
                ),
            listCalendar: async (fromDate, toDate) => {
                const [us, kr] = await Promise.all([
                    calendar.listInRange(fromDate, toDate, 'US'),
                    calendar.listInRange(fromDate, toDate, 'KR'),
                ]);
                return [
                    ...us.map(row => ({
                        country: 'US' as const,
                        dateEt: row.date,
                        event: row.event,
                    })),
                    ...kr.map(row => ({
                        country: 'KR' as const,
                        dateEt: row.date,
                        event: row.event,
                    })),
                ];
            },
            readMacroRange: (instrument, from, to) =>
                snapshots.readRange(instrument, from, to),
            brief: {
                loadLabels: async () =>
                    (await getTranslations({
                        locale: DEFAULT_LOCALE,
                        namespace: 'entities.market-issue.labels',
                    })) as IssueLabelTranslator,
                run: (input, options) => runMarketIssueBrief(input, options),
                revalidateIssue: revalidateMarketIssue,
                revalidateList: revalidateMarketIssueList,
                // 운영 호스트에서만 제출한다(`isIndexNowEnabled`). 로컬·프리뷰는 대기열도 건드리지 않는다.
                enqueueIndexNow: (entries, now) =>
                    isIndexNowEnabled()
                        ? enqueueIndexNow(entries, now)
                        : Promise.resolve(0),
            },
        },
    };
}
