import type {
    ModelId,
    Timeframe,
    DashboardTimeframe,
} from '@y0ngha/siglens-core';
import {
    ASSET_INFO_STALE_TIME_MS,
    BARS_STALE_TIME_MS,
    MARKET_SUMMARY_STALE_TIME_MS,
    PORTFOLIO_HOLDINGS_STALE_TIME_MS,
    QUERY_GC_TIME_MS,
    QUERY_KEYS,
    QUERY_STALE_TIME_MS,
    REGISTERED_PROVIDERS_STALE_TIME_MS,
    SECTOR_SIGNALS_STALE_TIME_MS,
    TICKER_SEARCH_STALE_TIME_MS,
    WATCHLIST_STALE_TIME_MS,
} from '@/shared/config/queryConfig';

describe('queryConfig staleTime constants', () => {
    const constants: Record<string, number> = {
        QUERY_STALE_TIME_MS,
        QUERY_GC_TIME_MS,
        MARKET_SUMMARY_STALE_TIME_MS,
        SECTOR_SIGNALS_STALE_TIME_MS,
        TICKER_SEARCH_STALE_TIME_MS,
        ASSET_INFO_STALE_TIME_MS,
        BARS_STALE_TIME_MS,
        REGISTERED_PROVIDERS_STALE_TIME_MS,
    };

    it.each(Object.entries(constants))(
        '%s 는 양의 정수이다',
        (_name, value) => {
            expect(Number.isInteger(value)).toBe(true);
            expect(value).toBeGreaterThan(0);
        }
    );

    it('FMP 티커 검색은 OHLCV 바보다 staleTime이 길다 (rate limit 보호)', () => {
        expect(TICKER_SEARCH_STALE_TIME_MS).toBeGreaterThan(BARS_STALE_TIME_MS);
    });

    it('mailAlertState query key는 항목마다 갈린다', () => {
        expect(QUERY_KEYS.mailAlertState('symbol', 'AAPL')).toEqual([
            'mail-alert-state',
            'symbol',
            'AAPL',
        ]);
        expect(QUERY_KEYS.mailAlertState('symbol', 'MSFT')).not.toEqual(
            QUERY_KEYS.mailAlertState('symbol', 'AAPL')
        );
        expect(QUERY_KEYS.mailAlertState('fear_greed', 'us')).not.toEqual(
            QUERY_KEYS.mailAlertState('signal', 'us')
        );
    });

    it('priceAlertProposalState query key는 제안마다 갈리고 서명된 토큰을 담지 않는다', () => {
        expect(QUERY_KEYS.priceAlertProposalState('p1')).toEqual([
            'price-alert-proposal-state',
            'p1',
        ]);
        expect(QUERY_KEYS.priceAlertProposalState('p2')).not.toEqual(
            QUERY_KEYS.priceAlertProposalState('p1')
        );
    });

    it('currentUser query key는 안정적이다', () => {
        expect(QUERY_KEYS.currentUser()).toEqual(['current-user']);
    });

    it('marketSummary query key는 시장별로 갈린다', () => {
        expect(QUERY_KEYS.marketSummary('us')).toEqual([
            'market-summary',
            'us',
        ]);
        // `/market`과 `/market/kr`은 같은 클라이언트 캐시를 공유한다 — scope가
        // 키에 없으면 페이지를 옮겨도 이전 시장 시세가 그대로 보인다.
        expect(QUERY_KEYS.marketSummary('kr')).not.toEqual(
            QUERY_KEYS.marketSummary('us')
        );
    });

    it('marketBriefing query key는 시장별로 갈린다', () => {
        expect(QUERY_KEYS.marketBriefing('us', 'ko')).toEqual([
            'market-briefing',
            'us',
            'ko',
        ]);
        expect(QUERY_KEYS.marketBriefing('kr', 'ko')).not.toEqual(
            QUERY_KEYS.marketBriefing('us', 'ko')
        );
    });

    it('macroBriefing query key는 로케일을 포함한다', () => {
        expect(QUERY_KEYS.macroBriefing('ko')).toEqual([
            'macro-briefing',
            'ko',
        ]);
    });

    /**
     * 브리핑 산문도 번역 대상이다. 로케일이 키에서 빠지면 ko에서 본 브리핑이
     * ja 화면에 그대로 재사용된다(`staleTime: Infinity` + `QueryClient`가
     * `[locale]/layout.tsx`에 있어 전환 시 remount되지 않음).
     */
    it('브리핑 키도 로케일이 다르면 달라진다', () => {
        expect(QUERY_KEYS.marketBriefing('us', 'ja')).not.toEqual(
            QUERY_KEYS.marketBriefing('us', 'ko')
        );
        expect(QUERY_KEYS.macroBriefing('ja')).not.toEqual(
            QUERY_KEYS.macroBriefing('ko')
        );
    });

    it('remainingTokens query key는 안정적이다', () => {
        expect(QUERY_KEYS.remainingTokens()).toEqual([
            'chat',
            'remaining-tokens',
        ]);
    });

    it('registeredProviders query key는 안정적이다', () => {
        expect(QUERY_KEYS.registeredProviders()).toEqual([
            'llm',
            'registered-providers',
        ]);
    });
});

