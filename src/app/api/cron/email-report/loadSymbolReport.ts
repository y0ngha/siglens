import 'server-only';
import {
    summarizeChainForLlm,
    type OptionsExpirationMetrics,
} from '@y0ngha/siglens-core';
import {
    DrizzleAnalysisHistoryRepository,
    type ShareableAnalysisRow,
} from '@/entities/analysis/analysisHistoryRepository';
import { maskShareableResultToFree } from '@/entities/analysis/lib/maskShareableResult';
import { buildSymbolReport } from '@/entities/email-report/lib/buildSymbolReport';
import type { SymbolReport } from '@/entities/email-report/reportModel';
import { getNewsList } from '@/entities/news-article/api';
import {
    fetchOptionsSnapshot,
    hasOptionsMarket,
} from '@/entities/options-chain/server/optionsDataCache';
import { DrizzleSeoSnapshotRepository } from '@/entities/seo-snapshot/api';
import { narrowOptionsContent } from '@/entities/seo-snapshot/lib/optionsContent';
import { narrowTechnicalContent } from '@/entities/seo-snapshot/lib/technicalContent';
import {
    SNAPSHOT_MAX_AGE_MS,
    type SeoAnalysisSnapshot,
} from '@/entities/seo-snapshot/model';
import { isTabAllowedForSymbol } from '@/entities/ticker/api';
import { getDatabaseClient } from '@/shared/db/client';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import type { Locale } from '@/shared/i18n/locales';
import type { NewsDisplayItem } from '@/shared/lib/types';

/** 종목 한 칸을 채우는 읽기 소스. 테스트가 갈아 끼울 수 있게 주입받는다. */
export interface SymbolReportSources {
    /** 옵션 산문용 — 프리웜이 구운 SEO 스냅샷. 기술적 분석은 여기서 읽지 않는다(`findSharedTechnical`). */
    findSnapshots: (
        symbol: string,
        locale: Locale
    ) => Promise<SeoAnalysisSnapshot[]>;
    /**
     * 기술적 분석 산문용 — 맞춤이 아닌 가장 최근 일봉 technical 분석(`notBefore` 이후). 차트 작도가 읽는 것과
     * 같은 소스(`loadSymbolDrawings`)라 산문과 작도가 한 분석에서 나온다. 없으면 `null`.
     */
    findSharedTechnical: (
        symbol: string,
        locale: Locale,
        notBefore: Date
    ) => Promise<ShareableAnalysisRow | null>;
    getNews: (symbol: string, locale: Locale) => Promise<NewsDisplayItem[]>;
    getOptionsMetrics: (
        symbol: string
    ) => Promise<OptionsExpirationMetrics | null>;
}

/**
 * 가장 가까운 만기(당일 만기는 건너뜀)의 옵션 지표. 옵션 시장이 없는 종목은 `null`.
 *
 * 만기 선택은 챗 도구(`getOptionsSummaryTool`)와 같다 — 당일 만기는 예상 변동폭이
 * `null`이라 하루 이상 남은 첫 만기를 쓰고, 전부 당일이면 첫 만기로 떨어진다.
 */
async function readOptionsMetrics(
    symbol: string
): Promise<OptionsExpirationMetrics | null> {
    if (!(await isTabAllowedForSymbol(symbol, 'options'))) return null;
    if (!(await hasOptionsMarket(symbol))) return null;
    const snapshot = await fetchOptionsSnapshot(symbol);
    if (snapshot === null) return null;
    const chain =
        snapshot.chains.find(c => c.daysToExpiration >= 1) ??
        snapshot.chains[0];
    if (chain === undefined) return null;
    return summarizeChainForLlm(chain, snapshot.underlyingPrice);
}

/**
 * 운영 소스 — 전부 저장된 결과를 읽기만 한다(LLM 호출 없음).
 *
 * 공유 분석 조회는 (종목, 로케일)마다 한 번만 한다: 분석 산문은 생성 로케일의 언어라 수신자 로케일로 생성된
 * 행만 읽고, 이 소스(= cron 한 번)가 사는 동안 그 약속을 기억해 같은 조합의 쿼리가 되풀이되지 않게 한다.
 * `findLatestShareable`이 DB 오류를 삼켜 빈 결과로 돌려주므로 기억해 둔 값이 실패를 굳히는 일은 이 배치 안에 한정된다.
 */
