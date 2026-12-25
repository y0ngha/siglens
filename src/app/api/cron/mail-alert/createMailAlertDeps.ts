import 'server-only';
import { DrizzleAnalysisHistoryRepository } from '@/entities/analysis/analysisHistoryRepository';
import { symbolFearGreedHistory } from '@/entities/bars/lib/symbolFearGreed';
import { loadBarsData } from '@/entities/bars/server/loadBarsData';
import { getFreshTreasuryRates } from '@/entities/economy/api/treasuryRatesCache';
import { getReportSignalLabelResolver } from '@/entities/email-report/server';
import {
    DrizzleMailAlertSubscriberRepository,
    DrizzleMailAlertDeliveryRepository,
    DrizzlePriceAlertRepository,
} from '@/entities/mail-alert/api';
import { isMailAlertLaunched } from '@/entities/mail-alert/lib/mailAlertConstants';
import type { MailAlertFearGreedMarket } from '@/entities/mail-alert/model';
import {
    getMailAlertDisclaimer,
    getMailAlertEmailTranslator,
} from '@/entities/mail-alert/server/mailAlertEmailI18n';
import { DrizzleMarketArticleRepository } from '@/entities/market-article/api/marketArticleRepository';
import { revalidateMarketArticle } from '@/entities/market-article/api/marketArticleStaticCache';
import { getCachedMarketFearGreed } from '@/entities/market-fear-greed/api/marketFearGreedCache';
import { getCachedMarketFearGreedCrypto } from '@/entities/market-fear-greed/api/marketFearGreedCryptoCache';
import { getCachedMarketFearGreedKr } from '@/entities/market-fear-greed/api/marketFearGreedKrCache';
import { DrizzlePortfolioRepository } from '@/entities/portfolio/api';
import { DrizzleSignalHistoryRepository } from '@/entities/signal-history/api';
import type { SignalHistoryMarket } from '@/entities/signal-history/types';
import { resolveMarketProfile } from '@/entities/ticker/lib/resolveMarketProfile';
import { DrizzleWatchlistRepository } from '@/entities/watchlist/api';
import {
    isMarketWrapMailEnabled,
    isMarketWrapMailOpen,
} from '@/shared/api/marketWrapMailEnabled';
import type { MarketProfileId } from '@/shared/config/marketProfile/types';
import { getDatabaseClient } from '@/shared/db/client';
import type { KeyedEmailDispatcher } from '@/shared/email/types';
import { resolveTierOnly } from '@/shared/lib/byokGate';
import { SITE_URL } from '@/shared/lib/seo';
import { createSymbolBriefSources } from '../email-report/loadSymbolBrief';
import { loadPreviousTreasury } from '../market-report/previousTreasury';
import { refreshCloseTreasury } from '../market-report/refreshCloseTreasury';
import type { StoredChangeReference } from './collectAlertSources';
import type { MailAlertBatchDeps } from './runMailAlertBatch';

function alertMarketOf(profile: MarketProfileId): SignalHistoryMarket | null {
    switch (profile) {
        case 'us-equity':
            return 'us';
        case 'kr-equity':
            return 'kr';
        case 'crypto':
            return null;
    }
}

/**
 * 종목 표시 이름 — 메일 리포트가 쓰는 같은 조회(`createSymbolBriefSources().getNames`, 종목 페이지의 24시간 데이터
 * 캐시)라, 두 메일이 같은 종목을 같은 이름으로 부른다.
 */
const { getNames: getSymbolNames } = createSymbolBriefSources();

async function loadFearGreedHistory(market: MailAlertFearGreedMarket) {
    switch (market) {
        case 'us':
            return (await getCachedMarketFearGreed()).history;
        case 'kr':
            return (await getCachedMarketFearGreedKr()).history;
        case 'crypto':
            return (await getCachedMarketFearGreedCrypto()).history;
    }
}

