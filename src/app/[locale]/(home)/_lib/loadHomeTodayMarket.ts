import 'server-only';
import type { FearGreedReading } from '@y0ngha/siglens-core';
import { loadLatestIndexableArticleStatic } from '@/entities/market-article/api/marketArticleStaticCache';
import { getMarketFearGreedReading } from '@/entities/market-fear-greed/api/marketFearGreedReading';
import { loadActiveIssueSummaries } from '@/entities/market-issue/api/marketIssueStaticCache';
import type { ActiveIssueSummary } from '@/entities/market-issue/lib/issueSummaries';
import { getSectorSignalsStatic } from '@/entities/sector-signal/api/sectorSignalsStaticCache';
import {
    selectTodaySignals,
    type TodaySignalRow,
} from '@/entities/sector-signal/lib/selectTodaySignals';
import { isOfflineBuild } from '@/shared/api/offlineBuild';
import {
    shortenRevalidateForRuntimeDegrade,
    shortenRevalidateIfFmpFailedAtBuild,
} from '@/shared/cache/buildDegradedRevalidate';
import { DEFAULT_DASHBOARD_TIMEFRAME } from '@/shared/config/dashboard-tickers';
import {
    KR_DASHBOARD_SCOPE,
    US_DASHBOARD_SCOPE,
    type DashboardScope,
} from '@/shared/config/dashboardScope';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import type { LatestMarketArticle } from '@/widgets/market-article/LatestMarketArticleCard';

/** 시장마다 홈에 보일 신호 종목 수. 한 화면에 시장 둘이 나란히 들어가는 양이다. */
const SIGNAL_ROWS_PER_MARKET = 4;

export type TodayMarketId = 'us' | 'kr' | 'crypto';

/** 한 시장의 신호 종목과 그 스캔 시각. */
export interface TodayMarketSignals {
    readonly rows: readonly TodaySignalRow[];
    /**
     * 스캐너가 계산한 시각(ISO). 화면이 "언제 기준"을 밝히는 데 쓴다 — 주말·장 전에는 직전 세션
     * 데이터라 "오늘"로만 적으면 틀린다. 계산 시각이 없으면 `null`.
     */
    readonly computedAt: string | null;
}

export interface HomeTodayMarketData {
    /** 가장 최근 색인 대상 마감 글. 없거나 읽지 못했으면 `null`(그 줄만 빠진다). */
    readonly latestArticle: LatestMarketArticle | null;
    /** 검증된 브리프가 있는 활성 이슈(최대 3건). 없거나 읽지 못했으면 빈 배열(그 구역만 빠진다). */
    readonly activeIssues: readonly ActiveIssueSummary[];
    readonly fearGreed: Readonly<
        Record<TodayMarketId, FearGreedReading | null>
    >;
    readonly signals: {
        readonly us: TodayMarketSignals;
        readonly kr: TodayMarketSignals;
    };
}

const NO_SIGNALS: TodayMarketSignals = { rows: [], computedAt: null };

const EMPTY_HOME_TODAY_MARKET: HomeTodayMarketData = {
    latestArticle: null,
    activeIssues: [],
    fearGreed: { us: null, kr: null, crypto: null },
    signals: { us: NO_SIGNALS, kr: NO_SIGNALS },
};

interface LoadedSignals {
    readonly signals: TodayMarketSignals;
    readonly failed: boolean;
}

async function loadSignals(scope: DashboardScope): Promise<LoadedSignals> {
    try {
        const result = await getSectorSignalsStatic(
            scope,
            DEFAULT_DASHBOARD_TIMEFRAME
        );
        return {
            failed: false,
            signals: {
                rows: selectTodaySignals(result.stocks, SIGNAL_ROWS_PER_MARKET),
                computedAt: result.computedAt === '' ? null : result.computedAt,
            },
        };
    } catch (error) {
        console.warn(
            `[home-today-market] ${scope.id} 신호 조회 실패 — 비운 채로 진행한다`,
            redactDbErrorForLog(error)
        );
        return { failed: true, signals: NO_SIGNALS };
    }
}

/**
 * 홈 "오늘의 시장" 데이터 — 시장별 공포탐욕 요약과 신호가 잡힌 종목.
 *
 * 새 외부 호출을 만들지 않는다. 공포탐욕은 `/[symbol]/fear-greed`와 같은
 * `getMarketFearGreedReading`, 신호는 `/market`과 같은 `getSectorSignalsStatic`(같은 캐시 키)을
 * 읽는다. 둘 다 `unstable_cache`라 ISR 렌더 중 I/O가 캐시 밖으로 새지 않는다.
 *
 * 어느 쪽이 실패해도 던지지 않는다 — 비운 칸은 섹션이 숨긴다. 대신 그 렌더의 재생성 주기를
 * 짧게 건다. 그러지 않으면 일시 장애로 빈 섹션이 홈 재생성 주기(1h) 내내 CDN에 굳는다.
 * - 빌드 중 FMP 차단: `shortenRevalidateIfFmpFailedAtBuild`(60s)
 * - 런타임 실패: 신호 조회가 던졌거나 공포탐욕이 `null`(로더가 실패를 `null`로 삼킨다)이면
 *   `shortenRevalidateForRuntimeDegrade`(300s)
 */
export async function loadHomeTodayMarket(): Promise<HomeTodayMarketData> {
    if (isOfflineBuild()) return EMPTY_HOME_TODAY_MARKET;
    const [us, kr, crypto, usSignals, krSignals, latestArticle, activeIssues] =
        await Promise.all([
            getMarketFearGreedReading('us-equity'),
            getMarketFearGreedReading('kr-equity'),
            getMarketFearGreedReading('crypto'),
            loadSignals(US_DASHBOARD_SCOPE),
            loadSignals(KR_DASHBOARD_SCOPE),
            // 읽기 실패는 로더가 `null`로 삼킨다. 이 줄 하나 때문에 홈 재생성 주기를 낮추지 않는다(핵심 콘텐츠가 아니다).
            loadLatestIndexableArticleStatic(),
            // 활성 이슈 띠도 보강이다: 읽기 실패는 `[]`로 삼키고 재생성 주기를 낮추지 않는다.
            loadActiveIssueSummaries('us'),
        ]);
    await shortenRevalidateIfFmpFailedAtBuild();
    const degraded =
        usSignals.failed ||
        krSignals.failed ||
        us === null ||
        kr === null ||
        crypto === null;
    if (degraded) await shortenRevalidateForRuntimeDegrade();
    return {
        // 목록 항목이 카드가 요구하는 모양(`LatestMarketArticle`)을 그대로 만족한다. 홈은 서버 컴포넌트만 이 값을 받아 클라이언트로 직렬화되지 않는다.
        latestArticle,
        activeIssues,
        fearGreed: { us, kr, crypto },
        signals: { us: usSignals.signals, kr: krSignals.signals },
    };
}
