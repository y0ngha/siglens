import 'server-only';
import type { BarsData, Trend } from '@y0ngha/siglens-core';
import { DrizzleAnalysisHistoryRepository } from '@/entities/analysis/analysisHistoryRepository';
import { filterShareableResult } from '@/entities/analysis/lib/maskShareableResult';
import { normalizeAnalysisResponse } from '@/entities/analysis/lib/normalizeAnalysisResponse';
import { quantizeBarsDataToLastClosed } from '@/entities/bars/lib/quantizeBars';
import { loadBarsData } from '@/entities/bars/server/loadBarsData';
import { getSectorSignalsStatic } from '@/entities/sector-signal/api/sectorSignalsStaticCache';
import { selectTodaySignals } from '@/entities/sector-signal/lib/selectTodaySignals';
import { SNAPSHOT_MAX_AGE_MS } from '@/entities/seo-snapshot/model';
import { sessionSpecFor } from '@/shared/api/market/sessionSpecFor';
import { isOfflineBuild } from '@/shared/api/offlineBuild';
import { staticSymbolCache } from '@/shared/cache/staticSymbolCache';
import { DEFAULT_DASHBOARD_TIMEFRAME } from '@/shared/config/dashboard-tickers';
import { US_DASHBOARD_SCOPE } from '@/shared/config/dashboardScope';
import { DEFAULT_TIMEFRAME } from '@/shared/config/market';
import { isKrEquitySymbol } from '@/shared/config/marketProfile/registry';
import type { MarketProfileId } from '@/shared/config/marketProfile/types';
import { POPULAR_CRYPTOS } from '@/shared/config/popular-cryptos';
import {
    SECONDS_PER_HOUR,
    SECONDS_PER_QUARTER_DAY,
} from '@/shared/config/time';
import { getDatabaseClient } from '@/shared/db/client';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import type { Locale } from '@/shared/i18n/locales';
import { withConcurrencyLimit } from '@/shared/lib/withConcurrencyLimit';
import { buildHomeCardFacts, type HomeCardFacts } from './homeCardFacts';

/** 홈에 보일 카드 수. */
const HOME_CARD_COUNT = 10;
/** 봉을 읽지 못한 종목을 메울 여분. */
const SPARE_COUNT = 3;
/** 봉을 한 번에 읽는 종목 수. */
const BARS_CONCURRENCY = 5;
/** 분석 없는 자리에 섞을 오늘의 신호 종목 수. */
const SIGNAL_COUNT = 3;

/**
 * 카드 후보인 인기 종목. 앞일수록 먼저다. 세 자산군이 섞이게 적는다 — 한국 종목이나 코인을 보러 온 사람도 첫 몇 장에서
 * 자기 종목을 만난다. 이름은 모두 `shared.assetName`에 있다(테스트가 막는다).
 */
const HOME_CARD_SYMBOLS: readonly string[] = [
    'NVDA',
    '005930.KS',
    'BTCUSD',
    'TSLA',
    'AAPL',
    '000660.KS',
    'PLTR',
    'MSFT',
    'ETHUSD',
    '005380.KS',
    'AMD',
    'GOOGL',
    '035420.KS',
    'AMZN',
    'META',
    'XRPUSD',
    'COIN',
    'MSTR',
    'IONQ',
    '035720.KS',
];

/** 저장된 분석에서 카드가 쓰는 값. 가격은 싣지 않는다. */
export interface HomeCardAnalysis {
    readonly symbol: string;
    readonly trend: Trend;
    /** 주봉 흐름. 재지 못했으면 `null`. */
    readonly longTrend: Trend | null;
    /** 감지된 첫 차트 패턴의 스킬 이름(`shared.skillName` 키). 없으면 `null`. */
    readonly pattern: string | null;
    /** 분석 시각(ISO). */
    readonly analyzedAt: string;
}

export interface HomeAnalysisCard {
    readonly symbol: string;
    readonly marketProfile: MarketProfileId;
    readonly facts: HomeCardFacts;
    /** 최근 7일의 분석. 없으면 `null` — 카드는 계산한 값만 보이고 "분석 전"이라고 적는다. */
    readonly analysis: HomeCardAnalysis | null;
}

const CRYPTO_SYMBOLS: ReadonlySet<string> = new Set(POPULAR_CRYPTOS);
/** 분석 목록 캐시의 스코프 키. 종목이 아니라 홈 카드 묶음의 센티널이다. */
const ANALYSES_SCOPE = '__HOME_ANALYSIS_CARDS__';

function profileOf(symbol: string): MarketProfileId {
    if (CRYPTO_SYMBOLS.has(symbol)) return 'crypto';
    return isKrEquitySymbol(symbol) ? 'kr-equity' : 'us-equity';
}

function toCardAnalysis(
    symbol: string,
    result: unknown,
    generatedAt: Date
): HomeCardAnalysis | null {
    // 이력 행은 회원 등급이 만들었을 수 있어 무료 등급으로 거른 값에서만 꺼낸다.
    const masked = filterShareableResult(result, 'free');
    if (masked === null) return null;
    const analysis = normalizeAnalysisResponse(masked.result);
    if (!analysis.trend) return null;
    return {
        symbol,
        trend: analysis.trend,
        longTrend: analysis.higherTimeframe?.trend ?? null,
        pattern:
            analysis.patternSummaries.find(pattern => pattern.detected)
                ?.skillName ?? null,
        analyzedAt: analysis.analyzedAt ?? generatedAt.toISOString(),
    };
}

