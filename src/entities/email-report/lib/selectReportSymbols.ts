import { isKrEquitySymbol } from '@/shared/config/marketProfile/registry';
import {
    EMAIL_REPORT_MAX_BRIEF_SYMBOLS,
    EMAIL_REPORT_MAX_SYMBOLS,
} from './emailReportConstants';

/** 보유 종목 한 줄 — 포트폴리오 행에서 필요한 것만. */
export interface ReportHolding {
    symbol: string;
    quantity: string;
    averagePrice: string;
}

/** 관심종목 한 줄 — `watchlist_items` 행에서 필요한 것만. */
export interface ReportWatchlistItem {
    symbol: string;
    createdAt: Date;
}

/** 회원이 종목 하나에 직접 고른 보기 — `email_report_symbol_prefs` 행에서 필요한 것만. */
export interface ReportSymbolPref {
    symbol: string;
    mode: 'detail' | 'summary';
    /** 그 보기를 고른 시각. 직접 고른 상세 종목의 순서다. */
    createdAt: Date;
}

/** `selectReportSymbols`의 입력 — 호출자가 읽어 온 보유·관심종목·제외 목록·종목별 보기. */
export interface ReportSymbolSources {
    holdings: readonly ReportHolding[];
    watchlist: readonly ReportWatchlistItem[];
    /** 회원이 리포트에서 뺀 심볼. 없으면 아무것도 빼지 않는다. */
    excluded?: readonly string[];
    /** 회원이 직접 고른 상세·요약. 없으면 기본 순서만으로 고른다. */
    prefs?: readonly ReportSymbolPref[];
}

/** 메일에 실을 종목 선정 결과와 설정 화면이 보여 줄 제외 칩 목록. */
export interface ReportSymbolSelection {
    /** 전체 카드(차트·분석·뉴스·옵션·신호 요약). 최대 {@link EMAIL_REPORT_MAX_SYMBOLS}. */
    full: string[];
    /** "그 외 관심종목" 요약 표. 최대 {@link EMAIL_REPORT_MAX_BRIEF_SYMBOLS}. */
    brief: string[];
    /**
     * 뺀 심볼 중 보유·관심종목에 **아직 있는** 것(보유 → 관심 순). 회원이 "다시 넣기"로 되돌릴 수
     * 있는 칩이다.
     */
    excluded: string[];
    /**
     * 뺀 심볼 중 보유·관심종목에서 **이미 사라진** 것(저장된 순서). 리포트엔 어차피 안 실리지만
     * 행은 제외 상한(200개)을 차지하므로, 화면에 보여 줘 회원이 기록을 지울 수 있게 한다.
     */
    staleExcluded: string[];
}

/**
 * 보유 종목 정렬: 매입 원가(수량 × 평단)가 큰 순 — 회원에게 가장 무거운 종목부터.
 * 동률이면 심볼 순으로 결정적이게 한다.
 *
 * 국내 주식은 평단이 원화라 달러 종목과 원가를 그대로 비교하면 늘 앞선다. 그래서 통화
 * 그룹을 먼저 가르고(해외 → 국내) 그룹 안에서만 원가를 비교한다. 해외를 앞에 두는 이유는
 * 리포트의 옵션 섹션이 미국 종목에만 있기 때문이다.
 */
function orderHoldings(holdings: readonly ReportHolding[]): string[] {
    const costBasis = (h: ReportHolding) => {
        const value = Number(h.quantity) * Number(h.averagePrice);
        return Number.isFinite(value) ? value : 0;
    };
    const group = (h: ReportHolding) => Number(isKrEquitySymbol(h.symbol));
    return holdings
        .toSorted(
            (a, b) =>
                group(a) - group(b) ||
                costBasis(b) - costBasis(a) ||
                a.symbol.localeCompare(b.symbol)
        )
        .map(h => h.symbol);
}

/** 관심종목 정렬: 최근 담은 순, 같은 시각이면 심볼 순. */
function orderWatchlist(items: readonly ReportWatchlistItem[]): string[] {
    return items
        .toSorted(
            (a, b) =>
                b.createdAt.getTime() - a.createdAt.getTime() ||
                a.symbol.localeCompare(b.symbol)
        )
        .map(w => w.symbol);
}