/**
 * 운영 의존성. 신호는 `signal_events`와 같은 저장소를, 공포 탐욕은 허브 페이지가 읽는 같은 판독 캐시를,
 * 담은 모든 종목의 일봉(스캐너 대상 포함)과 종목 공포 탐욕의 일별 기록은 종목 페이지·메일 리포트와 같은
 * `loadBarsData(symbol, '1Day')`(봉 캐시)를 쓴다. 가격대·진입 구간 줄의 근거는 메일 리포트의 작도와 같은 읽기(`findLatestShareable`: 맞춤이 아닌 일봉
 * 기술적 분석)이고, 구독자의 등급은 분석 화면과 같은 `resolveTierOnly`로 읽는다.
 * 발송기는 호출자가 넘긴다 — 메일 리포트 패스와 같은 인스턴스를 공유해 두 패스의 발송 속도를 함께 묶는다.
 */
export function createMailAlertBatchDeps(
    secret: string | null,
    dispatcher: KeyedEmailDispatcher
): MailAlertBatchDeps {
    const { db } = getDatabaseClient();
    const portfolio = new DrizzlePortfolioRepository(db);
    const watchlist = new DrizzleWatchlistRepository(db);
    const history = new DrizzleAnalysisHistoryRepository(db);
    const marketArticles = new DrizzleMarketArticleRepository(db);
    return {
        launched: isMailAlertLaunched(),
        secret,
        siteUrl: SITE_URL,
        subscribers: new DrizzleMailAlertSubscriberRepository(db),
        deliveries: new DrizzleMailAlertDeliveryRepository(db),
        priceAlerts: new DrizzlePriceAlertRepository(db),
        sources: {
            signalHistory: new DrizzleSignalHistoryRepository(db),
            loadFearGreedHistory,
            loadDailyBars: async symbol =>
                (await loadBarsData(symbol, '1Day')).bars,
            // 종목 화면과 같은 입구(`symbolFearGreedHistory`)로 계산한다. 위와 같은 일봉 캐시를 다시 읽는다 — 발송기가
            // 실행 내내 쥐는 것은 표준 구간 봉뿐이고, 5년 이력은 이 항목이 있는 종목에서만 잠깐 쓴다.
            loadSymbolFearGreedHistory: async symbol =>
                symbolFearGreedHistory(await loadBarsData(symbol, '1Day')),
            // 마감 글은 슬러그가 세션 날짜다(한국어 글만 보낸다).
            loadMarketWrapArticle: sessionDate =>
                marketArticles.findBySlug({
                    kind: 'close',
                    market: 'us',
                    slug: sessionDate,
                    locale: 'ko',
                }),
            // 07시 메일이 마감 글을 싣기 직전에, 국채 표가 세션 날짜 값에 못 닿았으면 한 번 새로 고친다(서술은 그대로). 같은 날 08시
            // 최종 슬롯이 다시 불러도 글의 기준일이 이미 닿아 있어 아무것도 하지 않는다.
            refreshMarketWrapTreasury: async (article, now) =>
                (
                    await refreshCloseTreasury(
                        {
                            repository: marketArticles,
                            getTreasury: getFreshTreasuryRates,
                            loadPreviousTreasury: date =>
                                loadPreviousTreasury(marketArticles, date),
                            revalidate: sessionDate =>
                                revalidateMarketArticle(sessionDate),
                        },
                        article,
                        now
                    )
                ).article,
            loadChangeReferences: async (symbols, notBefore) => {
                const rows = await history.findLatestShareable({
                    symbols,
                    timeframe: '1Day',
                    tab: 'technical',
                    notBefore,
                });
                return new Map(
                    [...rows].map(
                        ([symbol, row]): [string, StoredChangeReference] => [
                            symbol,
                            {
                                generatedAt: row.generatedAt,
                                result: row.result,
                            },
                        ]
                    )
                );
            },
        },
        marketWrapOpen: now =>
            isMarketWrapMailEnabled() && isMarketWrapMailOpen(now),
        resolveTier: resolveTierOnly,
        getSymbolNames,
        findHoldings: userId => portfolio.findByUser(userId),
        findWatchlist: userId => watchlist.findByUser(userId),
        resolveMarket: async symbol =>
            alertMarketOf(await resolveMarketProfile(symbol)),
        getTranslator: getMailAlertEmailTranslator,
        getSignalLabel: async locale => getReportSignalLabelResolver(locale),
        getDisclaimer: getMailAlertDisclaimer,
        dispatcher,
    };
}
