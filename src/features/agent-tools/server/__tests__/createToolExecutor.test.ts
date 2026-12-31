const {
    search,
    getOptionsSummary,
    getCachedAnalysis,
    getBarsIndicators,
    getNews,
    getFundamentals,
    getEconomy,
    ensureSymbolNewsFresh,
} = vi.hoisted(() => ({
    search: vi.fn(),
    getOptionsSummary: vi.fn(),
    getCachedAnalysis: vi.fn(),
    getBarsIndicators: vi.fn(),
    getNews: vi.fn(),
    getFundamentals: vi.fn(),
    getEconomy: vi.fn(),
    ensureSymbolNewsFresh: vi.fn(),
}));
vi.mock('@/entities/news-article/server/ensureSymbolNewsFresh', () => ({
    ensureSymbolNewsFresh,
}));
vi.mock('@/features/agent-tools/server/tools/searchTicker', () => ({
    searchTickerTool: search,
}));
vi.mock('@/features/agent-tools/server/tools/getQuote', () => ({
    getQuoteTool: vi.fn(),
}));
vi.mock('@/features/agent-tools/server/tools/getBarsIndicators', () => ({
    getBarsIndicatorsTool: getBarsIndicators,
}));
vi.mock('@/features/agent-tools/server/tools/getCachedAnalysis', () => ({
    getCachedAnalysisTool: getCachedAnalysis,
}));
vi.mock('@/features/agent-tools/server/tools/getNews', () => ({
    getNewsTool: getNews,
}));
vi.mock('@/features/agent-tools/server/tools/getFundamentals', () => ({
    getFundamentalsTool: getFundamentals,
}));
vi.mock('@/features/agent-tools/server/tools/getEconomy', () => ({
    getEconomyTool: getEconomy,
}));
vi.mock('@/features/agent-tools/server/tools/getOptionsSummary', () => ({
    getOptionsSummaryTool: getOptionsSummary,
}));
vi.mock('@/features/agent-tools/server/tools/getMyPortfolio', () => ({
    getMyPortfolioTool: vi.fn(),
}));
vi.mock('@/features/agent-tools/server/tools/getMyWatchlist', () => ({
    getMyWatchlistTool: vi.fn(),
}));
vi.mock('@/features/agent-tools/server/tools/proposePriceAlert', () => ({
    proposePriceAlertTool: vi.fn(),
}));
const priceAlertState = vi.hoisted(() => ({ launched: true }));
vi.mock(
    '@/entities/mail-alert/lib/priceAlertConstants',
    async importOriginal => ({
        ...(await importOriginal<
            typeof import('@/entities/mail-alert/lib/priceAlertConstants')
        >()),
        isPriceAlertLaunched: () => priceAlertState.launched,
    })
);
vi.mock('@/features/agent-tools/server/freshAnalysis/runFreshAnalysis', () => ({
    runFreshAnalysisTool: vi.fn(),
}));
vi.mock('@/features/agent-tools/server/tools/webSearch', () => ({
    webSearchTool: vi.fn(),
}));
vi.mock('@/features/agent-tools/server/tools/getAnalystViews', () => ({
    getAnalystViewsTool: vi.fn(),
}));
const getMacroQuotes = vi.hoisted(() => vi.fn());
vi.mock('@/features/agent-tools/server/tools/getMacroQuotes', () => ({
    getMacroQuotesTool: getMacroQuotes,
}));
const getCompanyFilings = vi.hoisted(() => vi.fn());
vi.mock('@/features/agent-tools/server/tools/getCompanyFilings', () => ({
    getCompanyFilingsTool: getCompanyFilings,
}));
const getGuide = vi.hoisted(() => vi.fn());
vi.mock('@/features/agent-tools/server/tools/getGuide', () => ({
    getGuideTool: getGuide,
}));
const getPriceStats = vi.hoisted(() => vi.fn());
vi.mock('@/features/agent-tools/server/tools/getPriceStats', () => ({
    getPriceStatsTool: getPriceStats,
}));
const scanSymbols = vi.hoisted(() => vi.fn());
vi.mock('@/features/agent-tools/server/tools/scanSymbols', () => ({
    scanSymbolsTool: scanSymbols,
}));
const getMarketReport = vi.hoisted(() => vi.fn());
vi.mock('@/features/agent-tools/server/tools/getMarketReport', () => ({
    getMarketReportTool: getMarketReport,
}));
const getMarketIssue = vi.hoisted(() => vi.fn());
vi.mock('@/features/agent-tools/server/tools/getMarketIssue', () => ({
    getMarketIssueTool: getMarketIssue,
}));
const reference = vi.hoisted(() => ({
    etfProfile: vi.fn(),
    movers: vi.fn(),
    calendar: vi.fn(),
    windowStats: vi.fn(),
}));
vi.mock('@/features/agent-tools/server/tools/getEtfProfile', () => ({
    getEtfProfileTool: reference.etfProfile,
}));
vi.mock('@/features/agent-tools/server/tools/getMarketMovers', () => ({
    getMarketMoversTool: reference.movers,
}));
vi.mock('@/features/agent-tools/server/tools/getMarketCalendar', () => ({
    getMarketCalendarTool: reference.calendar,
}));
vi.mock('@/features/agent-tools/server/tools/getIntradayWindowStats', () => ({
    getIntradayWindowStatsTool: reference.windowStats,
}));
const e2eState = vi.hoisted(() => ({ on: false }));
const naverState = vi.hoisted(() => ({ creds: false }));
vi.mock('@/shared/api/naver/naverSearch', () => ({
    naverAiCredentials: () =>
        naverState.creds ? { id: 'ai', secret: 's' } : null,
    searchNaverNews: vi.fn(),
    searchNaverWeb: vi.fn(),
    stripNaverMarkup: (s: string) => s,
    toIsoPublishedAt: () => null,
}));
vi.mock('@/shared/api/e2eEnv', () => ({
    isE2E: () => e2eState.on,
    isE2EFakeMode: () => e2eState.on && process.env.AGENT_REAL_PROVIDER !== '1',
}));
const correctKrSymbolSuffix = vi.hoisted(() =>
    vi.fn(async (s: string) => s.toUpperCase())
);
vi.mock('@/entities/ticker/server/koreanNameStore', () => ({
    correctKrSymbolSuffix,
}));

import { inspect } from 'node:util';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    BARS_RESULT_MAX_CHARS,
    CACHED_ANALYSIS_MAX_CHARS,
    CACHED_ANALYSIS_TURN_BUDGET_CHARS,
    COMPANY_FILINGS_RESULT_MAX_CHARS,
    AGGREGATE_RESULT_MAX_CHARS,
    GUIDE_RESULT_MAX_CHARS,
    MACRO_QUOTES_RESULT_MAX_CHARS,
    TOOL_RESULT_MAX_CHARS,
} from '@/features/agent-tools/lib/truncate';
import type { ToolRuntime } from '@/features/agent-tools/model';
import {
    availableToolNames,
    createToolExecutor,
} from '@/features/agent-tools/server/createToolExecutor';
import { guestSubject } from '@/shared/lib/guestSubject';

