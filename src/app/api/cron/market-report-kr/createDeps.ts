import 'server-only';
import { getMarketSummary } from '@y0ngha/siglens-core';
import { getTranslations } from 'next-intl/server';
import { readFreshCalendar } from '@/entities/economy/api/readFreshCalendar';
import { resolveIndicatorLabels } from '@/entities/economy/api/resolveIndicatorLabels';
import {
    loadKrProvisionalEarnings,
    type KrProvisionalEarningsDeps,
    type KrProvisionalEarningsWindow,
} from '@/entities/kr-earnings/api/loadKrProvisionalEarnings';
import { DrizzleMarketArticleRepository } from '@/entities/market-article/api/marketArticleRepository';
import { revalidateMarketArticle } from '@/entities/market-article/api/marketArticleStaticCache';
import { marketDailyKrArticlePath } from '@/entities/market-article/lib/articlePaths';
import {
    buildKrCloseTitle,
    buildKrPreopenTitle,
    type ArticleTitleTranslator,
} from '@/entities/market-article/lib/buildArticleTitle';
import {
    KR_CLOSE_KO_SCOPE,
    type QuoteRow,
} from '@/entities/market-article/model';
import { DrizzleMarketIssueRepository } from '@/entities/market-issue/api/marketIssueRepository';
import { ingestMarketNewsCategory } from '@/entities/market-news/api/ingestMarketNewsCategory';
import { readLatestMarketNewsDigest } from '@/entities/market-news/api/marketNewsDigestCooldown';
import { getMarketNewsList } from '@/entities/market-news/api/marketNewsRepository';
import { CATEGORY_CONFIG } from '@/entities/market-news/lib/categoryConfig';
import type { MarketNewsRow } from '@/entities/market-news/model';
import { fetchKrOfficialIndexCloses } from '@/entities/market-summary/api/krOfficialIndexCloses';
import { readLatestMarketBriefing } from '@/entities/market-summary/api/latestMarketBriefing';
import {
    dartFatalReason,
    fetchDocumentZip,
    fetchFairDisclosureList,
    isDartEnabled,
    type DartRequestOptions,
} from '@/shared/api/dart/dartClient';
import {
    ECOS_KR_TREASURY_ITEM,
    fetchEcosMarketRate,
    isEcosEnabled,
} from '@/shared/api/ecos/ecosClient';
import { isIndexNowEnabled } from '@/shared/api/indexNow';
import { enqueueIndexNow } from '@/shared/api/indexNowQueue';
import { marketDataProviderFor } from '@/shared/api/market/getMarketDataProvider';
import { isMarketIssuesKrEnabled } from '@/shared/api/marketIssuesEnabled';
import {
    fetchNaverIndexInvestorFlow,
    fetchNaverKospi200Futures,
} from '@/shared/api/naver/naverIndexMarket';
import { getYahooPriceAt } from '@/shared/api/yahoo/yahooPriceAt';
import { KR_ARTICLE_SECTOR_ETFS } from '@/shared/config/dashboard-tickers-kr';
import { KR_DASHBOARD_SCOPE } from '@/shared/config/dashboardScope';
import { isMarketReportNarrativeEnabled } from '@/shared/config/marketArticle';
import { KR_INDEX_UNIVERSE_SNAPSHOT } from '@/shared/config/signalScanUniverse/krIndexUniverse.generated';
import { getDatabaseClient } from '@/shared/db/client';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { notifyOperator } from '@/shared/email/operatorNotifier';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import { kstDateKey } from '@/shared/lib/etTimeUtils';
import {
    KR_ARTICLE_STOCKS,
    readStockMoves,
} from '../market-report/articleStocks';
import { coreMarketWrapComposer } from '../market-report/coreMarketWrapComposer';
import { listFedRemarkRows } from '../market-report/fedRemarkRows';
import { dataOnlyComposer } from '../market-report/marketWrapComposer';
import { CROSS_KIND_LIMIT } from '../market-report/publishMarketArticle';
import {
    collectKrCloseSnapshot,
    KR_FX_SYMBOL,
    type KrCloseCollectDeps,
    type KrQuotedSummary,
} from './collectKrCloseSnapshot';
import { collectKrPreopenSnapshot } from './collectKrPreopenSnapshot';
import { ASIA_INDEX_PROVIDER_SYMBOLS, toAsiaIndexRows } from './krAsiaIndices';
import { isQuotedOnKstDate } from './krMarketExtras';
import { krSessionCloseMs } from './krTradingDays';
import { loadKrTreasury } from './krTreasury';
import {
    OVERNIGHT_INDEX_PROVIDER_SYMBOLS,
    OVERNIGHT_RELATED_PROVIDER_SYMBOLS,
    toSnapshotUsOvernight,
    toSnapshotUsOvernightFromQuotes,
} from './krUsOvernight';
import { recordQuoteTimes } from './recordQuoteTimes';
import type { KrMarketReportDeps } from './runKrMarketReport';

