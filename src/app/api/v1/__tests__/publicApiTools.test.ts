vi.mock('@/entities/news-article/server/ensureSymbolNewsFresh', () => ({
    ensureSymbolNewsFresh: vi.fn(),
}));
vi.mock('@/features/agent-tools/server/tools/searchTicker', () => ({
    searchTickerTool: vi.fn(),
}));
vi.mock('@/features/agent-tools/server/tools/getQuote', () => ({
    getQuoteTool: vi.fn(),
}));
vi.mock('@/features/agent-tools/server/tools/getBarsIndicators', () => ({
    getBarsIndicatorsTool: vi.fn(),
}));
vi.mock('@/features/agent-tools/server/tools/getCachedAnalysis', () => ({
    getCachedAnalysisTool: vi.fn(),
}));
vi.mock('@/features/agent-tools/server/tools/getNews', () => ({
    getNewsTool: vi.fn(),
}));
vi.mock('@/features/agent-tools/server/tools/getOptionsSummary', () => ({
    getOptionsSummaryTool: vi.fn(),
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
vi.mock('@/features/agent-tools/server/freshAnalysis/runFreshAnalysis', () => ({
    runFreshAnalysisTool: vi.fn(),
}));
vi.mock('@/features/agent-tools/server/tools/webSearch', () => ({
    webSearchTool: vi.fn(),
}));
vi.mock('@/features/agent-tools/server/tools/getFundamentals', () => ({
    getFundamentalsTool: vi.fn(),
}));
vi.mock('@/features/agent-tools/server/tools/getMarketOverview', () => ({
    getMarketOverviewTool: vi.fn(),
}));
vi.mock('@/features/agent-tools/server/tools/getEconomy', () => ({
    getEconomyTool: vi.fn(),
}));
vi.mock('@/features/agent-tools/server/tools/getCongressTrades', () => ({
    getCongressTradesTool: vi.fn(),
}));
vi.mock('@/features/agent-tools/server/tools/getInvestorFlows', () => ({
    getInvestorFlowsTool: vi.fn(),
}));
vi.mock('@/features/agent-tools/server/tools/getGuide', () => ({
    getGuideTool: vi.fn(),
}));
vi.mock('@/features/agent-tools/server/tools/getAnalystViews', () => ({
    getAnalystViewsTool: vi.fn(),
}));
vi.mock('@/features/agent-tools/server/tools/getMacroQuotes', () => ({
    getMacroQuotesTool: vi.fn(),
}));
vi.mock('@/features/agent-tools/server/tools/getCompanyFilings', () => ({
    getCompanyFilingsTool: vi.fn(),
}));

import { CYCLE_LOOKBACK_BARS, selectToolSetSpecs } from '@y0ngha/siglens-core';
import {
    findPublicApiToolSpec,
    isPublicApiOnlyTool,
    PUBLIC_API_EXCLUDED_TOOLS,
    PUBLIC_API_ONLY_TOOL_SPECS,
    PUBLIC_API_FRESH_ANALYSIS_TOOL,
    publicApiToolNames,
    publicApiToolSpecs,
} from '@/app/api/v1/publicApiTools';
import { PUBLIC_TOOL_TEXTS } from '@/app/api/v1/publicToolTexts';
import { CHART_DATA_INDICATOR_NAMES } from '@/entities/bars/lib/chartDataIndicators';
import { API_KNOWN_MODELS } from '@/entities/siglens-api-key/lib/apiModels';
import { renderChartDataNotes } from '@/entities/siglens-api-key/lib/buildSkillMarkdown';
import { availableToolNames } from '@/features/agent-tools/server/createToolExecutor';
import { SIGLENS_AGENT_TOOL_SET } from '@/features/agent-tools/spec/agentToolSet';
import { TIMEFRAMES } from '@/shared/config/market';
import {
    PUBLIC_API_CHART_DATA,
    PUBLIC_API_CHART_DATA_MEASURED_SIZES as MEASURED,
} from '@/shared/config/publicApi';

/** 노출하는 도구. 새 도구가 늘면 의도적으로 여기도 고친다. */
const EXPECTED_TOOLS = [
    'search_ticker',
    'get_quote',
    'get_bars_indicators',
    'get_cached_analysis',
    'get_news',
    'get_options_summary',
    'get_fundamentals',
    'get_company_filings',
    'get_market_overview',
    'get_economy',
    'get_congress_trades',
    'get_investor_flows',
    'get_guide',
    'get_my_portfolio',
    'run_fresh_analysis',
];

describe('publicApiToolNames', () => {
    afterEach(() => vi.unstubAllEnvs());

    it('데이터 도구 14개와 BYOK 분석 도구를 정확히 노출한다', () => {
        expect([...publicApiToolNames()].toSorted()).toEqual(
            EXPECTED_TOOLS.toSorted()
        );
    });

    it('에이전트의 모든 도구는 노출 목록과 제외 목록 중 정확히 하나에 있다', () => {
        const names = SIGLENS_AGENT_TOOL_SET.tools.map(tool => tool.name);
        const misplaced = names.filter(
            name =>
                Object.hasOwn(PUBLIC_TOOL_TEXTS, name) ===
                PUBLIC_API_EXCLUDED_TOOLS.has(name)
        );
        expect(misplaced).toEqual([]);
    });

    it('제외 목록은 web_search, Yahoo 전용 도구 둘, X 글 도구, 테마·지수 통계·스윙 이력·가격 통계 도구, 표시 전용 show_chart, siglens가 소유한 도구뿐이다(run_fresh_analysis는 BYOK 전용 구현으로 노출한다)', () => {
        expect([...PUBLIC_API_EXCLUDED_TOOLS]).toEqual([
            'web_search',
            'get_analyst_views',
            'get_macro_quotes',
            'get_x_posts',
            'get_theme_snapshot',
            'get_index_history_stats',
            'get_swing_history',
            'get_price_stats',
            'show_chart',
            'get_my_watchlist',
            'propose_price_alert',
            'scan_symbols',
            'get_market_expectations',
            'get_market_report',
            'get_market_issue',
            'get_etf_profile',
            'get_market_movers',
            'get_market_calendar',
            'get_intraday_window_stats',
            'calculate',
        ]);
    });

    it.each([
        'get_my_watchlist',
        'propose_price_alert',
        'scan_symbols',
        'get_market_expectations',
        'get_market_report',
        'get_market_issue',
    ])(
        '%s는 siglens가 소유한 도구라 API 목록·스펙에 나가지 않는다(관심종목 읽기는 별도 결정, 제안 카드는 API에 의미가 없고, 스캔은 호출 1회가 종목 수십 개를 읽고, 시장 기대는 예측시장·선물 값을, 시장 글과 이슈는 시세·매매동향 스냅샷과 외부 기사 링크를 제3자에게 재배포하게 된다)',
        name => {
            expect(PUBLIC_API_EXCLUDED_TOOLS.has(name)).toBe(true);
            expect(publicApiToolNames().has(name)).toBe(false);
            expect(findPublicApiToolSpec(name)).toBeUndefined();
            expect(publicApiToolSpecs().map(spec => spec.name)).not.toContain(
                name
            );
        }
    );

    it.each([
        'get_etf_profile',
        'get_market_movers',
        'get_market_calendar',
        'get_intraday_window_stats',
        'calculate',
    ])('새 도구 %s는 실행기에는 있어도 기본으로 노출하지 않는다', name => {
        expect(availableToolNames().has(name)).toBe(true);
        expect(PUBLIC_API_EXCLUDED_TOOLS.has(name)).toBe(true);
        expect(Object.hasOwn(PUBLIC_TOOL_TEXTS, name)).toBe(false);
        expect(publicApiToolNames().has(name)).toBe(false);
        expect(findPublicApiToolSpec(name)).toBeUndefined();
        expect(publicApiToolSpecs().map(spec => spec.name)).not.toContain(name);
    });

    it.each(['get_analyst_views', 'get_macro_quotes'])(
        '%s는 실행기에는 있어도 API 목록·스펙에서 빠진다',
        name => {
            expect(availableToolNames().has(name)).toBe(true);
            expect(publicApiToolNames().has(name)).toBe(false);
            expect(findPublicApiToolSpec(name)).toBeUndefined();
            expect(publicApiToolSpecs().map(spec => spec.name)).not.toContain(
                name
            );
        }
    );

    it('검색 키가 있어 에이전트에선 web_search가 켜져도 API에는 나가지 않는다', () => {
        vi.stubEnv('BRAVE_SEARCH_API_KEY', 'brave-test-key');
        expect(publicApiToolNames().has('web_search')).toBe(false);
        expect(publicApiToolNames().has('run_fresh_analysis')).toBe(true);
    });
});

/** 에이전트 도구 모음 전체의 공급자용 명세(루프 전용 필드를 뺀 것). */
const AGENT_SPECS = selectToolSetSpecs(
    SIGLENS_AGENT_TOOL_SET,
    new Set(SIGLENS_AGENT_TOOL_SET.tools.map(tool => tool.name))
);

describe('publicApiToolSpecs', () => {
    it('모든 노출 도구에 에이전트 명세가 있다(스펙 없는 실행기가 조용히 사라지지 않는다) — 공개 API 전용 도구는 그 뒤에 더해진다', () => {
        expect(publicApiToolSpecs()).toHaveLength(
            publicApiToolNames().size + PUBLIC_API_ONLY_TOOL_SPECS.length
        );
    });

    it('에이전트 도구 모음과 순서가 같고, 인자 이름·필수 목록은 run_fresh_analysis의 model만 빼고 그대로다', () => {
        const expected = AGENT_SPECS.filter(spec =>
            EXPECTED_TOOLS.includes(spec.name)
        );
        const actual = publicApiToolSpecs().filter(
            spec => !isPublicApiOnlyTool(spec.name)
        );
        const shape = (spec: (typeof actual)[number]) => ({
            name: spec.name,
            costClass: spec.costClass,
            required: spec.inputSchema.required,
            arguments: Object.keys(spec.inputSchema.properties).filter(
                name => name !== 'model'
            ),
        });
        expect(actual.map(shape)).toEqual(expected.map(shape));
    });

    it('설명은 에이전트 명세가 아니라 외부용 글이다', () => {
        for (const spec of publicApiToolSpecs().filter(
            candidate => !isPublicApiOnlyTool(candidate.name)
        ))
            expect(spec.description).toBe(
                PUBLIC_TOOL_TEXTS[spec.name]?.description
            );
    });

    it('설명과 인자 설명 어디에도 API에 없는 에이전트 도구 이름이 없다', () => {
        const exposed = new Set(publicApiToolSpecs().map(spec => spec.name));
        const hidden = SIGLENS_AGENT_TOOL_SET.tools
            .map(tool => tool.name)
            .filter(name => !exposed.has(name));
        expect(hidden).toContain('web_search');
        const published = JSON.stringify(publicApiToolSpecs());
        expect(hidden.filter(name => published.includes(name))).toEqual([]);
    });

    it('인자 설명은 덮어쓴 글이 있으면 그 글이고 없으면 에이전트 명세 그대로다', () => {
        const overridden = (name: string, argument: string) =>
            findPublicApiToolSpec(name)?.inputSchema.properties[argument]
                ?.description;
        const agentQuery = AGENT_SPECS.find(spec => spec.name === 'get_news')
            ?.inputSchema.properties.query?.description;
        expect(overridden('get_news', 'since')).toBe(
            PUBLIC_TOOL_TEXTS.get_news?.arguments?.since
        );
        expect(overridden('get_news', 'since')).not.toContain('## Now');
        expect(agentQuery).toBe(
            'Keep items whose title/summary has every word'
        );
        expect(overridden('get_news', 'query')).toBe(agentQuery);
    });

    it('덮어쓴 인자 설명은 실제로 있는 인자를 가리킨다', () => {
        const unknown = AGENT_SPECS.flatMap(spec =>
            Object.keys(PUBLIC_TOOL_TEXTS[spec.name]?.arguments ?? {})
                .filter(name => !(name in spec.inputSchema.properties))
                .map(name => `${spec.name}.${name}`)
        );
        expect(unknown).toEqual([]);
    });

    it.each(['get_cached_analysis', 'run_fresh_analysis'])(
        '%s는 에이전트 명세와 달리 웹이 여는 시간대 전부(주봉 포함)를 받는다',
        name => {
            const agent = AGENT_SPECS.find(spec => spec.name === name);
            expect(agent?.inputSchema.properties.timeframe?.enum).not.toContain(
                '1Week'
            );
            expect(
                findPublicApiToolSpec(name)?.inputSchema.properties.timeframe
                    ?.enum
            ).toEqual(TIMEFRAMES);
        }
    );

    it('get_bars_indicators의 시간대는 에이전트 명세 그대로다', () => {
        const agent = AGENT_SPECS.find(
            spec => spec.name === 'get_bars_indicators'
        );
        expect(
            findPublicApiToolSpec('get_bars_indicators')?.inputSchema.properties
                .timeframe?.enum
        ).toEqual(agent?.inputSchema.properties.timeframe?.enum);
    });
});

describe('get_bars_indicators의 공개 설명', () => {
    it('단계 전환이 없다는 말은 단계를 읽은 봉까지만 한다', () => {
        expect(PUBLIC_TOOL_TEXTS.get_bars_indicators?.description).toContain(
            `the stage before it (\`prevStage\`) and the bars since the change (\`barsSinceChange\`). Both are null when no change is found among the bars that have a stage, looking back at most ${CYCLE_LOOKBACK_BARS} bars.`
        );
    });
});

describe('run_fresh_analysis의 API 전용 스펙', () => {
    const core = AGENT_SPECS.find(
        spec => spec.name === PUBLIC_API_FRESH_ANALYSIS_TOOL
    )!;
    const api = findPublicApiToolSpec(PUBLIC_API_FRESH_ANALYSIS_TOOL)!;

    it('에이전트 명세에 선택 인자 model만 더한다(필수 목록·추가 필드 금지는 그대로)', () => {
        expect(Object.keys(api.inputSchema.properties).toSorted()).toEqual(
            [...Object.keys(core.inputSchema.properties), 'model'].toSorted()
        );
        expect(api.inputSchema.required).toEqual(core.inputSchema.required);
        expect(api.inputSchema.additionalProperties).toBe(false);
        expect(api.costClass).toBe(core.costClass);
        expect(core.inputSchema.properties).not.toHaveProperty('model');
    });

    it('model 열거값은 로스터 전체(등급 무관)이고, 설명은 어느 모델이든 사용자 키로 생성한다고 말한다', () => {
        const model = api.inputSchema.properties.model;
        expect(model.enum).toEqual([...API_KNOWN_MODELS]);
        expect(model.enum).toContain('claude-haiku-5-5');
        expect(model.enum).toContain('claude-opus-5-5');
        expect(model.description).toContain('your own provider key');
        expect(model.description).not.toContain('premium');
        expect(api.description).not.toContain('premium');
    });

    it('설명은 에이전트용 문구("턴당 3회")가 아니라 BYOK·ai 한도를 말한다', () => {
        expect(core.description).toContain('at most 3 per turn');
        expect(api.description).not.toContain('at most 3 per turn');
        expect(api.description).toContain('YOUR registered LLM key');
    });

    it('listing과 단건 조회가 같은 스펙을 준다', () => {
        expect(
            publicApiToolSpecs().find(
                spec => spec.name === PUBLIC_API_FRESH_ANALYSIS_TOOL
            )
        ).toEqual(api);
    });
});

describe('findPublicApiToolSpec', () => {
    it('노출 도구는 스펙을 돌려준다', () => {
        expect(findPublicApiToolSpec('get_quote')?.name).toBe('get_quote');
        expect(findPublicApiToolSpec('run_fresh_analysis')?.name).toBe(
            'run_fresh_analysis'
        );
    });

    it.each(['web_search', 'no_such_tool', ''])('%j는 undefined', name => {
        expect(findPublicApiToolSpec(name)).toBeUndefined();
    });
});

describe('get_chart_data (공개 API 전용 도구)', () => {
    const spec = findPublicApiToolSpec(PUBLIC_API_CHART_DATA.tool)!;

    it('에이전트 실행기·도구 모음에는 없고 API 목록에만 있다', () => {
        expect(publicApiToolNames().has(PUBLIC_API_CHART_DATA.tool)).toBe(
            false
        );
        expect(
            AGENT_SPECS.some(s => s.name === PUBLIC_API_CHART_DATA.tool)
        ).toBe(false);
        expect(publicApiToolSpecs().map(s => s.name)).toContain(
            PUBLIC_API_CHART_DATA.tool
        );
        expect(isPublicApiOnlyTool(PUBLIC_API_CHART_DATA.tool)).toBe(true);
        expect(isPublicApiOnlyTool('get_quote')).toBe(false);
    });

    it('symbol·timeframe은 필수이고 indicators·bars는 선택, 추가 필드는 금지다', () => {
        expect(spec.inputSchema.required).toEqual(['symbol', 'timeframe']);
        expect(spec.inputSchema.additionalProperties).toBe(false);
        expect(Object.keys(spec.inputSchema.properties).toSorted()).toEqual([
            'bars',
            'indicators',
            'symbol',
            'timeframe',
        ]);
    });

    // get_chart_data offers every chart timeframe: the provider timeframes plus 1Week
    // (core builds weekly bars from daily history inside fetchBarsWithIndicators). 1Month
    // is a bar get_bars_indicators builds for the agent and exists on that tool alone.
    it('timeframe 열거값은 get_bars_indicators의 제공자 타임프레임에 1Week를 더한 것이고, 월봉은 없다', () => {
        const core = AGENT_SPECS.find(s => s.name === 'get_bars_indicators')!;
        const coreEnum = core.inputSchema.properties.timeframe.enum ?? [];
        expect(coreEnum).toEqual(expect.arrayContaining(['1Week', '1Month']));
        const providerTimeframes = coreEnum.filter(
            t => t !== '1Week' && t !== '1Month'
        );
        expect(spec.inputSchema.properties.timeframe.enum).toEqual([
            ...providerTimeframes,
            '1Week',
        ]);
        expect(spec.inputSchema.properties.timeframe.enum).not.toContain(
            '1Month'
        );
    });

    it('bars는 1..500 정수이고 설명에 기본값이 있다', () => {
        const bars = spec.inputSchema.properties.bars;
        expect(bars.type).toBe('integer');
        expect(bars.minimum).toBe(1);
        expect(bars.maximum).toBe(500);
        expect(bars.description).toContain('default 100');
    });

    it('indicators 원소 열거값은 all과 지표 이름 전체다', () => {
        const items = spec.inputSchema.properties.indicators.items;
        expect(items?.enum).toEqual(['all', ...CHART_DATA_INDICATOR_NAMES]);
    });

    it('측정 크기는 기본/최대 봉 수에서 잰 값이고 모두 안전 상한 안이며, 문서 문구가 그 값을 그대로 쓴다', () => {
        expect(MEASURED.shortBars).toBe(PUBLIC_API_CHART_DATA.defaultBars);
        expect(MEASURED.longBars).toBe(PUBLIC_API_CHART_DATA.maxBars);
        for (const size of [
            MEASURED.equity.short,
            MEASURED.equity.long,
            MEASURED.lowPricedCrypto.short,
            MEASURED.lowPricedCrypto.long,
        ])
            expect(size).toBeLessThan(PUBLIC_API_CHART_DATA.maxResponseChars);
        const note = renderChartDataNotes().join('\n');
        for (const size of [
            MEASURED.equity.short,
            MEASURED.equity.long,
            MEASURED.lowPricedCrypto.short,
            MEASURED.lowPricedCrypto.long,
        ])
            expect(note).toContain(size.toLocaleString('en-US'));
        expect(note).toContain(`${MEASURED.shortBars} bars`);
        expect(note).toContain(`${MEASURED.longBars} bars`);
    });

    it('설명이 1Week 봉의 의미(월요일 UTC 시작, 진행 중인 주)를 말한다', () => {
        expect(spec.description).toContain('Monday 00:00 UTC');
        expect(spec.description).toContain('unfinished week');
        expect(spec.description).toContain('aggregates from daily bars');
    });

    it('설명이 smc 구간 앞 항목의 규칙(null 인덱스, startsBeforeWindow)을 말한다', () => {
        expect(spec.description).toContain('startsBeforeWindow: true');
        expect(spec.description).toContain('ALL fall before the window');
    });
});