function makeCtx(aborted = false) {
    const controller = new AbortController();
    if (aborted) controller.abort();
    return {
        userId: 'u1',
        tier: 'member' as const,
        locale: 'ko' as const,
        signal: controller.signal,
    };
}

describe('tool registry', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.stubEnv('BRAVE_SEARCH_API_KEY', '');
        vi.stubEnv('X_BEARER_TOKEN', '');
    });

    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it('가용 툴 33종(web_search·get_x_posts는 키 있을 때만, propose_price_alert는 공개돼 있을 때만)', () => {
        expect([...availableToolNames()].sort()).toEqual([
            'calculate',
            'get_analyst_views',
            'get_bars_indicators',
            'get_cached_analysis',
            'get_company_filings',
            'get_congress_trades',
            'get_economy',
            'get_etf_profile',
            'get_fundamentals',
            'get_guide',
            'get_index_history_stats',
            'get_intraday_window_stats',
            'get_investor_flows',
            'get_macro_quotes',
            'get_market_calendar',
            'get_market_expectations',
            'get_market_issue',
            'get_market_movers',
            'get_market_overview',
            'get_market_report',
            'get_my_portfolio',
            'get_my_watchlist',
            'get_news',
            'get_options_summary',
            'get_price_stats',
            'get_quote',
            'get_swing_history',
            'get_theme_snapshot',
            'propose_price_alert',
            'run_fresh_analysis',
            'scan_symbols',
            'search_ticker',
            'show_chart',
        ]);
    });

    it('propose_price_alert는 가격대 알림이 공개돼 있을 때만 가용 목록에 든다', () => {
        expect(availableToolNames().has('propose_price_alert')).toBe(true);
        priceAlertState.launched = false;
        try {
            expect(availableToolNames().has('propose_price_alert')).toBe(false);
        } finally {
            priceAlertState.launched = true;
        }
    });

    it('BRAVE_SEARCH_API_KEY가 있으면 web_search도 가용 목록에 포함된다', () => {
        vi.stubEnv('BRAVE_SEARCH_API_KEY', 'b');
        expect(availableToolNames().has('web_search')).toBe(true);
    });

    it('에이전트 전용 네이버 자격증명(NAVER_AI_CLIENT_*)만 있어도 web_search가 가용 목록에 포함된다', () => {
        naverState.creds = true;
        try {
            expect(availableToolNames().has('web_search')).toBe(true);
        } finally {
            naverState.creds = false;
        }
    });

    it('E2E fake 모드에서는 get_index_history_stats·get_swing_history·get_price_stats를 내놓지 않는다(이력을 읽지 않는다)', () => {
        expect(availableToolNames().has('get_index_history_stats')).toBe(true);
        expect(availableToolNames().has('get_swing_history')).toBe(true);
        expect(availableToolNames().has('get_price_stats')).toBe(true);
        e2eState.on = true;
        try {
            expect(availableToolNames().has('get_index_history_stats')).toBe(
                false
            );
            expect(availableToolNames().has('get_swing_history')).toBe(false);
            expect(availableToolNames().has('get_price_stats')).toBe(false);
        } finally {
            e2eState.on = false;
        }
    });

    it('E2E fake 모드에서는 scan_symbols도 내놓지 않는다(fake 공급자의 봉은 3개라 줄이 전부 빈 값이다)', () => {
        expect(availableToolNames().has('scan_symbols')).toBe(true);
        e2eState.on = true;
        try {
            expect(availableToolNames().has('scan_symbols')).toBe(false);
        } finally {
            e2eState.on = false;
        }
    });

    it.each([
        'get_etf_profile',
        'get_market_movers',
        'get_market_calendar',
        'get_intraday_window_stats',
    ])('E2E fake 모드에서는 %s를 내놓지 않는다(fake 공급자가 없다)', name => {
        expect(availableToolNames().has(name)).toBe(true);
        e2eState.on = true;
        try {
            expect(availableToolNames().has(name)).toBe(false);
            // 입출력이 없는 계산기는 그대로 남는다.
            expect(availableToolNames().has('calculate')).toBe(true);
        } finally {
            e2eState.on = false;
        }
    });

    it('사용자의 시간대를 도구 런타임으로 넘긴다', async () => {
        reference.windowStats.mockResolvedValue({});
        await createToolExecutor({
            analysisModel: 'deepseek-v4.1-flash',
            userTimeZone: 'Europe/London',
        })(
            'get_intraday_window_stats',
            { symbol: 'NVDA', from: '09:30', to: '10:00' },
            makeCtx()
        );
        expect(reference.windowStats).toHaveBeenCalledWith(
            { symbol: 'NVDA', from: '09:30', to: '10:00' },
            expect.anything(),
            expect.objectContaining({ userTimeZone: 'Europe/London' })
        );
    });

    it('게스트도 시장 일정은 실행한다. 관심종목 묶음만 도구가 막는다', async () => {
        reference.calendar.mockResolvedValue({ days: [] });
        await expect(
            createToolExecutor({ analysisModel: 'm' as never })(
                'get_market_calendar',
                { kind: 'earnings' },
                { ...makeCtx(), userId: guestSubject('guest-1') }
            )
        ).resolves.toEqual({ days: [] });
    });

    it('E2E fake 모드에서도 show_chart는 가용 목록에 남는다(fake 공급자 데이터로 그린다)', () => {
        e2eState.on = true;
        try {
            expect(availableToolNames().has('show_chart')).toBe(true);
        } finally {
            e2eState.on = false;
        }
    });

    it('X_BEARER_TOKEN이 있을 때만 get_x_posts가 가용 목록에 들고, E2E fake 모드에서는 빠진다', () => {
        expect(availableToolNames().has('get_x_posts')).toBe(false);
        vi.stubEnv('X_BEARER_TOKEN', 'x');
        expect(availableToolNames().has('get_x_posts')).toBe(true);
        e2eState.on = true;
        try {
            expect(availableToolNames().has('get_x_posts')).toBe(false);
        } finally {
            e2eState.on = false;
        }
    });

    it('E2E에서는 키가 있어도 web_search를 빼고, AGENT_REAL_PROVIDER=1(실제 프로바이더 dev)이면 다시 넣는다', () => {
        vi.stubEnv('BRAVE_SEARCH_API_KEY', 'b');
        e2eState.on = true;
        try {
            expect(availableToolNames().has('web_search')).toBe(false);
            vi.stubEnv('AGENT_REAL_PROVIDER', '1');
            expect(availableToolNames().has('web_search')).toBe(true);
        } finally {
            e2eState.on = false;
        }
    });

    it('심볼 형태가 아니면 실행하지 않는다', async () => {
        expect(
            await createToolExecutor({ analysisModel: 'deepseek-v4.1-flash' })(
                'get_options_summary',
                { symbol: '../etc' },
                makeCtx()
            )
        ).toEqual({ error: 'invalid_symbol' });
        expect(getOptionsSummary).not.toHaveBeenCalled();
    });

    it('한국 종목 접미사를 마스터로 교정해 실행하고 결과에 원래 심볼을 남긴다', async () => {
        correctKrSymbolSuffix.mockImplementation(async (s: string) =>
            s.toUpperCase() === '253450.KS' ? '253450.KQ' : s.toUpperCase()
        );
        getBarsIndicators.mockResolvedValue({ symbol: '253450.KQ', bars: [] });
        try {
            const result = await createToolExecutor({
                analysisModel: 'deepseek-v4.1-flash',
            })(
                'get_bars_indicators',
                { symbol: '253450.KS', timeframe: '1Day' },
                makeCtx()
            );
            expect(getBarsIndicators).toHaveBeenCalledWith(
                { symbol: '253450.KQ', timeframe: '1Day' },
                expect.anything(),
                expect.anything()
            );
            expect(result).toMatchObject({
                symbolCorrectedFrom: '253450.KS',
                symbol: '253450.KQ',
            });
        } finally {
            correctKrSymbolSuffix.mockImplementation(async (s: string) =>
                s.toUpperCase()
            );
        }
    });

    it('get_price_stats의 symbols 목록도 한국 종목 접미사를 교정하고, 모양이 잘못된 심볼은 실행 전에 거절한다', async () => {
        correctKrSymbolSuffix.mockImplementation(async (s: string) =>
            s.toUpperCase() === '253450.KS' ? '253450.KQ' : s.toUpperCase()
        );
        getPriceStats.mockResolvedValue({ subjects: [] });
        const exec = createToolExecutor({
            analysisModel: 'deepseek-v4.1-flash',
        });
        try {
            const result = await exec(
                'get_price_stats',
                { symbols: ['253450.KS', 'NVDA'], period: 'ytd' },
                makeCtx()
            );
            expect(getPriceStats).toHaveBeenCalledWith(
                { symbols: ['253450.KQ', 'NVDA'], period: 'ytd' },
                expect.anything(),
                expect.anything()
            );
            expect(result).toMatchObject({
                symbolCorrections: [{ from: '253450.KS', to: '253450.KQ' }],
            });
            getPriceStats.mockClear();
            await expect(
                exec('get_price_stats', { symbols: ['../etc'] }, makeCtx())
            ).resolves.toEqual({ error: 'invalid_symbol' });
            expect(getPriceStats).not.toHaveBeenCalled();
        } finally {
            correctKrSymbolSuffix.mockImplementation(async (s: string) =>
                s.toUpperCase()
            );
        }
    });

    it('게스트의 get_my_portfolio → login_required, 실행기 미호출', async () => {
        const { getMyPortfolioTool } =
            await import('@/features/agent-tools/server/tools/getMyPortfolio');
        const execute = createToolExecutor({ analysisModel: 'm' as never });
        await expect(
            execute(
                'get_my_portfolio',
                {},
                {
                    ...makeCtx(),
                    userId: guestSubject(
                        '11111111-1111-4111-8111-111111111111'
                    ),
                    tier: 'free' as never,
                }
            )
        ).resolves.toEqual({ error: 'login_required' });
        expect(getMyPortfolioTool).not.toHaveBeenCalled();
    });

    it('게스트의 get_my_watchlist → login_required, 실행기 미호출(관심종목은 siglens.io 브라우저에만 있다)', async () => {
        const { getMyWatchlistTool } =
            await import('@/features/agent-tools/server/tools/getMyWatchlist');
        const execute = createToolExecutor({ analysisModel: 'm' as never });
        await expect(
            execute(
                'get_my_watchlist',
                {},
                {
                    ...makeCtx(),
                    userId: guestSubject(
                        '11111111-1111-4111-8111-111111111111'
                    ),
                    tier: 'free' as never,
                }
            )
        ).resolves.toEqual({ error: 'login_required' });
        expect(getMyWatchlistTool).not.toHaveBeenCalled();
    });

    it('회원의 get_my_watchlist는 기본 상한(4,000자)이 아니라 관심종목 결과 상한을 쓴다', async () => {
        const { getMyWatchlistTool } =
            await import('@/features/agent-tools/server/tools/getMyWatchlist');
        const body = { blob: 'x'.repeat(5_500) };
        vi.mocked(getMyWatchlistTool).mockResolvedValue(body);
        const execute = createToolExecutor({ analysisModel: 'm' as never });
        await expect(
            execute('get_my_watchlist', {}, makeCtx())
        ).resolves.toEqual(body);
    });

    it('게스트도 propose_price_alert는 실행한다 — 알림은 사용자의 버튼과 이메일 코드로만 만들어진다', async () => {
        const { proposePriceAlertTool } =
            await import('@/features/agent-tools/server/tools/proposePriceAlert');
        vi.mocked(proposePriceAlertTool).mockResolvedValue({
            status: 'proposed',
        });
        const execute = createToolExecutor({ analysisModel: 'm' as never });
        await expect(
            execute(
                'propose_price_alert',
                { symbol: 'AAPL', basis: 'price_below', price: 180 },
                {
                    ...makeCtx(),
                    userId: guestSubject(
                        '11111111-1111-4111-8111-111111111111'
                    ),
                    tier: 'free' as never,
                }
            )
        ).resolves.toEqual({ status: 'proposed' });
    });

    it.each(['run_fresh_analysis', 'web_search'])(
        '게스트도 %s는 실행한다 — 분석·검색은 로그인 없이 쓸 수 있다',
        async name => {
            const { runFreshAnalysisTool } =
                await import('@/features/agent-tools/server/freshAnalysis/runFreshAnalysis');
            const { webSearchTool } =
                await import('@/features/agent-tools/server/tools/webSearch');
            vi.mocked(runFreshAnalysisTool).mockResolvedValue({ found: true });
            vi.mocked(webSearchTool).mockResolvedValue({ results: [] });
            const execute = createToolExecutor({ analysisModel: 'm' as never });
            const result = await execute(
                name,
                { symbol: 'AAPL', kind: 'technical', query: 'x' },
                {
                    ...makeCtx(),
                    userId: guestSubject(
                        '11111111-1111-4111-8111-111111111111'
                    ),
                    tier: 'free' as never,
                }
            );
            expect(result).not.toEqual({ error: 'login_required' });
            expect(
                name === 'web_search' ? webSearchTool : runFreshAnalysisTool
            ).toHaveBeenCalledTimes(1);
        }
    );

    it('게스트도 공개 데이터 툴은 그대로 실행한다', async () => {
        search.mockResolvedValue({ results: [] });
        const execute = createToolExecutor({ analysisModel: 'm' as never });
        await execute(
            'search_ticker',
            { query: 'apple' },
            { ...makeCtx(), userId: guestSubject('203.0.113.7') }
        );
        expect(search).toHaveBeenCalledTimes(1);
    });

    it('도구가 낸 차트 블록을 core가 넘긴 이름·인자(교정 전)와 함께 onChart로 넘긴다', async () => {
        const pending = Promise.resolve(null);
        getBarsIndicators.mockImplementation(
            async (
                _args: unknown,
                _ctx: unknown,
                runtime: { emitChart?: (p: Promise<null>) => void }
            ) => {
                runtime.emitChart?.(pending);
                return { ok: true };
            }
        );
        const onChart = vi.fn();
        const args = { symbol: 'QQQ', timeframe: '1Day' };
        await createToolExecutor({ analysisModel: 'm' as never }, { onChart })(
            'get_bars_indicators',
            args,
            makeCtx()
        );
        expect(onChart).toHaveBeenCalledWith(
            { name: 'get_bars_indicators', args },
            pending
        );
    });

    it('onChart가 없으면 실행기에 emitChart를 주지 않는다(차트용 봉 조회를 하지 않는다)', async () => {
        getBarsIndicators.mockImplementation(
            async (
                _a: unknown,
                _c: unknown,
                runtime: { emitChart?: unknown }
            ) => ({
                hasEmit: runtime.emitChart !== undefined,
            })
        );
        expect(
            await createToolExecutor({ analysisModel: 'm' as never })(
                'get_bars_indicators',
                { symbol: 'QQQ', timeframe: '1Day' },
                makeCtx()
            )
        ).toEqual({ hasEmit: false });
    });

    it('알 수 없는 툴 이름 → unknown_tool', async () => {
        expect(
            await createToolExecutor({ analysisModel: 'deepseek-v4.1-flash' })(
                'nope',
                {},
                makeCtx()
            )
        ).toEqual({ error: 'unknown_tool' });
    });

    it('signal이 이미 aborted면 실행기를 호출하지 않고 aborted를 반환한다', async () => {
        search.mockResolvedValue({ ok: true });
        expect(
            await createToolExecutor({ analysisModel: 'deepseek-v4.1-flash' })(
                'search_ticker',
                { query: 'x' },
                makeCtx(true)
            )
        ).toEqual({ error: 'aborted' });
        expect(search).not.toHaveBeenCalled();
    });

    it('실행기 예외 → tool_failed, 메시지는 절대 노출하지 않는다 (item 1)', async () => {
        const consoleErrorSpy = vi
            .spyOn(console, 'error')
            .mockImplementation(() => {});
        try {
            const sqlError = new Error(
                'duplicate key value violates unique constraint "portfolio_user_id_symbol" — userId=u1-secret, params: [SELECT * FROM portfolio_holdings WHERE user_id = $1]'
            );
            sqlError.name = 'DrizzleQueryError';
            (sqlError as Error & { cause?: { code: string } }).cause = {
                code: '23505',
            };
            search.mockRejectedValue(sqlError);

            const result = await createToolExecutor({
                analysisModel: 'deepseek-v4.1-flash',
            })('search_ticker', { query: 'x' }, makeCtx());

            expect(result).toEqual({ error: 'tool_failed' });
            expect(result).not.toHaveProperty('message');

            expect(consoleErrorSpy).toHaveBeenCalledTimes(1);
            const loggedArgs = consoleErrorSpy.mock.calls[0]!;
            // Error.message/stack are non-enumerable, so JSON.stringify would
            // silently hide a leak here even if the code passed the whole
            // Error object — util.inspect walks non-enumerable props too and
            // is the same tool a human reading the server log would use.
            const inspected = loggedArgs.map(arg => inspect(arg)).join(' ');
            expect(inspected).not.toContain('u1-secret');
            expect(inspected).not.toContain('SELECT');
            expect(inspected).not.toContain('portfolio_holdings');
            expect(inspected).toContain('DrizzleQueryError');
            expect(inspected).toContain('23505');
        } finally {
            consoleErrorSpy.mockRestore();
        }
    });

    it('결과는 절단을 거친다', async () => {
        search.mockResolvedValue({ big: 'x'.repeat(10_000) });
        expect(
            await createToolExecutor({ analysisModel: 'deepseek-v4.1-flash' })(
                'search_ticker',
                { query: 'x' },
                makeCtx()
            )
        ).toMatchObject({ truncated: true });
    });

    it('get_cached_analysis만 자체 한도 — 4,000자를 넘는 저장 분석(원문+평이화)도 온전히 넘긴다', async () => {
        const analysis = {
            found: true,
            analysis: 'a'.repeat(6_000),
            plain: 'p'.repeat(2_000),
        };
        getCachedAnalysis.mockResolvedValue(analysis);
        const exec = createToolExecutor({
            analysisModel: 'deepseek-v4.1-flash',
        });
        expect(
            await exec(
                'get_cached_analysis',
                { symbol: 'AAPL', tab: 'overall' },
                makeCtx()
            )
        ).toBe(analysis);
        // The ceiling still exists.
        getCachedAnalysis.mockResolvedValue({
            analysis: 'a'.repeat(CACHED_ANALYSIS_MAX_CHARS + 5_000),
        });
        expect(
            await exec(
                'get_cached_analysis',
                { symbol: 'AAPL', tab: 'overall' },
                makeCtx()
            )
        ).toMatchObject({ truncated: true });
    });

    it('run_fresh_analysis도 저장 분석과 같은 한도·턴 예산을 쓴다 — 방금 만든 분석이 4,000자에서 잘리지 않는다', async () => {
        const { runFreshAnalysisTool } =
            await import('@/features/agent-tools/server/freshAnalysis/runFreshAnalysis');
        const fresh = {
            found: true,
            analysis: 'a'.repeat(6_000),
            plain: 'p'.repeat(2_000),
        };
        vi.mocked(runFreshAnalysisTool).mockResolvedValue(fresh);
        getCachedAnalysis.mockResolvedValue({
            analysis: 'c'.repeat(CACHED_ANALYSIS_MAX_CHARS),
        });
        const exec = createToolExecutor({
            analysisModel: 'deepseek-v4.1-flash',
        });
        expect(
            await exec(
                'run_fresh_analysis',
                { symbol: 'AAPL', kind: 'overall' },
                makeCtx()
            )
        ).toBe(fresh);
        // The fresh result drew on the same per-turn allowance: after it, one
        // more `CACHED_ANALYSIS_MAX_CHARS`-sized stored analysis still fits,
        // the next one does not.
        await exec(
            'get_cached_analysis',
            { symbol: 'AAPL', tab: 'overall' },
            makeCtx()
        );
        expect(
            await exec(
                'get_cached_analysis',
                { symbol: 'AAPL', tab: 'technical' },
                makeCtx()
            )
        ).toMatchObject({ truncated: true });
    });

    it('get_cached_analysis의 큰 한도는 턴당 예산 안에서만 — 소진 뒤 조회는 기본 TOOL_RESULT_MAX_CHARS로 잘린다', async () => {
        const big = () => ({
            analysis: 'a'.repeat(CACHED_ANALYSIS_MAX_CHARS - 1_000),
        });
        getCachedAnalysis.mockImplementation(async () => big());
        const exec = createToolExecutor({
            analysisModel: 'deepseek-v4.1-flash',
        });
        const call = () =>
            exec(
                'get_cached_analysis',
                { symbol: 'AAPL', tab: 'overall' },
                makeCtx()
            );
        expect(await call()).not.toHaveProperty('truncated');
        expect(await call()).not.toHaveProperty('truncated');
        const third = await call();
        expect(third).toMatchObject({ truncated: true });
        expect(JSON.stringify(third).length).toBeLessThanOrEqual(
            TOOL_RESULT_MAX_CHARS
        );
        // A new turn gets a fresh allowance.
        const next = createToolExecutor({
            analysisModel: 'deepseek-v4.1-flash',
        });
        expect(
            await next(
                'get_cached_analysis',
                { symbol: 'AAPL', tab: 'overall' },
                makeCtx()
            )
        ).not.toHaveProperty('truncated');
    });

    it('경계값: 남은 예산이 정확히 CACHED_ANALYSIS_MAX_CHARS면 그 크기 결과가 통과, 예산이 바닥이어도 TOOL_RESULT_MAX_CHARS까지는 온전하다', async () => {
        const sized = (n: number) => ({ a: 'x'.repeat(n - '{"a":""}'.length) });
        const exec = createToolExecutor({
            analysisModel: 'deepseek-v4.1-flash',
        });
        const call = () =>
            exec(
                'get_cached_analysis',
                { symbol: 'AAPL', tab: 'overall' },
                makeCtx()
            );
        // CACHED_ANALYSIS_TURN_BUDGET_CHARS − CACHED_ANALYSIS_MAX_CHARS =
        // exactly CACHED_ANALYSIS_MAX_CHARS left (turn budget is 2×).
        getCachedAnalysis.mockResolvedValueOnce(
            sized(CACHED_ANALYSIS_MAX_CHARS)
        );
        expect(JSON.stringify(await call())).toHaveLength(
            CACHED_ANALYSIS_MAX_CHARS
        );
        getCachedAnalysis.mockResolvedValueOnce(
            sized(CACHED_ANALYSIS_MAX_CHARS)
        );
        expect(await call()).not.toHaveProperty('truncated');
        // Budget is now 0: the floor is the default TOOL_RESULT_MAX_CHARS.
        getCachedAnalysis.mockResolvedValueOnce(sized(TOOL_RESULT_MAX_CHARS));
        expect(await call()).not.toHaveProperty('truncated');
        getCachedAnalysis.mockResolvedValueOnce(
            sized(TOOL_RESULT_MAX_CHARS + 1)
        );
        expect(await call()).toMatchObject({ truncated: true });
        // Sanity: the turn budget really is 2× the per-call ceiling — this
        // boundary math only holds while that invariant does.
        expect(CACHED_ANALYSIS_TURN_BUDGET_CHARS).toBe(
            2 * CACHED_ANALYSIS_MAX_CHARS
        );
    });

    it('get_bars_indicators만 BARS_RESULT_MAX_CHARS 한도 — 4,000자 초과·7,000자 이내는 온전히, 7,000자 초과는 절단된다', async () => {
        const sized = (n: number) => ({ a: 'x'.repeat(n - '{"a":""}'.length) });
        const exec = createToolExecutor({
            analysisModel: 'deepseek-v4.1-flash',
        });
        const call = () =>
            exec('get_bars_indicators', { symbol: 'AAPL' }, makeCtx());
        // Regression guard for `ceilingFor` ignoring the bars ceiling: a
        // result strictly between TOOL_RESULT_MAX_CHARS (4,000) and
        // BARS_RESULT_MAX_CHARS (7,000) would be collapsed into a
        // `{truncated, preview}` blob by the shared 4,000 default.
        const midSize = Math.floor(
            (TOOL_RESULT_MAX_CHARS + BARS_RESULT_MAX_CHARS) / 2
        );
        getBarsIndicators.mockResolvedValueOnce(sized(midSize));
        const mid = await call();
        expect(mid).not.toHaveProperty('truncated');
        expect(JSON.stringify(mid).length).toBe(midSize);

        getBarsIndicators.mockResolvedValueOnce(
            sized(BARS_RESULT_MAX_CHARS + 500)
        );
        const over = await call();
        expect(over).toMatchObject({ truncated: true });
        expect(JSON.stringify(over).length).toBeLessThanOrEqual(
            BARS_RESULT_MAX_CHARS
        );
    });

    it('get_guide는 GUIDE_RESULT_MAX_CHARS 한도 — 4,000자 초과·6,000자 이내는 온전히, 초과는 절단된다', async () => {
        const sized = (n: number) => ({ a: 'x'.repeat(n - '{"a":""}'.length) });
        const exec = createToolExecutor({
            analysisModel: 'deepseek-v4.1-flash',
        });
        const call = () => exec('get_guide', { query: 'RSI' }, makeCtx());
        const midSize = Math.floor(
            (TOOL_RESULT_MAX_CHARS + GUIDE_RESULT_MAX_CHARS) / 2
        );
        getGuide.mockResolvedValueOnce(sized(midSize));
        const mid = await call();
        expect(mid).not.toHaveProperty('truncated');
        expect(JSON.stringify(mid).length).toBe(midSize);

        getGuide.mockResolvedValueOnce(sized(GUIDE_RESULT_MAX_CHARS + 500));
        expect(await call()).toMatchObject({ truncated: true });
    });

    it('scan_symbols는 종합 도구 상한(aggregate) 한도 — 4,000자 초과·한도 이내는 온전히(50줄), 초과는 절단된다', async () => {
        const sized = (n: number) => ({ a: 'x'.repeat(n - '{"a":""}'.length) });
        const exec = createToolExecutor({
            analysisModel: 'deepseek-v4.1-flash',
        });
        const call = () =>
            exec(
                'scan_symbols',
                { universe: 'crypto_tracked', timeframe: '1Day' },
                makeCtx()
            );
        const midSize = Math.floor(
            (TOOL_RESULT_MAX_CHARS + AGGREGATE_RESULT_MAX_CHARS) / 2
        );
        scanSymbols.mockResolvedValueOnce(sized(midSize));
        const mid = await call();
        expect(mid).not.toHaveProperty('truncated');
        expect(JSON.stringify(mid).length).toBe(midSize);

        scanSymbols.mockResolvedValueOnce(
            sized(AGGREGATE_RESULT_MAX_CHARS + 500)
        );
        expect(await call()).toMatchObject({ truncated: true });
    });

    it.each([
        {
            name: 'get_market_report',
            tool: getMarketReport,
            args: { market: 'us' },
        },
        {
            name: 'get_market_issue',
            tool: getMarketIssue,
            args: { slug: 'fed-rate' },
        },
    ])(
        '$name은 종합 도구 상한(aggregate) 한도 — 4,000자 초과·한도 이내는 온전히, 초과는 절단된다',
        async ({ name, tool, args }) => {
            const sized = (n: number) => ({
                a: 'x'.repeat(n - '{"a":""}'.length),
            });
            const exec = createToolExecutor({
                analysisModel: 'deepseek-v4.1-flash',
            });
            const midSize = Math.floor(
                (TOOL_RESULT_MAX_CHARS + AGGREGATE_RESULT_MAX_CHARS) / 2
            );
            tool.mockResolvedValueOnce(sized(midSize));
            const mid = await exec(name, args, makeCtx());
            expect(mid).not.toHaveProperty('truncated');
            expect(JSON.stringify(mid).length).toBe(midSize);

            tool.mockResolvedValueOnce(sized(AGGREGATE_RESULT_MAX_CHARS + 500));
            expect(await exec(name, args, makeCtx())).toMatchObject({
                truncated: true,
            });
        }
    );

    it('get_macro_quotes는 MACRO_QUOTES_RESULT_MAX_CHARS 한도 — 4,000자 초과·한도 이내는 온전히, 초과는 절단된다', async () => {
        const sized = (n: number) => ({ a: 'x'.repeat(n - '{"a":""}'.length) });
        const exec = createToolExecutor({
            analysisModel: 'deepseek-v4.1-flash',
        });
        const call = () =>
            exec('get_macro_quotes', { instruments: ['wti'] }, makeCtx());
        const midSize = Math.floor(
            (TOOL_RESULT_MAX_CHARS + MACRO_QUOTES_RESULT_MAX_CHARS) / 2
        );
        getMacroQuotes.mockResolvedValueOnce(sized(midSize));
        const mid = await call();
        expect(mid).not.toHaveProperty('truncated');
        expect(JSON.stringify(mid).length).toBe(midSize);

        getMacroQuotes.mockResolvedValueOnce(
            sized(MACRO_QUOTES_RESULT_MAX_CHARS + 500)
        );
        expect(await call()).toMatchObject({ truncated: true });
    });

    it('get_company_filings는 COMPANY_FILINGS_RESULT_MAX_CHARS 한도 — 4,000자 초과·한도 이내는 온전히, 초과는 절단된다', async () => {
        const sized = (n: number) => ({ a: 'x'.repeat(n - '{"a":""}'.length) });
        const exec = createToolExecutor({
            analysisModel: 'deepseek-v4.1-flash',
        });
        const call = () =>
            exec('get_company_filings', { symbol: 'IONQ' }, makeCtx());
        const midSize = Math.floor(
            (TOOL_RESULT_MAX_CHARS + COMPANY_FILINGS_RESULT_MAX_CHARS) / 2
        );
        getCompanyFilings.mockResolvedValueOnce(sized(midSize));
        const mid = await call();
        expect(mid).not.toHaveProperty('truncated');
        expect(JSON.stringify(mid).length).toBe(midSize);

        getCompanyFilings.mockResolvedValueOnce(
            sized(COMPANY_FILINGS_RESULT_MAX_CHARS + 500)
        );
        expect(await call()).toMatchObject({ truncated: true });
    });

    it('get_company_filings는 게스트에게도 열려 있다', async () => {
        getCompanyFilings.mockResolvedValueOnce({ available: true });
        const exec = createToolExecutor({
            analysisModel: 'deepseek-v4.1-flash',
        });
        expect(
            await exec(
                'get_company_filings',
                { symbol: 'IONQ' },
                { ...makeCtx(), userId: guestSubject('1.2.3.4') }
            )
        ).toEqual({ available: true });
    });

    it('get_guide는 게스트에게도 열려 있다', async () => {
        getGuide.mockResolvedValueOnce({ found: false });
        const exec = createToolExecutor({
            analysisModel: 'deepseek-v4.1-flash',
        });
        const result = await exec(
            'get_guide',
            { query: 'RSI' },
            { ...makeCtx(), userId: guestSubject('1.2.3.4') }
        );
        expect(result).toEqual({ found: false });
    });

    describe('심볼 데이터 수급(ensureSymbolData)은', () => {
        /**
         * 게이트는 실행부가 일괄로 걸지 않고 **툴이 직접 부른다**. 실행부의
         * 책임은 "턴당 심볼별 1회로 접히고 절대 reject하지 않는" 함수를 만들어
         * runtime에 실어 주는 것뿐이다.
         */
        function capture(): {
            exec: ReturnType<typeof createToolExecutor>;
            runtimes: ToolRuntime[];
        } {
            const runtimes: ToolRuntime[] = [];
            search.mockImplementation(
                async (_args: unknown, _ctx: unknown, runtime: ToolRuntime) => {
                    runtimes.push(runtime);
                    return { ok: true };
                }
            );
            return {
                exec: createToolExecutor({ analysisModel: 'm' as never }),
                runtimes,
            };
        }

        it('툴에 ensureSymbolData를 넘긴다', async () => {
            const { exec, runtimes } = capture();

            await exec('search_ticker', { query: 'a' }, makeCtx());

            expect(typeof runtimes[0]!.ensureSymbolData).toBe('function');
        });

        it('earlierAnalyses는 입력 런타임에서 툴 런타임으로 그대로 가고, 생략하면 키가 없다(공개 API)', async () => {
            const earlierAnalyses = [
                {
                    symbol: 'AAPL',
                    generatedAt: '2026-11-18T14:00:00.000Z',
                    analysis: {},
                    seq: 3,
                },
            ];
            const seen: ToolRuntime[] = [];
            search.mockImplementation(
                async (_args: unknown, _ctx: unknown, runtime: ToolRuntime) => {
                    seen.push(runtime);
                    return { ok: true };
                }
            );
            await createToolExecutor({
                analysisModel: 'm' as never,
                earlierAnalyses,
            })('search_ticker', { query: 'a' }, makeCtx());
            await createToolExecutor({ analysisModel: 'm' as never })(
                'search_ticker',
                { query: 'a' },
                makeCtx()
            );
            expect(seen[0]?.earlierAnalyses).toBe(earlierAnalyses);
            expect(seen[1]).not.toHaveProperty('earlierAnalyses');
        });

        it('allowUnofficialSources는 에이전트 기본이 true이고 옵션 false가 runtime에 실린다', async () => {
            const { exec, runtimes } = capture();
            await exec('search_ticker', { query: 'a' }, makeCtx());
            expect(runtimes[0]!.allowUnofficialSources).toBe(true);

            const strict: ToolRuntime[] = [];
            search.mockImplementation(
                async (_args: unknown, _ctx: unknown, runtime: ToolRuntime) => {
                    strict.push(runtime);
                    return { ok: true };
                }
            );
            await createToolExecutor(
                { analysisModel: 'm' as never },
                { allowUnofficialSources: false }
            )('search_ticker', { query: 'a' }, makeCtx());
            expect(strict[0]!.allowUnofficialSources).toBe(false);
        });

        it('substituteFreshTechnicalForOverall은 에이전트 기본이 true이고 옵션 false가 runtime에 실린다', async () => {
            const { exec, runtimes } = capture();
            await exec('search_ticker', { query: 'a' }, makeCtx());
            expect(runtimes[0]!.substituteFreshTechnicalForOverall).toBe(true);

            const strict: ToolRuntime[] = [];
            search.mockImplementation(
                async (_args: unknown, _ctx: unknown, runtime: ToolRuntime) => {
                    strict.push(runtime);
                    return { ok: true };
                }
            );
            await createToolExecutor(
                { analysisModel: 'm' as never },
                { substituteFreshTechnicalForOverall: false }
            )('search_ticker', { query: 'a' }, makeCtx());
            expect(strict[0]!.substituteFreshTechnicalForOverall).toBe(false);
        });

        it('refreshSymbolData: false면 ensureSymbolData가 아무것도 부르지 않는 no-op이다', async () => {
            const runtimes: ToolRuntime[] = [];
            search.mockImplementation(
                async (_args: unknown, _ctx: unknown, runtime: ToolRuntime) => {
                    runtimes.push(runtime);
                    return { ok: true };
                }
            );
            const exec = createToolExecutor(
                { analysisModel: 'm' as never },
                { refreshSymbolData: false }
            );
            await exec('search_ticker', { query: 'a' }, makeCtx());

            await expect(
                runtimes[0]!.ensureSymbolData('LAES')
            ).resolves.toBeUndefined();

            expect(ensureSymbolNewsFresh).not.toHaveBeenCalled();
        });

        it('옵션을 안 주면(에이전트) 기본으로 수급한다', async () => {
            ensureSymbolNewsFresh.mockResolvedValue({
                refreshed: true,
                changedCount: 0,
            });
            const { exec, runtimes } = capture();
            await exec('search_ticker', { query: 'a' }, makeCtx());
            await runtimes[0]!.ensureSymbolData('LAES');
            expect(ensureSymbolNewsFresh).toHaveBeenCalledOnce();
        });

        it('같은 턴에서 같은 심볼은 한 번만 수급한다', async () => {
            ensureSymbolNewsFresh.mockResolvedValue({
                refreshed: true,
                changedCount: 0,
            });
            const { exec, runtimes } = capture();
            await exec('search_ticker', { query: 'a' }, makeCtx());

            await runtimes[0]!.ensureSymbolData('LAES');
            await runtimes[0]!.ensureSymbolData('laes');

            expect(ensureSymbolNewsFresh).toHaveBeenCalledOnce();
            expect(ensureSymbolNewsFresh).toHaveBeenCalledWith('LAES');
        });

        it('턴이 다르면 다시 수급한다', async () => {
            ensureSymbolNewsFresh.mockResolvedValue({
                refreshed: true,
                changedCount: 0,
            });
            const a = capture();
            await a.exec('search_ticker', { query: 'a' }, makeCtx());
            const b = capture();
            await b.exec('search_ticker', { query: 'a' }, makeCtx());

            await a.runtimes[0]!.ensureSymbolData('LAES');
            await b.runtimes[0]!.ensureSymbolData('LAES');

            expect(ensureSymbolNewsFresh).toHaveBeenCalledTimes(2);
        });

        /**
         * 거절을 캐시에 남기면 한 번의 실패가 그 턴의 해당 심볼 전체를 오염시켜,
         * 이후 모든 툴이 같은 rejected promise를 다시 await한다.
         */
        it('수급이 실패해도 reject하지 않고, 같은 턴의 다음 호출도 오염되지 않는다', async () => {
            const errorSpy = vi
                .spyOn(console, 'error')
                .mockImplementation(() => {});
            ensureSymbolNewsFresh.mockRejectedValue(new Error('boom'));
            const { exec, runtimes } = capture();
            await exec('search_ticker', { query: 'a' }, makeCtx());

            await expect(
                runtimes[0]!.ensureSymbolData('LAES')
            ).resolves.toBeUndefined();
            await expect(
                runtimes[0]!.ensureSymbolData('LAES')
            ).resolves.toBeUndefined();

            errorSpy.mockRestore();
        });
    });
});

