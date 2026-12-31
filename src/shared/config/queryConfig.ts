import type {
    DashboardTimeframe,
    InstrumentKind,
    ModelId,
    Tier,
    Timeframe,
} from '@y0ngha/siglens-core';
import type { Locale } from '@/shared/i18n/locales';
import type { OptionsExpirationSelector } from '@/shared/lib/types';
import type { DashboardScopeId } from './dashboardScope';
import { MS_PER_MINUTE } from './time';

/** Default cache freshness for queries without a domain-specific cadence. */
export const QUERY_STALE_TIME_MS = MS_PER_MINUTE;
export const QUERY_GC_TIME_MS = 300_000;

/** Market summary refreshes during U.S. market hours; 1 minute fits FMP free-tier rate limits. */
export const MARKET_SUMMARY_STALE_TIME_MS = MS_PER_MINUTE;

/** Sector signals share the same market-hours cadence as the market summary. */
export const SECTOR_SIGNALS_STALE_TIME_MS = MS_PER_MINUTE;

/** FMP ticker catalogue updates daily; 5 min avoids re-querying during a typing session. */
export const TICKER_SEARCH_STALE_TIME_MS = 5 * MS_PER_MINUTE;

/** Asset metadata (sector/industry/fmpSymbol) changes infrequently; long staleness keeps repeat nav warm. */
export const ASSET_INFO_STALE_TIME_MS = 30 * MS_PER_MINUTE;

/** OHLCV bars update every 30s during market hours (Alpaca cadence). */
export const BARS_STALE_TIME_MS = 30_000;

/**
 * 종목 공포·탐욕은 서버가 5년 일봉으로 계산해 보낸다(`getSymbolFearGreedAction`).
 * 입력이 봉 캐시라 봉과 같은 주기로 갱신한다.
 */
export const SYMBOL_FEAR_GREED_STALE_TIME_MS = BARS_STALE_TIME_MS;

/**
 * 프리·애프터마켓 시세 폴링 주기. 서버 캐시 TTL(`EXTENDED_QUOTE_CACHE_TTL_SECONDS`, 60s)과 같다 —
 * 더 짧게 돌려도 같은 캐시 값을 다시 받을 뿐이다.
 */
export const EXTENDED_QUOTE_REFETCH_MS = MS_PER_MINUTE;

/** Registered LLM providers list refreshes only after the user adds/removes a key — short stale is fine. */
export const REGISTERED_PROVIDERS_STALE_TIME_MS = MS_PER_MINUTE;

/** A member's own holdings change only on their explicit edit — short stale is fine. */
export const PORTFOLIO_HOLDINGS_STALE_TIME_MS = 5 * MS_PER_MINUTE;

/** 관심종목도 회원의 명시적 담기·빼기에만 바뀐다 — 보유종목과 같은 주기. */
export const WATCHLIST_STALE_TIME_MS = PORTFOLIO_HOLDINGS_STALE_TIME_MS;

const upper = (s: string): string => s.toUpperCase();

