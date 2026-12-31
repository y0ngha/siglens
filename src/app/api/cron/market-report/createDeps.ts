import 'server-only';
import {
    getMarketSummary,
    type MarketDataProvider,
} from '@y0ngha/siglens-core';
import { getTranslations } from 'next-intl/server';
import { readFreshCalendar } from '@/entities/economy/api/readFreshCalendar';
import { resolveIndicatorLabels } from '@/entities/economy/api/resolveIndicatorLabels';
import { getFreshTreasuryRates } from '@/entities/economy/api/treasuryRatesCache';
import {
    loadAfterHoursChangePct,
    loadPremarketQuotes,
} from '@/entities/extended-hours/server/loadPremarketQuotes';
import { DrizzleMacroSnapshotRepository } from '@/entities/macro-snapshot/api/macroSnapshotRepository';
import { DrizzleMarketArticleRepository } from '@/entities/market-article/api/marketArticleRepository';
import { revalidateMarketArticle } from '@/entities/market-article/api/marketArticleStaticCache';
import { marketDailyArticlePath } from '@/entities/market-article/lib/articlePaths';
import {
    buildArticleTitle,
    buildPreopenTitle,
    type ArticleTitleTranslator,
} from '@/entities/market-article/lib/buildArticleTitle';
import {
    loadEarningsOutcomes,
    type EarningsReactionReaders,
} from '@/entities/market-calendar/api/loadEarningsOutcomes';
import { loadNextSessionCalendar } from '@/entities/market-calendar/api/loadNextSessionCalendar';
import { openGapPctOnDate } from '@/entities/market-calendar/lib/earningsTiming';
import type { EarningsOutcomeRequest } from '@/entities/market-calendar/model';
import { liveExpectationsSource } from '@/entities/market-expectations/api/liveExpectationsSource';
import { assembleExpectationsDisplay } from '@/entities/market-expectations/lib/assembleExpectationsDisplay';
import { DrizzleMarketIssueRepository } from '@/entities/market-issue/api/marketIssueRepository';
import { ingestMarketNewsCategory } from '@/entities/market-news/api/ingestMarketNewsCategory';
import { readLatestMarketNewsDigest } from '@/entities/market-news/api/marketNewsDigestCooldown';
import { getMarketNewsList } from '@/entities/market-news/api/marketNewsRepository';
import { regenerateMarketNewsDigest } from '@/entities/market-news/api/regenerateMarketNewsDigest';
import { CATEGORY_CONFIG } from '@/entities/market-news/lib/categoryConfig';
import { readLatestMarketBriefing } from '@/entities/market-summary/api/latestMarketBriefing';
import { fetchFredSeries } from '@/shared/api/fred/fredClient';
import { isIndexNowEnabled } from '@/shared/api/indexNow';
import { enqueueIndexNow } from '@/shared/api/indexNowQueue';
import { marketDataProviderFor } from '@/shared/api/market/getMarketDataProvider';
import { isMarketIssuesEnabled } from '@/shared/api/marketIssuesEnabled';
import { fetchTreasuryGovCurve } from '@/shared/api/treasury/treasuryGovClient';
import { getYahooChartQuotes } from '@/shared/api/yahoo/yahooChartQuote';
import {
    getYahooMacroDailyCloses,
    getYahooMacroQuotes,
} from '@/shared/api/yahoo/yahooMacroSource';
import { RUSSELL_2000 } from '@/shared/config/dashboard-tickers';
import { US_DASHBOARD_SCOPE } from '@/shared/config/dashboardScope';
import { isContinuousFuture } from '@/shared/config/macroPulse';
import {
    isMarketPreopenEnabled,
    isMarketReportNarrativeEnabled,
} from '@/shared/config/marketArticle';
import { MS_PER_MINUTE } from '@/shared/config/time';
import { getDatabaseClient } from '@/shared/db/client';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { notifyOperator } from '@/shared/email/operatorNotifier';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import { addUtcIsoDays } from '@/shared/lib/isoDate';
import { readStockMoves, US_ARTICLE_STOCKS } from './articleStocks';
import { collectUsCloseSnapshot } from './collectUsCloseSnapshot';
import { collectUsPreopenSnapshot } from './collectUsPreopenSnapshot';
import type { DailyClose } from './confirmDayChange';
import { coreMarketWrapComposer } from './coreMarketWrapComposer';
import { listFedRemarkRows } from './fedRemarkRows';
import { dataOnlyComposer } from './marketWrapComposer';
import { loadPreviousTreasury } from './previousTreasury';
import { CROSS_KIND_LIMIT } from './publishMarketArticle';
import { regularChangeIfFresh } from './regularChange';
import type { MarketReportDeps } from './runMarketReport';
import { loadInflationLinked, toSnapshotTreasuryCurve } from './usRateExtras';
import { VOLATILITY_TERM_SERIES } from './volatilityTerm';