describe('결과 상한 옵션(resultCaps)', () => {
    const caps = {
        standard: 9_000,
        bars: BARS_RESULT_MAX_CHARS,
        aggregate: 9_000,
        economy: 9_000,
        investorFlows: 9_000,
        guide: 9_000,
        macroQuotes: 9_000,
        companyFilings: 9_000,
        xPosts: 9_000,
        indexHistory: 9_000,
        swingHistory: 9_000,
        priceStats: 9_000,
        analystViews: 9_000,
        news: 9_000,
        fundamentals: 9_000,
        webSearch: 9_000,
        watchlist: 9_000,
        cachedAnalysis: 20_000,
        cachedAnalysisBudget: 20_000,
    };
    const big = (chars: number) => ({ blob: 'x'.repeat(chars) });

    beforeEach(() => {
        vi.clearAllMocks();
        vi.stubEnv('BRAVE_SEARCH_API_KEY', '');
    });
    afterEach(() => vi.unstubAllEnvs());

    it('기본(에이전트) 상한에서는 5,000자 결과가 잘린다', async () => {
        search.mockResolvedValue(big(5_000));
        const exec = createToolExecutor({ analysisModel: 'm' as never });
        const result = (await exec(
            'search_ticker',
            { query: 'a' },
            makeCtx()
        )) as {
            truncated?: boolean;
        };
        expect(result.truncated).toBe(true);
    });

    it('더 높은 standard 상한을 주면 같은 결과가 그대로 나간다', async () => {
        search.mockResolvedValue(big(5_000));
        const exec = createToolExecutor(
            { analysisModel: 'm' as never },
            { resultCaps: caps }
        );
        const result = await exec('search_ticker', { query: 'a' }, makeCtx());
        expect(result).toEqual(big(5_000));
    });

    it('상한을 넘으면 여전히 잘린다', async () => {
        search.mockResolvedValue(big(12_000));
        const exec = createToolExecutor(
            { analysisModel: 'm' as never },
            { resultCaps: caps }
        );
        const result = (await exec(
            'search_ticker',
            { query: 'a' },
            makeCtx()
        )) as {
            truncated?: boolean;
        };
        expect(result.truncated).toBe(true);
    });

    it('분석 결과는 cachedAnalysis 상한을 쓴다', async () => {
        getCachedAnalysis.mockResolvedValue(big(15_000));
        const exec = createToolExecutor(
            { analysisModel: 'm' as never },
            { resultCaps: caps }
        );
        const result = await exec(
            'get_cached_analysis',
            { symbol: 'AAPL', tab: 'technical' },
            makeCtx()
        );
        expect(result).toEqual(big(15_000));
    });

    it('web_search는 standard가 아니라 webSearch 상한을 쓴다', async () => {
        // 상위 두 결과의 발췌까지 실린 결과가 standard(4,000자) 상한에 잘리면 두 번째 발췌가 미리보기로 무너진다.
        const { webSearchTool } =
            await import('@/features/agent-tools/server/tools/webSearch');
        vi.mocked(webSearchTool).mockResolvedValue(big(8_500));
        vi.stubEnv('BRAVE_SEARCH_API_KEY', 'k');
        const exec = createToolExecutor(
            { analysisModel: 'm' as never },
            { resultCaps: { ...caps, standard: 4_000, webSearch: 9_000 } }
        );
        expect(await exec('web_search', { query: 'a' }, makeCtx())).toEqual(
            big(8_500)
        );
    });

    it('get_economy는 aggregate가 아니라 economy 상한을 쓴다', async () => {
        // 지표에 최대 80건 캘린더까지 실린 결과가 종합 도구 상한(aggregate)에
        // 잘리면 앞부분 미리보기 덩어리로 무너진다.
        getEconomy.mockResolvedValue(big(12_000));
        const exec = createToolExecutor(
            { analysisModel: 'm' as never },
            { resultCaps: { ...caps, aggregate: 9_000, economy: 15_000 } }
        );
        const result = await exec('get_economy', {}, makeCtx());
        expect(result).toEqual(big(12_000));
    });

    it.each([
        ['get_etf_profile', reference.etfProfile],
        ['get_intraday_window_stats', reference.windowStats],
    ])('%s는 standard가 아니라 aggregate 상한을 쓴다', async (name, tool) => {
        const exec = createToolExecutor(
            { analysisModel: 'm' as never },
            { resultCaps: { ...caps, standard: 4_000, aggregate: 6_000 } }
        );
        tool.mockResolvedValue(big(5_500));
        expect(await exec(name, { symbol: 'SOXL' }, makeCtx())).toEqual(
            big(5_500)
        );
        tool.mockResolvedValue(big(6_500));
        expect(await exec(name, { symbol: 'SOXL' }, makeCtx())).toMatchObject({
            truncated: true,
        });
    });

    it('get_market_calendar는 economy 상한을, get_market_movers는 standard 상한을 쓴다', async () => {
        const exec = createToolExecutor(
            { analysisModel: 'm' as never },
            { resultCaps: { ...caps, standard: 4_000, economy: 15_000 } }
        );
        reference.calendar.mockResolvedValue(big(12_000));
        expect(
            await exec('get_market_calendar', { kind: 'earnings' }, makeCtx())
        ).toEqual(big(12_000));
        reference.movers.mockResolvedValue(big(4_500));
        expect(
            await exec('get_market_movers', { kind: 'gainers' }, makeCtx())
        ).toMatchObject({ truncated: true });
    });

    it('get_news는 standard가 아니라 news 상한을 쓴다', async () => {
        // 4,000자 기본 상한에서는 항목 8~10건 결과가 앞부분 미리보기 덩어리로 무너졌다.
        getNews.mockResolvedValue(big(7_000));
        const exec = createToolExecutor(
            { analysisModel: 'm' as never },
            { resultCaps: { ...caps, standard: 4_000, news: 8_000 } }
        );
        const result = await exec('get_news', { symbol: 'AAPL' }, makeCtx());
        expect(result).toEqual(big(7_000));
    });

    it('get_news도 news 상한을 넘으면 잘린다', async () => {
        getNews.mockResolvedValue(big(9_000));
        const exec = createToolExecutor(
            { analysisModel: 'm' as never },
            { resultCaps: { ...caps, standard: 4_000, news: 8_000 } }
        );
        const result = (await exec(
            'get_news',
            { symbol: 'AAPL' },
            makeCtx()
        )) as { truncated?: boolean };
        expect(result.truncated).toBe(true);
    });

    it('get_price_stats는 standard가 아니라 priceStats 상한을 쓴다', async () => {
        // 4,000자 기본 상한에서는 세 주체 + 상관계수 결과가 앞부분 미리보기 덩어리로 무너진다.
        getPriceStats.mockResolvedValue(big(10_500));
        const exec = createToolExecutor(
            { analysisModel: 'm' as never },
            { resultCaps: { ...caps, standard: 4_000, priceStats: 11_000 } }
        );
        expect(
            await exec('get_price_stats', { symbols: ['AAPL'] }, makeCtx())
        ).toEqual(big(10_500));
        getPriceStats.mockResolvedValue(big(11_500));
        expect(
            await exec('get_price_stats', { symbols: ['AAPL'] }, makeCtx())
        ).toMatchObject({ truncated: true });
    });

    it('get_fundamentals는 standard가 아니라 fundamentals 상한을 쓴다', async () => {
        getFundamentals.mockResolvedValue(big(4_500));
        const exec = createToolExecutor(
            { analysisModel: 'm' as never },
            { resultCaps: { ...caps, standard: 4_000, fundamentals: 5_000 } }
        );
        expect(
            await exec('get_fundamentals', { symbol: 'AAPL' }, makeCtx())
        ).toEqual(big(4_500));
        getFundamentals.mockResolvedValue(big(5_500));
        expect(
            await exec('get_fundamentals', { symbol: 'AAPL' }, makeCtx())
        ).toMatchObject({ truncated: true });
    });
});