describe('QUERY_KEYS.financialsAnalysis', () => {
    const MODEL_ID = 'gemini-3.5-flash-lite' as ModelId;

    it('key 배열은 [prefix, UPPER_SYMBOL, modelId, reasoning] 형태이다', () => {
        expect(
            QUERY_KEYS.financialsAnalysis('aapl', MODEL_ID, false, 'ko')
        ).toEqual(['financials-analysis', 'AAPL', MODEL_ID, false, 'ko']);
    });

    it('reasoning=true는 reasoning=false(기본)와 다른 키를 만든다 (member-reasoning-toggle spec)', () => {
        const off = QUERY_KEYS.financialsAnalysis(
            'AAPL',
            MODEL_ID,
            false,
            'ko'
        );
        const on = QUERY_KEYS.financialsAnalysis('AAPL', MODEL_ID, true, 'ko');
        expect(off).not.toEqual(on);
        expect(
            QUERY_KEYS.financialsAnalysis('AAPL', MODEL_ID, false, 'ko')
        ).toEqual(off);
    });

    it('symbol을 대문자로 정규화한다', () => {
        const lower = QUERY_KEYS.financialsAnalysis(
            'tsla',
            MODEL_ID,
            false,
            'ko'
        );
        const upper = QUERY_KEYS.financialsAnalysis(
            'TSLA',
            MODEL_ID,
            false,
            'ko'
        );
        expect(lower).toEqual(upper);
        expect(lower[1]).toBe('TSLA');
    });

    it('fundamentalAnalysis와 prefix가 다르다 (캐시 충돌 없음)', () => {
        const financials = QUERY_KEYS.financialsAnalysis(
            'AAPL',
            MODEL_ID,
            false,
            'ko'
        );
        const fundamental = QUERY_KEYS.fundamentalAnalysis(
            'AAPL',
            MODEL_ID,
            false,
            'ko'
        );
        expect(financials[0]).not.toBe(fundamental[0]);
    });
});