/** 한국 시장 뉴스 적재 때 한 번에 AI로 보강할 기사 수(미국 글과 같다). */
const INGEST_ANALYZE_LIMIT = 8;

/** 환율 시세 심볼(야후). 대시보드 지수 `USDKRW`의 공급자 심볼과 같은 값이다. */
const FX_PROVIDER_SYMBOL = (() => {
    const fx = KR_DASHBOARD_SCOPE.indices.find(
        index => index.symbol === KR_FX_SYMBOL
    );
    if (fx === undefined)
        throw new Error('[market-report-kr] USDKRW missing from KR scope');
    return fx.fmpSymbol;
})();

/** 전 거래일 마감 글을 찾는 범위(최근 몇 편 안에서 날짜가 앞선 발행 글). 휴장이 길어도 넉넉하다. */
const PREVIOUS_CLOSE_LOOKBACK = 8;

/**
 * 잠정 실적을 읽는 DART 요청 설정. 글 하나에 목록 몇 페이지와 원문 최대 20건(`KR_PROVISIONAL_DOCUMENT_LIMIT`)이라 하루 예산에
 * 비하면 작다. 글 생성을 오래 붙잡지 않게 재시도 없이 짧게 끊는다 — 못 읽은 공시는 건너뛰고, 실행 전체 오류면 `missing`에 적힌다.
 */
const KR_EARNINGS_DART_REQUEST: DartRequestOptions = {
    timeoutMs: 10_000,
    maxRetries: 0,
};

/** 잠정 실적을 실을 수 있는 종목: 코스피 200 다음 코스닥 150(시세 심볼과 한국어 종목명). */
const KR_EARNINGS_UNIVERSE = [
    ...KR_INDEX_UNIVERSE_SNAPSHOT.kospi200,
    ...KR_INDEX_UNIVERSE_SNAPSHOT.kosdaq150,
];

/** 코스피·코스닥의 그 거래일 투자자별 순매수. 한쪽이라도 못 읽으면 던진다(한 시장만 싣지 않는다). */
const getKrInvestorFlows = (bizdate: string) =>
    Promise.all([
        fetchNaverIndexInvestorFlow('KOSPI', bizdate),
        fetchNaverIndexInvestorFlow('KOSDAQ', bizdate),
    ]);

async function titleTranslator(): Promise<ArticleTitleTranslator> {
    const t = await getTranslations({
        locale: DEFAULT_LOCALE,
        namespace: 'entities.market-article.title',
    });
    return t as ArticleTitleTranslator;
}

/**
 * 실제 의존성을 엮는다. 호출될 때마다 새로 만든다(요청 사이에 상태를 공유하지 않는다). `closeOverrides`는 로컬 하네스가 지난
 * 세션(과거 시세·뉴스)을 재현할 때 마감 수집의 출처를 바꾸는 자리다. 크론 라우트는 넘기지 않는다.
 *
 * 시세는 야후(KRX는 FMP 플랜에 없다)이고, 마감 글의 코스피·코스닥만 지연 없는 네이버 지수로 바꾼다. 뉴스는 네이버(`kr`
 * 카테고리), 캘린더는 한국 경제 캘린더(`KR`)다. 간밤 미국 장은 같은 저장소의 직전 미국 마감 글에서 읽는다. 작성기는 미국 글과
 * 같은 킬 스위치(`MARKET_REPORT_NARRATIVE_ENABLED`)를 따른다.
 */