/** 일반 뉴스 적재 때 한 번에 AI로 보강할 기사 수(plan §3: `analyzeLimit: 8`). */
const INGEST_ANALYZE_LIMIT = 8;

/** 마감 뒤 다이제스트를 새로 만드는 호출의 상한. 넘기면 다이제스트 없이 쓴다 — 선택 재료가 글을 붙들면 안 된다. */
const DIGEST_REGENERATE_TIMEOUT_MS = MS_PER_MINUTE;

/** 발표일 시가 갭을 읽는 일봉 창(일). 연휴가 끼어도 발표일 직전 거래일 봉이 들어온다. */
const OPEN_GAP_LOOKBACK_DAYS = 7;

/** FMP 금(`GCUSD`)의 등락률과 견줄 Yahoo 금 선물. */
const YAHOO_GOLD_SYMBOL = 'GC=F';

/**
 * 당일 등락률을 검산할 직전 일봉. 연속 선물은 일봉이 실시간 가격보다 늦게 다음 월물로 넘어가므로 지금 가리키는 월물의
 * 일봉을 읽는다. 월물을 모르거나 읽기가 던지면 `null`(확인 못 함)이다.
 */
async function readPreviousClose(
    symbol: string,
    sessionDate: string
): Promise<DailyClose | null> {
    try {
        const dailySymbol = isContinuousFuture(symbol)
            ? (await getYahooMacroQuotes([symbol])).get(symbol)?.contractSymbol
            : symbol;
        if (!dailySymbol) return null;
        const daily = await getYahooMacroDailyCloses(dailySymbol);
        return daily?.rows.filter(row => row.date < sessionDate).at(-1) ?? null;
    } catch (error) {
        console.warn(
            `[market-report] previous close for ${symbol} unavailable:`,
            redactDbErrorForLog(error)
        );
        return null;
    }
}

/** 제목 번역자. 카탈로그 키 타입은 next-intl이 정하고 제목 함수는 같은 키 집합을 좁은 시그니처로 받는다. */
async function titleTranslator(): Promise<ArticleTitleTranslator> {
    const t = await getTranslations({
        locale: DEFAULT_LOCALE,
        namespace: 'entities.market-article.title',
    });
    return t as ArticleTitleTranslator;
}

/**
 * 실적 반응 시세 출처. 마감 글은 정규장 등락률(마감 뒤 시세만)과 마감 뒤 애프터마켓 시세의 시간외 등락률을, 장 시작 전 글은
 * 프리마켓 등락률을 읽는다. 어느 값이 반응인지는 발표 시점이 정한다(`loadEarningsOutcomes`). 시점 힌트가 비면 발표일 시가 갭을
 * 일봉에서 읽어 시점을 가린다. 확장 시세는 표시 전용이라 이 파일(가드가 허용한 조립 지점)에서만 꽂는다.
 */