export const QUERY_KEYS = {
    bars: (symbol: string, timeframe: Timeframe, fmpSymbol?: string) =>
        ['bars', upper(symbol), timeframe, fmpSymbol] as const,
    /** Prefix key — cancels/invalidates all fmpSymbol variants for a symbol+timeframe. */
    barsPrefix: (
        symbol: string,
        timeframe: Timeframe
    ): readonly ['bars', string, Timeframe] => [
        'bars',
        upper(symbol),
        timeframe,
    ],
    /** 종목 공포·탐욕(서버 계산, 5년 기준). fmpSymbol이 봉을 바꾸므로 키에 포함. */
    symbolFearGreed: (symbol: string, fmpSymbol?: string) =>
        ['symbol-fear-greed', upper(symbol), fmpSymbol] as const,
    /**
     * 종목 머리(공포·탐욕 칩, 마지막 종가)의 새 세션 값(`getSymbolHeaderSnapshotAction`). 세션 날짜가 키라 세션이 넘어가면
     * 새 항목이 되고, 같은 세션 안에서는 탭을 옮겨도 다시 부르지 않는다.
     */
    symbolHeaderSnapshot: (symbol: string, sessionDate: string) =>
        ['symbol-header-snapshot', upper(symbol), sessionDate] as const,
    /**
     * 프리·애프터마켓 봉(표시 전용). `bars` 키와 **접두사부터 다르다** — `barsPrefix` 취소·무효화가
     * 확장 봉을 건드리지 않고, 정규장 봉의 캐시 항목과 섞이지 않는다.
     */
    extendedBars: (symbol: string, timeframe: Timeframe) =>
        ['extended-bars', upper(symbol), timeframe] as const,
    /** 프리·애프터마켓 한 줄 시세(표시 전용 — 봉·지표와 무관). */
    extendedQuote: (symbol: string) =>
        ['extended-quote', upper(symbol)] as const,
    /**
     * 다시 연 대화 아래 "달라진 점" 카드(회원 전용). 대화 id가 키다. 회원 값이라 로그아웃 뒤에 남지 않게 훅이
     * `gcTime: 0`으로 읽는다 — 카드가 사라지는 순간 항목도 사라져 `useLogout`의 키 목록에 올리지 않는다.
     */
    conversationChanges: (conversationId: string) =>
        ['conversation-changes', conversationId] as const,
    /**
     * 분석 카드의 "지난 분석 이후 달라진 점". 종목과 지금 분석의 생성 시각이 키다 — 새 분석이 오면 키가 바뀌어 다시 읽는다.
     * 호출자 등급에 따라 값이 다르므로(보이는 가격대만 비교) 훅이 `gcTime: 0`으로 읽어 로그아웃·계정 전환 뒤에 남지 않게 한다.
     */
    changesSinceLastAnalysis: (symbol: string, analyzedAt: string) =>
        ['changes-since-last-analysis', upper(symbol), analyzedAt] as const,
    /** 분석 카드 "이 가격대 알림 받기" 패널의 옵션(서버가 고른 종류·가격). */
    chartPriceAlertOptions: (symbol: string) =>
        ['chart-price-alert-options', upper(symbol)] as const,
    tickerSearch: (query: string) => ['ticker-search', query] as const,
    assetInfo: (symbol: string) => ['asset-info', upper(symbol)] as const,
    /**
     * Order-insensitive: the same symbols in any order share one lookup. 로케일이 키에
     * 들어간다 — 표시명 언어가 로케일별로 갈리므로(`getAssetLabelsAction`), 빠지면 ko에서
     * 받은 "엔비디아"가 en 화면에 재사용된다.
     */
    assetLabels: (symbols: readonly string[], locale: Locale) =>
        ['asset-labels', locale, ...symbols.map(upper).toSorted()] as const,
    /**
     * 시장별로 키를 가른다. `/market`과 `/market/kr`은 같은 클라이언트 캐시를
     * 공유하므로, scope가 키에 없으면 한 페이지에서 다른 페이지로 이동했을 때
     * 이전 시장의 시세가 그대로 보인다(staleTime 안에서는 refetch도 없다).
     */
    marketSummary: (scope: DashboardScopeId) =>
        ['market-summary', scope] as const,
    /**
     * 브리핑 산문도 로케일별로 달라진다(core가 `locale`을 받아 그 언어로 쓴다). 다른 분석
     * 키와 같은 이유로 로케일이 키에 들어가야 한다 — 빠지면 ko에서 본 브리핑이
     * ja 화면에 그대로 재사용된다.
     */
    marketBriefing: (scope: DashboardScopeId, locale: Locale) =>
        ['market-briefing', scope, locale] as const,
    macroBriefing: (locale: Locale) => ['macro-briefing', locale] as const,
    /**
     * 다이제스트 산문도 로케일별로 번역된다. 이 키만 훅에 인라인 리터럴로
     * 있어서 `queryConfig.test.ts`의 팩토리 열거 가드가 **구조적으로 못 봤다**
     * — 로케일이 빠진 채 ko 캐시가 ja 화면에 재사용되고 있었다.
     */
    marketNewsDigest: (category: string, locale: Locale) =>
        ['market-news-digest', category, locale] as const,
    /**
     * 뉴스 카드 보강 폴링(`usePollingQuery`). 카드 목록과 AI 요약 대기가 **같은 키**를 써서
     * 요청 하나를 나눠 쓴다. 로케일이 키에 들어가는 이유: 액션이 요청 로케일로 카드 문구를
     * 고른다(`getNewsCardsAction`의 `resolveRequestLocale`).
     */
    newsCards: (symbol: string, locale: Locale) =>
        ['news-cards', upper(symbol), locale] as const,
    /** 마켓 뉴스 카드 보강 폴링 — `newsCards`와 같은 이유로 목록·다이제스트 대기가 공유한다. */
    marketNewsCards: (category: string, locale: Locale) =>
        ['market-news-cards', category, locale] as const,
    currentUser: () => ['current-user'] as const,
    remainingTokens: () => ['chat', 'remaining-tokens'] as const,
    registeredProviders: () => ['llm', 'registered-providers'] as const,
    /** 운영자가 꺼 둔 서버 키 모델(`/api/analysis/model-availability`). 사용자와 무관한 전역 값이다. */
    disabledServerKeyModels: () =>
        ['llm', 'disabled-server-key-models'] as const,
    portfolioHoldings: () => ['portfolio-holdings'] as const,
    /** `/backtesting` 매매 상세 — 공개 정적 파일(`/backtesting/data.json`)이라 실행 id 하나로 충분하다. */
    backtestRun: (runId: string) => ['backtest-run', runId] as const,
    watchlist: () => ['watchlist'] as const,
    /**
     * 홈 관심종목 카드 행의 흐름과 가격대(캐시된 분석). 가격대는 등급이 정하므로 보는 사람의 등급을 넣는다.
     * 분석 캐시가 로케일별이라 로케일을 넣고, 보이는 행이 바뀌면(탭·뷰포트)
     * 다른 키다. 심볼은 순서 그대로 잇는다 — 같은 목록이 같은 순서로 다시 오면 같은 키다.
     */
    watchlistTrends: (
        locale: Locale,
        symbols: readonly string[],
        viewerTier: Tier
    ) =>
        [
            'watchlist-trends',
            locale,
            symbols.map(upper).join(','),
            viewerTier,
        ] as const,
    emailReportSettings: () => ['email-report-settings'] as const,
    /**
     * 알림 메일 대화상자가 열릴 때 읽는 이 화면 항목의 상태. 회원 세션·쿠키마다 답이 달라서 대화상자가
     * 닫히면 버린다(`gcTime: 0`) — 로그아웃 뒤 다음 사람에게 남지 않는다.
     */
    mailAlertState: (kind: string, key: string) =>
        ['mail-alert-state', kind, key] as const,
    /**
     * 종목 화면의 알림 버튼과 패널이 읽는 이 종목의 상태(추세·신호, 공포 탐욕이 켜져 있는지). 세션·쿠키마다 답이
     * 달라 `identity`(회원 힌트 유무)를 키에 넣는다 — 로그인하면 다른 키라 비회원 때의 답이 남지 않는다. 로그아웃과
     * 탈퇴는 `mailAlertSymbolStates()` 접두사로 모두 지운다.
     */
    mailAlertSymbolState: (symbol: string, identity: 'member' | 'guest') =>
        ['mail-alert-symbol-state', upper(symbol), identity] as const,
    /** `mailAlertSymbolState`의 모든 종목을 가리키는 접두사 키(이 접두사 아래에는 그 쿼리만 있다). */
    mailAlertSymbolStates: () => ['mail-alert-symbol-state'] as const,
    /**
     * 공포 탐욕 알림 버튼과 패널(홈, 공포 탐욕 지수 화면)이 읽는 시장별 상태. `markets`는 쉼표로 이은 시장 목록이다.
     * 신원 규칙은 `mailAlertSymbolState`와 같고, 로그아웃과 탈퇴는 `mailAlertFearGreedStates()` 접두사로 지운다.
     */
    mailAlertFearGreedState: (markets: string, identity: 'member' | 'guest') =>
        ['mail-alert-fear-greed-state', markets, identity] as const,
    /** `mailAlertFearGreedState`의 모든 시장 조합을 가리키는 접두사 키. */
    mailAlertFearGreedStates: () => ['mail-alert-fear-greed-state'] as const,
    /** 아침 시장 요약 카드를 보여도 되는가(서버 시각 기준 열림 여부). 사람마다 같은 값이라 신원 키가 없다. */
    marketWrapMailOpen: () => ['market-wrap-mail-open'] as const,
    /**
     * 시그렌즈 AI 답변 아래 가격대 알림 카드가 마운트될 때 읽는 제안 하나의 상태(만들 수 있음·이미 만들었음 …). 세션·쿠키마다
     * 답이 다르므로 카드가 사라지면 버린다(`gcTime: 0`).
     */
    priceAlertProposalState: (proposalId: string) =>
        ['price-alert-proposal-state', proposalId] as const,
    // exact same key they always have — only a member's explicit `true` value
    // produces a distinct key (member-reasoning-toggle spec Part A: "changing
    // the toggle re-submits analysis" relies on this key change).
    fundamentalAnalysis: (
        symbol: string,
        modelId: ModelId,
        reasoning = false,
        locale: Locale
    ) =>
        [
            'fundamental-analysis',
            upper(symbol),
            modelId,
            reasoning,
            locale,
        ] as const,
    financialsAnalysis: (
        symbol: string,
        modelId: ModelId,
        reasoning = false,
        locale: Locale
    ) =>
        [
            'financials-analysis',
            upper(symbol),
            modelId,
            reasoning,
            locale,
        ] as const,
    congressTrend: (
        symbol: string,
        modelId: ModelId,
        reasoning = false,
        locale: Locale
    ) => ['congress-trend', upper(symbol), modelId, reasoning, locale] as const,
    investorFlows: (
        symbol: string,
        modelId: ModelId,
        reasoning = false,
        locale: Locale
    ) => ['investor-flows', upper(symbol), modelId, reasoning, locale] as const,
    // News augment (chart page) and news analysis (news page) share this key so
    // a single React Query entry serves both pages within a session — preventing
    // a duplicate fetch when the user navigates between /AAPL and /AAPL/news.
    // Augment consumers may use `select` to project to a narrower shape.
    newsAnalysis: (
        symbol: string,
        companyName: string,
        modelId: ModelId,
        reasoning = false,
        locale: Locale
    ) =>
        [
            'news-analysis',
            upper(symbol),
            companyName,
            modelId,
            reasoning,
            locale,
        ] as const,
    /** Prefix key — invalidates all modelId/reasoning variants for a symbol at once. */
    newsAnalysisPrefix: (
        symbol: string
    ): readonly ['news-analysis', string] => ['news-analysis', upper(symbol)],
    /**
     * ⚠️ **로케일이 키에 들어가야 한다.** AI 분석 산문은 로케일별로 다른
     * 결과다(core가 `locale`을 받아 그 언어로 쓴다). 키에서 빼면 ko에서 본 결과가
     * ja로 전환했을 때 그대로 재사용돼 **일본어 화면에 한국어 분석문**이 남고,
     * 재분석(할당량 소모) 말고는 벗어날 방법이 없다. `QueryClient`가
     * `[locale]/layout.tsx`에 있어 로케일 전환 시 remount되지 않으므로
     * 캐시가 그대로 살아 있다.
     */
    overallAnalysis: (
        symbol: string,
        companyName: string,
        timeframe: Timeframe,
        modelId: ModelId,
        reasoning = false,
        locale: Locale
    ) =>
        [
            'overall-analysis',
            upper(symbol),
            companyName,
            timeframe,
            modelId,
            reasoning,
            locale,
        ] as const,
    /**
     * 종합 탭 마운트 엿보기(`GET /api/analysis/overall-peek`). 미스(`null`)도 성공 값으로 담아, 탭을 오가거나
     * 다시 마운트해도 같은 세션에서는 다시 묻지 않는다. 회사명은 엿보기 키에 없어 뺀다.
     *
     * 보는 사람의 tier가 키에 있어야 한다 — 서버가 tier로 봉 주기를 거르므로 비회원 때 받은 미스가
     * 같은 세션에서 로그인한 뒤까지 남으면 회원이 볼 수 있는 분석을 가린다.
     */
    overallPeek: (
        symbol: string,
        timeframe: Timeframe,
        modelId: ModelId,
        reasoning: boolean,
        locale: Locale,
        viewerTier: Tier
    ) =>
        [
            'overall-peek',
            upper(symbol),
            timeframe,
            modelId,
            reasoning,
            locale,
            viewerTier,
        ] as const,
    /**
     * 탭 화면 결론 띠의 차트 분석 엿보기(`GET /api/analysis/chart-peek`). 시간 프레임·모델은 차트 탭 SSR 시드와 같은
     * 상수라 키에 없다. 보는 사람의 tier가 키에 있어야 한다 — 서버가 tier로 가격을 가리므로, 회원 때 받은 가격이
     * 로그아웃 뒤 같은 탭의 비회원 화면에 남지 않는다. 상품 종류는 서버가 읽는 분석 캐시 키를 바꾼다.
     */
    chartConclusionPeek: (
        symbol: string,
        locale: Locale,
        viewerTier: Tier,
        instrumentKind: InstrumentKind | undefined
    ) =>
        [
            'chart-conclusion-peek',
            upper(symbol),
            locale,
            viewerTier,
            instrumentKind ?? null,
        ] as const,
    sectorSignals: (scope: DashboardScopeId, timeframe: DashboardTimeframe) =>
        ['sector-signals', scope, timeframe] as const,
    /**
     * Options analysis cache scope. Expiration date is part of the key because
     * the AI analysis output differs per expiration — the chip selector should
     * trigger a new fetch when the user picks a different expiration.
     */
    optionsAnalysis: (
        symbol: string,
        companyName: string,
        expirationDate: OptionsExpirationSelector,
        modelId: ModelId,
        reasoning = false,
        locale: Locale
    ) =>
        [
            'options-analysis',
            upper(symbol),
            companyName,
            expirationDate,
            modelId,
            reasoning,
            locale,
        ] as const,
} as const;