/** 후보 종목의 최근 7일 분석. 한 번의 쿼리로 읽고 1시간 캐시한다. 실패는 캐시하지 않는다. */
async function loadAnalyses(
    locale: Locale
): Promise<readonly HomeCardAnalysis[]> {
    try {
        return await staticSymbolCache(
            ['home-card-analyses-v1', locale, ...HOME_CARD_SYMBOLS],
            ANALYSES_SCOPE,
            async () => {
                const { db } = getDatabaseClient();
                const rows = await new DrizzleAnalysisHistoryRepository(
                    db
                ).findLatestShareable({
                    symbols: HOME_CARD_SYMBOLS,
                    timeframe: '1Day',
                    tab: 'technical',
                    notBefore: new Date(Date.now() - SNAPSHOT_MAX_AGE_MS),
                    locale,
                    throwOnError: true,
                });
                return [...rows.values()].flatMap(row => {
                    const card = toCardAnalysis(
                        row.symbol,
                        row.result,
                        row.generatedAt
                    );
                    return card === null ? [] : [card];
                });
            },
            [],
            SECONDS_PER_HOUR
        );
    } catch (error) {
        console.warn(
            '[home-analysis-cards] 분석 조회 실패 — 계산한 값만 보인다',
            redactDbErrorForLog(error)
        );
        return [];
    }
}

/** 오늘 신호가 잡힌 미국 종목. `/market`과 같은 캐시라 새 스캔이 없다. */
async function loadSignalSymbols(): Promise<readonly string[]> {
    try {
        const { stocks } = await getSectorSignalsStatic(
            US_DASHBOARD_SCOPE,
            DEFAULT_DASHBOARD_TIMEFRAME
        );
        return selectTodaySignals(stocks, SIGNAL_COUNT).map(row => row.symbol);
    } catch (error) {
        console.warn(
            '[home-analysis-cards] 신호 조회 실패 — 인기 종목으로 채운다',
            redactDbErrorForLog(error)
        );
        return [];
    }
}

/**
 * 종목 하나의 계산값. 원본 봉 항목(약 700KB)이 아니라 카드가 그릴 작은 값만 캐시한다. 형성 중 봉은 떼어 재생성마다
 * 값이 흔들리지 않게 한다. 봉이 없거나 모자라면 던져 캐시에 남기지 않는다.
 */
async function loadFacts(symbol: string): Promise<HomeCardFacts | null> {
    try {
        return await staticSymbolCache(
            ['home-card-facts-v1', symbol],
            symbol,
            async () => {
                const data: BarsData = quantizeBarsDataToLastClosed(
                    await loadBarsData(symbol, DEFAULT_TIMEFRAME),
                    new Date(),
                    sessionSpecFor(profileOf(symbol))
                );
                const facts = buildHomeCardFacts(data);
                if (facts === null) throw new Error(`no bars: ${symbol}`);
                return facts;
            },
            [],
            SECONDS_PER_QUARTER_DAY
        );
    } catch (error) {
        console.warn(
            `[home-analysis-cards] ${symbol} 봉 조회 실패 — 다음 종목으로 메운다`,
            redactDbErrorForLog(error)
        );
        return null;
    }
}

/** 최근에 분석한 인기 종목 → 오늘의 신호 종목 → 나머지 인기 종목. */
function orderHomeCardSymbols(
    analysed: ReadonlySet<string>,
    signals: readonly string[]
): readonly string[] {
    return [
        ...new Set([
            ...HOME_CARD_SYMBOLS.filter(symbol => analysed.has(symbol)),
            ...signals,
            ...HOME_CARD_SYMBOLS,
        ]),
    ];
}

/**
 * 홈 히어로 아래에서 넘겨 보는 종목 카드(최대 {@link HOME_CARD_COUNT}장).
 *
 * 저장된 값만 읽는다. AI 분석을 새로 만들지 않고, 분석이 없는 종목은 일봉에서 계산한 추세, 신호, 위치로 채운다.
 * 선택 보강이라 실패는 카드 수가 줄 뿐이고 홈의 revalidate를 낮추지 않는다(`src/app/CLAUDE.md#AP-1`). 하나도 없으면
 * 빈 배열이고 구역을 그리지 않는다.
 */
export async function loadHomeAnalysisCards(
    locale: Locale
): Promise<readonly HomeAnalysisCard[]> {
    if (isOfflineBuild()) return [];
    const [analyses, signals] = await Promise.all([
        loadAnalyses(locale),
        loadSignalSymbols(),
    ]);
    const analysisOf = new Map(analyses.map(card => [card.symbol, card]));
    const symbols = orderHomeCardSymbols(
        new Set(analysisOf.keys()),
        signals
    ).slice(0, HOME_CARD_COUNT + SPARE_COUNT);
    const facts = await withConcurrencyLimit(
        symbols,
        BARS_CONCURRENCY,
        loadFacts
    );
    return symbols
        .flatMap((symbol, index): HomeAnalysisCard[] => {
            const settled = facts[index];
            const found =
                settled?.status === 'fulfilled' ? settled.value : null;
            return found
                ? [
                      {
                          symbol,
                          marketProfile: profileOf(symbol),
                          facts: found,
                          analysis: analysisOf.get(symbol) ?? null,
                      },
                  ]
                : [];
        })
        .slice(0, HOME_CARD_COUNT);
}