function earningsReaders(
    provider: MarketDataProvider,
    request: EarningsOutcomeRequest
): EarningsReactionReaders {
    return {
        regularChangePct: async symbol =>
            regularChangeIfFresh(
                await provider.getQuote(symbol),
                request.closeAtMs
            ),
        extendedChangePct: async symbols => {
            if (request.mode === 'close')
                return loadAfterHoursChangePct(symbols, request.now);
            const quotes = await loadPremarketQuotes(symbols, request.now);
            return new Map(
                symbols.map(symbol => [
                    symbol,
                    quotes.get(symbol)?.changePct ?? null,
                ])
            );
        },
        openGapPct: async (symbol, date) =>
            openGapPctOnDate(
                await provider.getBars({
                    symbol,
                    timeframe: '1Day',
                    from: `${addUtcIsoDays(date, -OPEN_GAP_LOOKBACK_DAYS)}T00:00:00Z`,
                }),
                date
            ),
    };
}

/**
 * 실제 의존성을 엮는다. 호출될 때마다 새로 만든다(요청 사이에 상태를 공유하지 않는다).
 *
 * 작성기는 core `runMarketWrap`을 감싼 `coreMarketWrapComposer`다. 킬 스위치(`MARKET_REPORT_NARRATIVE_ENABLED`)가
 * 꺼져 있으면 LLM을 부르지 않는 `dataOnlyComposer`를 쓴다. 스위치는 만들 때(tick마다) 읽는다.
 * 세션 도중에 끄면 그 세션은 표만 있는 글(`data_only`, model null)로 닫히고, 그 행이 있으면 "이미 있음"으로 세므로 다시
 * 켜도 재시도하지 않는다.
 *
 * 크론은 20:20~22:55 UTC에 돈다. DeepSeek 피크(UTC 낮 시간대)를 벗어난 시간이라 별도 조정은 두지 않는다.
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
                loadPreviousTreasury: date =>
                    loadPreviousTreasury(repository, date),
                getOfficialQuotes: symbols =>
                    getYahooChartQuotes(symbols, input.now),
                readPreviousClose,
                readGoldDayChange: async () => {
                    const quotes = await getYahooChartQuotes(
                        [YAHOO_GOLD_SYMBOL],
                        input.now
                    );
                    return quotes.get(YAHOO_GOLD_SYMBOL)?.changePct ?? null;
                },
                getCalendar: anchorEt =>
                    readFreshCalendar(anchorEt, 'US', 'market-report'),
                resolveEventLabels: events =>
                    resolveIndicatorLabels(events, DEFAULT_LOCALE),
                loadNextSessionCalendar,
                readBriefing: () =>
                    readLatestMarketBriefing(US_DASHBOARD_SCOPE),
                readDigest: () =>
                    readLatestMarketNewsDigest('general', DEFAULT_LOCALE),
                regenerateDigest: () =>
                    regenerateMarketNewsDigest(
                        'general',
                        DEFAULT_LOCALE,
                        AbortSignal.timeout(DIGEST_REGENERATE_TIMEOUT_MS)
                    ),
                listGeneralNews: () =>
                    getMarketNewsList(CATEGORY_CONFIG.general.sentinel),
                listKrNews: () =>
                    getMarketNewsList(CATEGORY_CONFIG.kr.sentinel),
                listFedRemarks: listFedRemarkRows,
                readMacroNearest: (instrument, at, toleranceMin) =>
                    macroRepository.readNearest(instrument, at, toleranceMin),
                readExpectations: now =>
                    assembleExpectationsDisplay(liveExpectationsSource, now),
                readActiveIssues: now =>
                    isMarketIssuesEnabled()
                        ? new DrizzleMarketIssueRepository(db).listActivePublic(
                              'us',
                              undefined,
                              now
                          )
                        : Promise.resolve([]),
                readEarningsOutcomes: request =>
                    loadEarningsOutcomes(
                        request.slices,
                        request.mode,
                        earningsReaders(provider, request)
                    ),
                getTreasuryCurve: async () => {
                    const curve = await fetchTreasuryGovCurve(input.now);
                    return curve === null
                        ? null
                        : toSnapshotTreasuryCurve(curve);
                },
                loadInflationLinked: sessionDate =>
                    loadInflationLinked(sessionDate, fetchFredSeries),
                // 마켓 페이지 대형주. 마감 앞의 시세(그날 종가가 아님)는 빼고, 한 종목이 던지면 그 행만 빠진다.
                // 체결 시각을 모르면(null) 싣는다. 한국 쪽은 반대로 뺀다.
                getStockMoves: () =>
                    readStockMoves(
                        US_ARTICLE_STOCKS,
                        symbol => provider.getQuote(symbol),
                        quotedAtMs =>
                            quotedAtMs === null ||
                            quotedAtMs >= input.closeAtMs,
                        'market-report'
                    ),
                getVolatilityTerm: now =>
                    getYahooChartQuotes(
                        VOLATILITY_TERM_SERIES.map(({ symbol }) => symbol),
                        now
                    ),
            }),
        buildTitle: async snapshot =>
            buildArticleTitle(snapshot, await titleTranslator()),
        composer: isMarketReportNarrativeEnabled()
            ? coreMarketWrapComposer
            : dataOnlyComposer,
        revalidate: revalidateMarketArticle,
        // 운영 호스트에서만 제출한다(`isIndexNowEnabled`). 로컬·프리뷰는 대기열도 건드리지 않는다.
        enqueueIndexNow: (entries, now) =>
            isIndexNowEnabled()
                ? enqueueIndexNow(entries, now)
                : Promise.resolve(0),
        listRecentAcrossKinds: since =>
            repository.listRecentPublishedAcrossKinds(since, CROSS_KIND_LIMIT, {
                includeScheduled: true,
            }),
        notify: notifyOperator,
        // 장 시작 전 글은 스위치(`MARKET_PREOPEN_ENABLED`, 기본 꺼짐)가 켜졌을 때만 엮는다. 없으면 크론은 마감 글만 다룬다.
        preopen: isMarketPreopenEnabled()
            ? {
                  repository,
                  collect: input =>
                      collectUsPreopenSnapshot(input, {
                          ingestGeneralNews: () =>
                              ingestMarketNewsCategory('general', {
                                  analyzeLimit: INGEST_ANALYZE_LIMIT,
                                  logLabel: 'market-report',
                              }),
                          getFuturesQuotes: async (symbols, now) => {
                              const quotes = await getYahooChartQuotes(
                                  symbols,
                                  now
                              );
                              return new Map(
                                  symbols.map(symbol => [
                                      symbol,
                                      quotes.get(symbol) ?? null,
                                  ])
                              );
                          },
                          readPreviousClose,
                          getPremarketQuotes: loadPremarketQuotes,
                          getCalendar: anchorEt =>
                              readFreshCalendar(
                                  anchorEt,
                                  'US',
                                  'market-report'
                              ),
                          resolveEventLabels: events =>
                              resolveIndicatorLabels(events, DEFAULT_LOCALE),
                          loadScheduleCalendar: loadNextSessionCalendar,
                          listGeneralNews: () =>
                              getMarketNewsList(
                                  CATEGORY_CONFIG.general.sentinel
                              ),
                          listKrNews: () =>
                              getMarketNewsList(CATEGORY_CONFIG.kr.sentinel),
                          listFedRemarks: listFedRemarkRows,
                          readExpectations: now =>
                              assembleExpectationsDisplay(
                                  liveExpectationsSource,
                                  now
                              ),
                          readActiveIssues: now =>
                              isMarketIssuesEnabled()
                                  ? new DrizzleMarketIssueRepository(
                                        db
                                    ).listActivePublic('us', undefined, now)
                                  : Promise.resolve([]),
                          readEarningsOutcomes: request =>
                              loadEarningsOutcomes(
                                  request.slices,
                                  request.mode,
                                  earningsReaders(provider, request)
                              ),
                          findPreviousClose: async sessionDate => {
                              const previous =
                                  await repository.findPreviousPublished(
                                      sessionDate
                                  );
                              return previous === null
                                  ? null
                                  : {
                                        sessionDate: previous.slug,
                                        title: previous.title,
                                        path: marketDailyArticlePath(
                                            previous.slug
                                        ),
                                    };
                          },
                      }),
                  buildTitle: async snapshot =>
                      buildPreopenTitle(snapshot, await titleTranslator()),
                  revalidate: sessionDate =>
                      revalidateMarketArticle(sessionDate, 'preopen'),
              }
            : undefined,
    };
}