export function createSymbolReportSources(): SymbolReportSources {
    const { db } = getDatabaseClient();
    const snapshots = new DrizzleSeoSnapshotRepository(db);
    const history = new DrizzleAnalysisHistoryRepository(db);
    const sharedByKey = new Map<string, Promise<ShareableAnalysisRow | null>>();
    return {
        findSnapshots: (symbol, locale) =>
            snapshots.findBySymbol(symbol, locale),
        findSharedTechnical: (symbol, locale, notBefore) => {
            const key = `${symbol}:${locale}`;
            let pending = sharedByKey.get(key);
            if (pending === undefined) {
                pending = history
                    .findLatestShareable({
                        symbols: [symbol],
                        timeframe: '1Day',
                        tab: 'technical',
                        notBefore,
                        locale,
                    })
                    .then(found => found.get(symbol) ?? null);
                sharedByKey.set(key, pending);
            }
            return pending;
        },
        getNews: getNewsList,
        getOptionsMetrics: readOptionsMetrics,
    };
}

/** 소스 하나의 실패가 종목 칸 전체를 지우지 않게 한다 — 실패한 섹션만 비운다. */
async function settle<T>(
    label: string,
    symbol: string,
    work: () => Promise<T>,
    fallback: T
): Promise<T> {
    try {
        return await work();
    } catch (error) {
        console.warn(
            `[email-report] ${label} unavailable for ${symbol}`,
            redactDbErrorForLog(error)
        );
        return fallback;
    }
}

function isFresh(snapshot: SeoAnalysisSnapshot, now: Date): boolean {
    return (
        now.getTime() - snapshot.generatedAt.getTime() <= SNAPSHOT_MAX_AGE_MS
    );
}

/**
 * 종목 한 칸의 리포트 데이터를 모은다.
 *
 * 기술적 분석 산문은 저장된 분석 이력의 맞춤 아닌 최신 행(7일 이내)에서 읽는다 — **새 AI 분석을 돌리지
 * 않는다**. 프리웜이 technical 스냅샷을 더 이상 굽지 않아 스냅샷은 소스가 아니다. 이력 행은 회원 등급이
 * 만들었을 수 있으므로 무료 등급으로 거른 뒤 쓴다(`maskShareableResultToFree`) — 진입가·손절가·목표가가
 * 메일에 새지 않는다. 차트 작도(`loadSymbolDrawings`)도 같은 소스라 산문과 작도가 한 분석에서 나온다.
 * 쉬운 설명(`plain`)은 스냅샷에만 구워졌으므로 싣지 않는다. 옵션 산문은 계속 프리웜 스냅샷에서 읽는다.
 * 분석이 없거나 7일보다 오래된 종목은 분석 칸을 비우고 차트·뉴스·옵션 지표만 싣는다.
 */
export async function loadSymbolReport(
    symbol: string,
    locale: Locale,
    now: Date,
    sources: SymbolReportSources
): Promise<SymbolReport> {
    const [snapshots, shared, news, optionsMetrics] = await Promise.all([
        settle(
            'snapshots',
            symbol,
            () => sources.findSnapshots(symbol, locale),
            []
        ),
        settle(
            'analysis',
            symbol,
            () =>
                sources.findSharedTechnical(
                    symbol,
                    locale,
                    new Date(now.getTime() - SNAPSHOT_MAX_AGE_MS)
                ),
            null
        ),
        settle('news', symbol, () => sources.getNews(symbol, locale), []),
        settle(
            'options',
            symbol,
            () => sources.getOptionsMetrics(symbol),
            null
        ),
    ]);

    const optionsRow = snapshots.find(s => s.tab === 'options');
    // 걸러내지 못한(객체가 아닌) 결과는 쓰지 않는다 — 원본을 그대로 싣지 않는다.
    const maskedAnalysis =
        shared === null ? null : maskShareableResultToFree(shared.result);
    const technical =
        maskedAnalysis === null ? null : narrowTechnicalContent(maskedAnalysis);
    const optionsProse =
        optionsRow !== undefined && isFresh(optionsRow, now)
            ? narrowOptionsContent(optionsRow.content)
            : null;
    return buildSymbolReport({
        symbol,
        technical,
        plain: null,
        // 분석 내용 안의 시각 — 이력 행의 `generatedAt`은 저장 시각이라 분석 시각과 다를 수 있다.
        analyzedAt: technical?.analyzedAt ?? null,
        news,
        optionsMetrics,
        optionsProse,
    });
}