describe('QUERY_KEYS — 나머지 키 팩토리', () => {
    const MODEL_ID = 'gemini-3.5-flash-lite' as ModelId;
    const TIMEFRAME: Timeframe = '1Day';
    const DASHBOARD_TF: DashboardTimeframe = '1Day';

    it('extendedBars: 심볼 대문자 + 타임프레임뿐이고 `bars` 접두사와 다르다(서버가 FMP 심볼을 풀므로 키에 없다)', () => {
        expect(QUERY_KEYS.extendedBars('aapl', '5Min')).toEqual([
            'extended-bars',
            'AAPL',
            '5Min',
        ]);
        expect(QUERY_KEYS.extendedBars('aapl', '5Min')[0]).not.toBe(
            QUERY_KEYS.barsPrefix('aapl', '5Min')[0]
        );
    });

    it('bars: symbol 대문자 정규화 + fmpSymbol 포함', () => {
        expect(QUERY_KEYS.bars('aapl', TIMEFRAME, 'AAPL')).toEqual([
            'bars',
            'AAPL',
            '1Day',
            'AAPL',
        ]);
    });

    it('barsPrefix: fmpSymbol 없이 [bars, UPPER_SYMBOL, timeframe]', () => {
        expect(QUERY_KEYS.barsPrefix('aapl', TIMEFRAME)).toEqual([
            'bars',
            'AAPL',
            TIMEFRAME,
        ]);
    });

    it('watchlist query key는 안정적이다', () => {
        expect(QUERY_KEYS.watchlist()).toEqual(['watchlist']);
    });

    it('watchlistTrends: 로케일과 대문자 심볼 목록(순서 유지), 등급을 담는다', () => {
        expect(
            QUERY_KEYS.watchlistTrends('en', ['aapl', '005930.KS'], 'member')
        ).toEqual(['watchlist-trends', 'en', 'AAPL,005930.KS', 'member']);
        expect(QUERY_KEYS.watchlistTrends('ko', ['AAPL'], 'free')).not.toEqual(
            QUERY_KEYS.watchlistTrends('en', ['AAPL'], 'free')
        );
    });

    it('관심종목 staleTime은 보유종목과 같다 (회원의 명시적 편집에만 바뀐다)', () => {
        expect(WATCHLIST_STALE_TIME_MS).toBe(PORTFOLIO_HOLDINGS_STALE_TIME_MS);
    });

    it('tickerSearch: 쿼리 문자열을 그대로 포함한다', () => {
        expect(QUERY_KEYS.tickerSearch('apple')).toEqual([
            'ticker-search',
            'apple',
        ]);
    });

    it('newsCards: symbol 대문자 정규화 + 로케일(카드 문구가 로케일별)', () => {
        expect(QUERY_KEYS.newsCards('aapl', 'ko')).toEqual([
            'news-cards',
            'AAPL',
            'ko',
        ]);
        expect(QUERY_KEYS.newsCards('aapl', 'ko')).not.toEqual(
            QUERY_KEYS.newsCards('aapl', 'en')
        );
    });

    it('marketNewsCards: 카테고리·로케일별로 갈린다', () => {
        expect(QUERY_KEYS.marketNewsCards('macro', 'ko')).toEqual([
            'market-news-cards',
            'macro',
            'ko',
        ]);
        expect(QUERY_KEYS.marketNewsCards('macro', 'ko')).not.toEqual(
            QUERY_KEYS.marketNewsCards('tech', 'ko')
        );
        expect(QUERY_KEYS.marketNewsCards('macro', 'ko')).not.toEqual(
            QUERY_KEYS.marketNewsCards('macro', 'en')
        );
    });

    it('assetInfo: symbol 대문자 정규화', () => {
        expect(QUERY_KEYS.assetInfo('tsla')).toEqual(['asset-info', 'TSLA']);
    });

    it('fundamentalAnalysis: symbol 대문자 정규화 + modelId + reasoning(기본 false)', () => {
        expect(
            QUERY_KEYS.fundamentalAnalysis('aapl', MODEL_ID, false, 'ko')
        ).toEqual(['fundamental-analysis', 'AAPL', MODEL_ID, false, 'ko']);
    });

    it('congressTrend: symbol 대문자 정규화 + modelId + reasoning(기본 false)', () => {
        expect(QUERY_KEYS.congressTrend('aapl', MODEL_ID, false, 'ko')).toEqual(
            ['congress-trend', 'AAPL', MODEL_ID, false, 'ko']
        );
    });

    it('investorFlows: symbol 대문자 정규화 + modelId + reasoning(기본 false) + locale', () => {
        expect(QUERY_KEYS.investorFlows('aapl', MODEL_ID, false, 'ja')).toEqual(
            ['investor-flows', 'AAPL', MODEL_ID, false, 'ja']
        );
    });

    it('newsAnalysis: symbol 대문자 정규화 + companyName + modelId + reasoning(기본 false)', () => {
        expect(
            QUERY_KEYS.newsAnalysis('aapl', 'Apple Inc.', MODEL_ID, false, 'ko')
        ).toEqual([
            'news-analysis',
            'AAPL',
            'Apple Inc.',
            MODEL_ID,
            false,
            'ko',
        ]);
    });

    /**
     * AI 분석 산문은 로케일별로 다른 결과다. 키에서 로케일이 빠지면 ko에서 본
     * 결과가 ja 화면에 그대로 재사용돼 **일본어 UI에 한국어 분석문**이 남는다
     * (`QueryClient`가 `[locale]/layout.tsx`에 있어 전환 시 remount되지 않는다).
     */
    it.each([
        [
            'newsAnalysis',
            () =>
                QUERY_KEYS.newsAnalysis(
                    'aapl',
                    'Apple Inc.',
                    MODEL_ID,
                    false,
                    'ja'
                ),
        ],
        [
            'overallAnalysis',
            () =>
                QUERY_KEYS.overallAnalysis(
                    'aapl',
                    'Apple Inc.',
                    '1Day',
                    MODEL_ID,
                    false,
                    'ja'
                ),
        ],
    ])('%s: 로케일이 다르면 키가 다르다', (_name, build) => {
        const ja = build() as readonly unknown[];
        expect(ja.at(-1)).toBe('ja');
    });

    it('newsAnalysis: reasoning=true는 다른 키를 만든다', () => {
        const on = QUERY_KEYS.newsAnalysis(
            'aapl',
            'Apple Inc.',
            MODEL_ID,
            true,
            'ko'
        );
        expect(on).toEqual([
            'news-analysis',
            'AAPL',
            'Apple Inc.',
            MODEL_ID,
            true,
            'ko',
        ]);
    });

    it('newsAnalysisPrefix: 모든 modelId/reasoning 변형을 무효화하는 prefix', () => {
        expect(QUERY_KEYS.newsAnalysisPrefix('aapl')).toEqual([
            'news-analysis',
            'AAPL',
        ]);
    });

    it('overallAnalysis: symbol 대문자 + companyName + timeframe + modelId + reasoning(기본 false)', () => {
        expect(
            QUERY_KEYS.overallAnalysis(
                'aapl',
                'Apple Inc.',
                TIMEFRAME,
                MODEL_ID,
                false,
                'ko'
            )
        ).toEqual([
            'overall-analysis',
            'AAPL',
            'Apple Inc.',
            TIMEFRAME,
            MODEL_ID,
            false,
            'ko',
        ]);
    });

    it('sectorSignals: scope와 timeframe을 함께 포함한다', () => {
        expect(QUERY_KEYS.sectorSignals('us', DASHBOARD_TF)).toEqual([
            'sector-signals',
            'us',
            DASHBOARD_TF,
        ]);
        expect(QUERY_KEYS.sectorSignals('kr', DASHBOARD_TF)).not.toEqual(
            QUERY_KEYS.sectorSignals('us', DASHBOARD_TF)
        );
    });

    it('optionsAnalysis: symbol + companyName + expirationDate + modelId + reasoning(기본 false)', () => {
        expect(
            QUERY_KEYS.optionsAnalysis(
                'aapl',
                'Apple Inc.',
                '2025-01-17',
                MODEL_ID,
                false,
                'ko'
            )
        ).toEqual([
            'options-analysis',
            'AAPL',
            'Apple Inc.',
            '2025-01-17',
            MODEL_ID,
            false,
            'ko',
        ]);
    });
});

describe('QUERY_KEYS.chartConclusionPeek', () => {
    const { chartConclusionPeek } = QUERY_KEYS;

    it('종목을 대문자로 맞추고 로케일·보는 사람의 tier·상품 종류를 담는다', () => {
        expect(chartConclusionPeek('soxl', 'ko', 'free', 'etf')).toEqual([
            'chart-conclusion-peek',
            'SOXL',
            'ko',
            'free',
            'etf',
        ]);
        expect(
            chartConclusionPeek('AAPL', 'ja', 'free', undefined)
        ).not.toEqual(chartConclusionPeek('AAPL', 'ko', 'free', undefined));
    });

    it('회원 때 받은 가격이 비회원 화면에 남지 않게 tier마다 키가 다르다', () => {
        expect(
            chartConclusionPeek('AAPL', 'ko', 'member', undefined)
        ).not.toEqual(chartConclusionPeek('AAPL', 'ko', 'free', undefined));
    });

    it('상품 종류가 요청을 바꾸므로 종류마다 키가 다르다', () => {
        expect(chartConclusionPeek('SOXL', 'ko', 'free', 'etf')).not.toEqual(
            chartConclusionPeek('SOXL', 'ko', 'free', undefined)
        );
    });
});