export function createKrMarketReportDeps(
    closeOverrides: Partial<KrCloseCollectDeps> = {}
): KrMarketReportDeps {
    const { db } = getDatabaseClient();
    const repository = new DrizzleMarketArticleRepository(db);
    const provider = marketDataProviderFor('kr');
    const readFxAtKrClose = (date: string): Promise<number | null> =>
        getYahooPriceAt(FX_PROVIDER_SYMBOL, new Date(krSessionCloseMs(date)));
    const ingestKrNews = () =>
        ingestMarketNewsCategory('kr', {
            analyzeLimit: INGEST_ANALYZE_LIMIT,
            logLabel: 'market-report-kr',
        });
    // 지수 시세는 한 건이라도 던지면 통째로 실패시킨다. 지수 행이 빠진 간밤 표는 싣지 않는다(호출부가 `missing`에 적는다).
    // `recover`를 넘기면 던진 시세만 그 값(`null`)으로 바꿔 그 행만 뺀다.
    const readQuotes = (
        symbols: readonly string[],
        recover?: (symbol: string, error: unknown) => null
    ) =>
        Promise.all(
            symbols.map(async symbol => {
                const quote = provider.getQuote(symbol);
                return [
                    symbol,
                    await (recover === undefined
                        ? quote
                        : quote.catch((error: unknown) =>
                              recover(symbol, error)
                          )),
                ] as const;
            })
        );
    // 반도체 지수·한국 ETF·반도체 종목 시세. 보조 시세 하나가 던져도 간밤 미국 장 맥락 전체가 빠지지 않게, 그 행만 뺀다.
    const readRelatedQuotes = () =>
        readQuotes(OVERNIGHT_RELATED_PROVIDER_SYMBOLS, (symbol, error) => {
            console.warn(
                `[market-report-kr] overnight quote ${symbol} failed:`,
                redactDbErrorForLog(error)
            );
            return null;
        });
    // 직전 미국 장 마감 글이 있으면 그 표 값을 쓰고(미국 글과 숫자가 같다), 없으면 지수 시세에서 바로 만든다. 반도체 지수·한국
    // ETF·반도체 종목은 미국 글 표에 없어 늘 시세에서 읽는다.
    const readUsOvernight = async (sessionDate: string) => {
        const related = await readRelatedQuotes();
        const fromArticle = toSnapshotUsOvernight(
            await repository.findPreviousPublished(sessionDate),
            sessionDate,
            new Map(related)
        );
        if (fromArticle !== null) return fromArticle;
        const indices = await readQuotes(OVERNIGHT_INDEX_PROVIDER_SYMBOLS);
        return toSnapshotUsOvernightFromQuotes(
            new Map([...indices, ...related]),
            sessionDate
        );
    };
    // 연준·대통령 발언 기사는 미국 일반 뉴스에 있다. 한국 글의 발언 요지 후보에 더한다. 연준 이사회 공식 연설·증언(RSS)도
    // 함께 더한다 — 피드를 못 읽어도 던지지 않아 일반 뉴스만 남는다.
    const listGlobalNews = async (): Promise<MarketNewsRow[]> => {
        const [news, fedRemarks] = await Promise.all([
            getMarketNewsList(CATEGORY_CONFIG.general.sentinel),
            listFedRemarkRows(),
        ]);
        return [...news, ...fedRemarks];
    };
    // 한국 이슈 단계(`MARKET_ISSUES_KR_ENABLED`)가 꺼져 있으면 읽지 않는다 — 꺼진 시장의 이슈를 글에 싣지 않는다.
    const readActiveIssues = (now: Date) =>
        isMarketIssuesKrEnabled()
            ? new DrizzleMarketIssueRepository(db).listActivePublic(
                  'kr',
                  undefined,
                  now
              )
            : Promise.resolve([]);
    // DART 잠정 실적. 키가 없으면 의존성을 넘기지 않는다 — 실적 블록이 빠질 뿐 `missing`에 적지 않는다(꺼진 기능이지 실패가 아니다).
    const earningsDeps = (
        extra: Pick<
            KrProvisionalEarningsDeps,
            'readExcludedRceptNos' | 'getSessionChangePct'
        >
    ): KrProvisionalEarningsDeps => ({
        fetchListPage: query =>
            fetchFairDisclosureList(query, KR_EARNINGS_DART_REQUEST),
        fetchDocumentZip: rceptNo =>
            fetchDocumentZip(rceptNo, KR_EARNINGS_DART_REQUEST),
        fatalReason: dartFatalReason,
        universe: KR_EARNINGS_UNIVERSE,
        ...extra,
    });
    // 아시아 주요 지수. 한 지수가 던져도 나머지는 싣는다(그 행만 빠진다).
    const warnAsiaQuote = (symbol: string, error: unknown): null => {
        console.warn(
            `[market-report-kr] asia index quote ${symbol} failed:`,
            redactDbErrorForLog(error)
        );
        return null;
    };
    const getAsiaIndices = async (sessionDate: string) => {
        const quotes = await readQuotes(
            ASIA_INDEX_PROVIDER_SYMBOLS,
            warnAsiaQuote
        );
        return toAsiaIndexRows(new Map(quotes), sessionDate);
    };
    // 마켓 페이지 대형주. 그 세션 날짜(KST)에 체결된 시세만 싣고, 한 종목이 던지면 그 행만 빠진다.
    const getStockMoves = (sessionDate: string): Promise<QuoteRow[]> =>
        readStockMoves(
            KR_ARTICLE_STOCKS,
            symbol => provider.getQuote(symbol),
            quotedAtMs =>
                quotedAtMs !== null &&
                kstDateKey(new Date(quotedAtMs)) === sessionDate,
            'market-report-kr'
        );
    // 국고채(ECOS). 키가 없으면 의존성을 넘기지 않는다 — 국고채 줄이 빠질 뿐 `missing`에 적지 않는다.
    const krTreasuryDeps = isEcosEnabled()
        ? {
              loadKrTreasury: (sessionDate: string) =>
                  loadKrTreasury(
                      sessionDate,
                      fetchEcosMarketRate,
                      ECOS_KR_TREASURY_ITEM
                  ),
          }
        : {};
    const dartEnabled = isDartEnabled();
    // 장 마감 글: 그 세션 날짜의 공시와, 시세 시각이 그 세션일 때의 정규장 등락률.
    const loadCloseEarnings = (window: KrProvisionalEarningsWindow) =>
        loadKrProvisionalEarnings(
            window,
            earningsDeps({
                getSessionChangePct: async symbol => {
                    const quote = await provider.getQuote(symbol);
                    return quote !== null &&
                        isQuotedOnKstDate(quote.timestamp, window.endDate)
                        ? quote.changesPercentage
                        : null;
                },
            })
        );
    // 장 시작 전 글: 전 거래일 마감 글에 이미 실은 공시는 뺀다. 그 글을 못 읽으면 아무것도 빼지 않는다(같은 공시가 두 글에 실릴 뿐이다).
    const loadPreopenEarnings = (window: KrProvisionalEarningsWindow) =>
        loadKrProvisionalEarnings(
            window,
            earningsDeps({
                readExcludedRceptNos: async () => {
                    const previous = await repository
                        .findKrCloseBySlug(window.beginDate)
                        .catch((error: unknown) => {
                            console.warn(
                                '[market-report-kr] previous close for earnings unavailable:',
                                redactDbErrorForLog(error)
                            );
                            return null;
                        });
                    return (previous?.data.provisionalEarnings ?? []).map(
                        item => item.rceptNo
                    );
                },
            })
        );
    return {
        repository,
        collectClose: input =>
            collectKrCloseSnapshot(input, {
                ingestKrNews,
                readFxAtKrClose,
                getMarketSummary: async (): Promise<KrQuotedSummary> => {
                    const { provider: recording, quotedAtBySymbol } =
                        recordQuoteTimes(provider);
                    const summary = await getMarketSummary(
                        recording,
                        [...KR_DASHBOARD_SCOPE.indices],
                        [...KR_ARTICLE_SECTOR_ETFS]
                    );
                    // 기록은 공급자 심볼(`^KS11`, `091160.KS`)로 쌓인다. 요약 행의 심볼(`KS11`)로 옮긴다.
                    return {
                        summary,
                        quotedAtSec: Object.fromEntries([
                            ...summary.indices.map(row => [
                                row.symbol,
                                quotedAtBySymbol.get(row.fmpSymbol),
                            ]),
                            ...summary.sectors.map(row => [
                                row.symbol,
                                quotedAtBySymbol.get(row.symbol),
                            ]),
                        ]),
                    };
                },
                getOfficialIndexCloses: fetchKrOfficialIndexCloses,
                getInvestorFlows: getKrInvestorFlows,
                getFutures: () => fetchNaverKospi200Futures(),
                getCalendar: anchor =>
                    readFreshCalendar(anchor, 'KR', 'market-report-kr'),
                resolveEventLabels: events =>
                    resolveIndicatorLabels(events, DEFAULT_LOCALE),
                readBriefing: () =>
                    readLatestMarketBriefing(KR_DASHBOARD_SCOPE),
                readDigest: async () =>
                    (await readLatestMarketNewsDigest('kr', DEFAULT_LOCALE))
                        ?.digest ?? null,
                listKrNews: () =>
                    getMarketNewsList(CATEGORY_CONFIG.kr.sentinel),
                readUsOvernight,
                readActiveIssues,
                listGlobalNews,
                ...(dartEnabled
                    ? { loadProvisionalEarnings: loadCloseEarnings }
                    : {}),
                getAsiaIndices,
                getStockMoves,
                ...krTreasuryDeps,
                ...closeOverrides,
            }),
        collectPreopen: input =>
            collectKrPreopenSnapshot(input, {
                ingestKrNews,
                readFxAtKrClose,
                getFxQuote: () => provider.getQuote(FX_PROVIDER_SYMBOL),
                getCalendar: anchor =>
                    readFreshCalendar(anchor, 'KR', 'market-report-kr'),
                resolveEventLabels: events =>
                    resolveIndicatorLabels(events, DEFAULT_LOCALE),
                listKrNews: () =>
                    getMarketNewsList(CATEGORY_CONFIG.kr.sentinel),
                readUsOvernight,
                readActiveIssues,
                listGlobalNews,
                getInvestorFlows: getKrInvestorFlows,
                getFutures: () => fetchNaverKospi200Futures(),
                ...(dartEnabled
                    ? { loadProvisionalEarnings: loadPreopenEarnings }
                    : {}),
                findPreviousClose: async sessionDate => {
                    const recent = await repository.listRecent(
                        PREVIOUS_CLOSE_LOOKBACK,
                        KR_CLOSE_KO_SCOPE,
                        // 크론이 자기 이력을 읽는다: 하네스가 시계를 앞당겨 만든 글도 직전 글이다.
                        { includeScheduled: true }
                    );
                    const previous = recent.find(
                        item =>
                            item.status === 'published' &&
                            item.sessionDate < sessionDate
                    );
                    return previous === undefined
                        ? null
                        : {
                              sessionDate: previous.slug,
                              title: previous.title,
                              path: marketDailyKrArticlePath(previous.slug),
                          };
                },
            }),
        buildCloseTitle: async snapshot =>
            buildKrCloseTitle(snapshot, await titleTranslator()),
        buildPreopenTitle: async snapshot =>
            buildKrPreopenTitle(snapshot, await titleTranslator()),
        composer: isMarketReportNarrativeEnabled()
            ? coreMarketWrapComposer
            : dataOnlyComposer,
        revalidate: (sessionDate, kind) =>
            revalidateMarketArticle(sessionDate, kind, 'kr'),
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
    };
}