/** 보유(위 순서) 뒤에 관심종목(최근 담은 순)을 이은 기본 순서. 둘 다에 있는 심볼은 보유 자리에서 한 번만 센다. */
function orderCandidates(sources: ReportSymbolSources): string[] {
    // Set은 삽입 순서를 지키므로 먼저 나온 보유 자리가 남는다.
    return [
        ...new Set([
            ...orderHoldings(sources.holdings),
            ...orderWatchlist(sources.watchlist),
        ]),
    ];
}

/**
 * 지금 리포트에 담길 수 있는 종목 — 보유·관심종목에서 회원이 뺀 것을 제외한 기본 순서. 종목별 보기 저장이
 * "직접 고른 상세" 상한을 셀 때 이 목록 안의 선택만 센다(목록에서 지운 종목의 옛 선택은 세지 않는다).
 */
export function reportCandidateSymbols(sources: ReportSymbolSources): string[] {
    const excludedSet = new Set(sources.excluded ?? []);
    return orderCandidates(sources).filter(symbol => !excludedSet.has(symbol));
}

/**
 * 메일에 실을 종목을 고른다. 회원이 뺀 심볼은 자르기 **전에** 걸러내 뒤의 종목이 빈자리를 채운다.
 *
 * 1. 회원이 상세(`detail`)로 고른 종목을 고른 순서대로 앞에 둔다(최대 {@link EMAIL_REPORT_MAX_SYMBOLS}개).
 * 2. 남은 상세 자리는 기본 순서(보유 → 관심)로 채우되, 요약(`summary`)으로 고른 종목은 건너뛴다.
 * 3. 나머지는 기본 순서로 요약 표에 싣는다(최대 {@link EMAIL_REPORT_MAX_BRIEF_SYMBOLS}개). 그 뒤는 버린다.
 *
 * 보유·관심종목에 없거나 회원이 뺀 종목의 선택은 무시한다(저장소가 늦게 지우므로 남아 있을 수 있다). 상세로 고른
 * 종목이 상한을 넘으면(지웠다 다시 담은 종목의 옛 상세 선택이 정리되기 전에 되살아난 경우) 고른 시각이 이른
 * 순으로 상한까지만 상세로 쓰고, 넘친 종목은 고르지 않은 것처럼 기본 순서를 따른다. 둘 다 비면 `full`·`brief`가 비어 호출자가
 * `skipped`로 기록한다.
 */
export function selectReportSymbols(
    sources: ReportSymbolSources
): ReportSymbolSelection {
    const candidates = orderCandidates(sources);
    const excludedSet = new Set(sources.excluded ?? []);
    const candidateSet = new Set(candidates);
    const ordered = candidates.filter(symbol => !excludedSet.has(symbol));
    const orderedSet = new Set(ordered);
    const prefs = sources.prefs ?? [];
    const chosenDetail = prefs
        .filter(pref => pref.mode === 'detail' && orderedSet.has(pref.symbol))
        .toSorted(
            (a, b) =>
                a.createdAt.getTime() - b.createdAt.getTime() ||
                a.symbol.localeCompare(b.symbol)
        )
        .map(pref => pref.symbol)
        .slice(0, EMAIL_REPORT_MAX_SYMBOLS);
    const chosenDetailSet = new Set(chosenDetail);
    const chosenSummary = new Set(
        prefs
            .filter(
                pref => pref.mode === 'summary' && orderedSet.has(pref.symbol)
            )
            .map(pref => pref.symbol)
    );
    const full = [
        ...chosenDetail,
        ...ordered
            .filter(
                symbol =>
                    !chosenDetailSet.has(symbol) && !chosenSummary.has(symbol)
            )
            .slice(0, EMAIL_REPORT_MAX_SYMBOLS - chosenDetail.length),
    ];
    const fullSet = new Set(full);
    return {
        full,
        brief: ordered
            .filter(symbol => !fullSet.has(symbol))
            .slice(0, EMAIL_REPORT_MAX_BRIEF_SYMBOLS),
        excluded: candidates.filter(symbol => excludedSet.has(symbol)),
        staleExcluded: [...excludedSet].filter(
            symbol => !candidateSet.has(symbol)
        ),
    };
}
