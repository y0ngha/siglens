import { CYCLE_LOOKBACK_BARS } from '@y0ngha/siglens-core';
import { FRESH_ANALYSIS_DEADLINE_SECONDS } from '@/shared/config/freshAnalysisDeadline';

/** 공개 API가 도구 하나를 설명하는 글. */
export interface PublicToolText {
    /** 도구 설명. `GET /tools`, OpenAPI 문서, SKILL.md에 그대로 나간다. */
    readonly description: string;
    /** 인자 설명 덮어쓰기(인자 이름 → 설명). 없는 인자는 에이전트 명세의 설명을 쓴다. */
    readonly arguments?: Readonly<Record<string, string>>;
}

/** `outlook`은 재배포할 수 없는 출처라 전체 출시 상태에서는 늘 null이다(`readOutlookField`). 두 상태에서 모두 맞는 문장으로 적는다. */
const OUTLOOK_NOTE =
    '- `outlook`, when it is not null, is what markets expect of the next big scheduled event: `event`, its `topOutcome` with `prob` in percent, and `sourceKind`. Only `futures` means priced in; `prediction_market` is what bettors think.';

const TIMEFRAME_FOR_ANALYSIS =
    'Bar interval of the analysis, for technical and overall only. Default 1Day.';

/**
 * 공개 API가 내보내는 에이전트 도구와 그 외부용 설명. **이 목록이 곧 공개 계약의 노출 목록이다**(`publicApiToolNames`):
 * 여기 없는 에이전트 도구는 REST와 문서에 나가지 않는다(지정 회원 전용 상태의 MCP가 더 여는 도구는 `ownerOnlyTools.ts`에
 * 따로 있다). 새 도구를 내보내려면 `PUBLIC_API_EXCLUDED_TOOLS` 주석의 감사 기준으로 먼저 확인하고 설명을 적는다.
 *
 * 에이전트 명세의 설명을 그대로 쓰지 않는 이유는 그 글이 사이트 안 챗 모델에게 주는 답변 규칙이기 때문이다. API에 없는
 * 도구(`web_search` 등)를 부르라고 하고, 턴당 횟수처럼 API에 없는 제약을 말한다. 여기서는 무엇을 돌려주고 값을 어떻게
 * 읽는지만 적는다. 에이전트 도구가 결과 필드를 바꾸면 이 글에 적힌 필드도 함께 확인한다.
 */
export const PUBLIC_TOOL_TEXTS: Readonly<Record<string, PublicToolText>> = {
    search_ticker: {
        description:
            'Find ticker symbols by company name or partial symbol, in Korean or English. Start here when you have a name instead of a symbol: tools that take a symbol expect the SIGLENS form (AAPL, 005930.KS, BTCUSD). If a Korean spelling finds nothing, try the English name or the ticker.',
    },
    get_quote: {
        description: [
            'Latest price and day change for up to 3 symbols.',
            '',
            '- `ranking`, for two or more symbols, orders them by the day change of the regular quote (`byChangePct`, highest first), not by `dayMarket`. `tied` groups names with the same value, and `unranked` names those without one.',
            '- `quoteDelayMinutes` above 0 means the quote is delayed by that many minutes, as Korean stocks are.',
            '- `asOf` is the time of the quote or, when `asOfIsFetchTime` is true, the time SIGLENS fetched it.',
            '- `resolvedName` and `resolvedSymbol` name the instrument that was priced. It can differ from the one you meant, for example an ETF instead of an index, or another share class.',
            '- `symbolCorrectedFrom` appears when a Korean suffix was corrected (.KS is KOSPI, .KQ is KOSDAQ).',
            '- `dayMarket` appears on US stocks and ETFs only while the overnight session before a US trading day is open (20:00 to 04:00 New York time). It holds the last trade of that session, not an official close, and is null when there is none.',
        ].join('\n'),
    },
    get_bars_indicators: {
        description: [
            'Recent price bars for one symbol with the latest reading of them: indicator values and their overbought or oversold zones, detected signals, trend state, recent candle patterns, and `derived` figures (percent changes, highs and lows with dates, volume against its average, ATR, distance from moving averages, moving-average crosses). For indicator values over time, use get_chart_data.',
            '',
            '- Keys such as `20bars` count bars of the requested timeframe: 20 sessions on 1Day, 20 hours on 1Hour. `calendarChange` (1Day only) goes by calendar months and a year.',
            '- `high` and `low` are intraday extremes. `highClose` and `lowClose` are on a closing basis.',
            '- `lastBarInProgress: true` means the last bar is not finished, so its close is the latest price and not a final close. On 1Week and 1Month that can be the last daily close. That bar carries `forming: true`. `lastCompletedClose` (1Day only) is the last session close, with the direction `d` of that finished bar.',
            `- \`d\` on a bar is its direction, close against open: \`up\`, \`down\` or \`flat\` (open equals close). On a bar with \`forming: true\` it is the direction so far. \`derived.maPosition\` lists the moving averages the price is above, below or at, and \`derived.maAlignment\` gives the order of MA5, MA20 and MA60 with the stage of that cycle, the stage before it (\`prevStage\`) and the bars since the change (\`barsSinceChange\`). Both are null when no change is found among the bars that have a stage, looking back at most ${CYCLE_LOOKBACK_BARS} bars.`,
            '- `divergences` lists the regular RSI divergences on the chart now, each with the date, price and RSI of its two swings. It is empty when there is none and null when the history is too short.',
            '- `derived.volumeVsAvg20` is null while the last bar is still filling. `volumeVsAvg20Completed` then gives the ratio of the last finished bar.',
            '- `sessions` (5Min to 1Hour) totals the last three sessions; its `volume` is null when the feed carries none, as for an index. `instrument` says whether the symbol is a stock, a coin or a fund, with the daily leverage multiple when it is known.',
            '- `confluence` scores from 0 to 100 how far the indicator groups agree (50 is neutral). `fearGreed` (1Day only) is the index of this symbol, not of the market. Both describe the current state and have no measured predictive edge.',
            '- `pullback` (1Day only) is a short-term oversold reading with its measured historical base rate. It is null when there is no reading or the history is too short.',
            '- 1Week and 1Month bars are built from about five years of daily bars at most. `t` is the first day of the period.',
            '- `notes`, when present, says why a field is null.',
        ].join('\n'),
        arguments: {
            timeframe: 'Bar interval. 1Day suits most questions.',
        },
    },
    get_cached_analysis: {
        description: [
            'Read a stored SIGLENS AI analysis of a symbol. It never generates one and costs nothing. `found: false` means there is none to read; run_fresh_analysis can then create a technical, overall, news or options analysis. `stale: true` marks an analysis that is out of date, and `generatedAt` says when it was made.',
            '',
            'For technical and overall, this reads only cached analyses made with the default SIGLENS model. `publicAnalysisAt` on a miss says that the site has a published one, which this API does not return. The other tabs read the analyses published on the site. An analysis you generated with run_fresh_analysis may therefore not show up here. Repeating run_fresh_analysis with the same arguments and `model` returns your result while it is still cached (a day at most, less for intraday timeframes). After that, the same call generates a new analysis with your LLM key.',
            '',
            'A technical `analysis` carries the trend, key levels, price targets, an action recommendation, chart and candle patterns, and strategy verdicts.',
            '',
            '- `sinceAnalysis`, when present, compares a technical analysis with the current price: the move since then, the levels broken, the state of the plan, and `levelLadder`, the levels above and below the price.',
            '- `notes`, when present, says that a level in `sinceAnalysis.levelsBroken` is already behind the current price.',
            '- `baseRate` on a pattern is null when it was not measured. `eventShare` is the share of past daily cases that reached the target before invalidation within 60 bars, and `placeboShare` is the same share for other dates. Only `verdict: "beats_placebo"` means the pattern did better than that comparison. `pooled: true` means the figures cover all chart patterns together.',
        ].join('\n'),
        arguments: {
            tab: 'Which analysis to read.',
            timeframe: TIMEFRAME_FOR_ANALYSIS,
        },
    },
    get_news: {
        description: [
            'News SIGLENS has already stored, for a symbol or for a market category. Each item has a title, summary, sentiment, price impact, source and link, and `tally` counts the sentiments. The call does not fetch new articles, so check `ageHours` before calling an item recent.',
            '',
            '- For a symbol, `priceMoves` lists the largest daily moves in the window with the headlines published before each close.',
            "- For a category, `digest` is SIGLENS's own summary of the feed, when there is one.",
            '- `itemsTrimmed` counts older items dropped to fit the size cap. Narrow the request with `query` to reach them.',
        ].join('\n'),
        arguments: {
            symbol: 'Ticker symbol. Omit it when you pass `category`.',
            category:
                'Market news category. Omit it when you pass `symbol`. With only `query`, every category is searched and `matchedCategories` lists the categories among the newest matches.',
            since: 'First day to include, YYYY-MM-DD, at most 30 days back. Default: the last 30 days for a symbol, 14 days for a category.',
        },
    },
    get_options_summary: {
        description: [
            'Options market summary for a symbol with listed options: at-the-money implied volatility, max pain, put/call ratio, the strikes with the most open interest and volume, the implied move, and the nearest expirations.',
            '',
            '- Implied volatility and the implied move are null when there are no live option quotes, for example outside market hours.',
            '- The put/call ratio is put open interest divided by call open interest.',
            '- Max pain is the strike with the smallest total payout to option holders at expiration. It is not a price forecast.',
            '- Open interest and volume are contract counts. Only `callMidPrice` and `putMidPrice` are option prices.',
        ].join('\n'),
    },
    get_fundamentals: {
        description: [
            'Fundamentals of a US or Korean stock (not crypto): profile, valuation, profitability, growth, financial health, the latest balance sheet, recent quarters, dividends, analyst ratings and price target, the next earnings date, and how the price moved after past reports.',
            '',
            '- `recentQuarters` is newest first. A `sec` block on a row is the figure as filed with the SEC and takes precedence over the EPS and revenue of that row.',
            '- `analystEstimate.period` says whether the estimate covers the fiscal year or a quarter.',
            '- `earningsDateConfirmed` is null when no source says whether the date is confirmed.',
            '- `balanceSheet` is as of `periodEnd`. Its cash includes short-term investments. `netCash.position` says net cash or net debt with short-term investments counted, unless `counts` is `provider net debt`: that is the figure as the provider gives it, which for a US stock counts cash alone. `netCash` is in its own `currency` as of `periodEnd`. `cashOnly` appears when counting cash alone gives a different side. Each `amount` is the gap between debt and cash, not a cash balance.',
            '- `earningsWhen` puts the next report date in words, counted from `from`, the current date at the exchange.',
            '- `dividends.trailing12mAmount` can include special dividends. For Korean stocks, `annualReported` is the annual dividend reported to DART and `yieldOnLastClosePct` is its yield on the last close.',
            '- For Korean stocks, `valuation.basis` says which statements and share counts P/E and P/B use.',
            '- `earningsReactions` runs from the close before the report date to the close of the session after it.',
            '- `notes` and `valuation.nullReason` say why a field is null.',
        ].join('\n'),
    },
    get_company_filings: {
        description: [
            'Recent SEC filings of a US-listed company (8-K, 8-K/A and, for foreign issuers, 6-K) and the text of one of them: earnings releases, contracts, acquisitions, financings, executive changes.',
            '',
            'Call it without `accession` to list recent filings with the form, date, 8-K item codes, headline and link. Then pass an `accession` from that list to read that filing. `truncated: true` means only the opening part of the text is returned.',
            '',
            '`available: false` with reason `no_sec_filer` means there is nothing to list for the symbol: Korean stocks and crypto do not file with the SEC, and these reports are carried for operating companies only, so funds are not covered. A symbol SIGLENS identifies as a fund (ETFs and ETNs) gets this reason with `notes` saying so; a fund it does not identify can come back as `provider_failed`.',
        ].join('\n'),
        arguments: {
            accession:
                'Accession number copied from the list, for example 0001193125-26-461016. Omit it to list recent filings.',
        },
    },
    get_market_overview: {
        description: [
            "Snapshot of the US, Korean or crypto market: fear and greed index with its factors and past values, index levels, sector performance, SIGLENS's market `briefing` when there is one, and `sectorSignals`, a scan for technical signals such as a golden cross, an RSI divergence or a squeeze.",
            '',
            '- The snapshot is cached for up to an hour, index `price` included. Use get_quote for a current price. `lastClose` and `lastCloseDate`, when present, are the last official close.',
            '- In `sectorSignals`, `countsBySector` counts every flagged symbol and `topSignals` lists only the first ones, so do not read it as the whole scan.',
            '- `sectorBreadth` counts sector ETFs, not stocks.',
            '- For crypto, the scan covers a curated list of coins and `countsBySector` groups them by kind. `fearGreed`, `sectors` and `sectorBreadth` are empty.',
            "- `latestArticle` and `activeIssues` (US only) link to SIGLENS's latest market article and the issues it follows.",
            OUTLOOK_NOTE,
        ].join('\n'),
    },
    get_economy: {
        description: [
            'Macro data for the United States or South Korea: indicators with the change from the previous release, and an economic calendar. The US result also has Treasury yields with the 2s10s spread, and the SIGLENS macro briefing when there is one. Korea has neither.',
            '',
            '- `treasury.date` is the date of the yields and can differ from the date of the indicators.',
            '- `calendar.coverage` is the span of the calendar, and `calendar.omitted` counts the events left out of it by impact. Without `from` and `to` it covers the coming weeks.',
            '- Pass both `from` and `to` to read another period. That call returns only the calendar.',
            '- Months ahead, the calendar holds only major events, so an empty range can mean that nothing is scheduled yet.',
            OUTLOOK_NOTE,
        ].join('\n'),
        arguments: {
            country: 'Which economy. Default us.',
        },
    },
    get_congress_trades: {
        description:
            'Disclosed trades in a US stock by members of the US Senate and House, with a summary of buying and selling. US stocks only. For company insiders, use get_investor_flows.',
    },
    get_investor_flows: {
        description: [
            'Investor flows of a US or Korean stock: who is buying, selling, shorting or diluting it. Returns a scorecard with a composite score, a score per axis (institutions, insiders, 5% holders, short sellers, dilution), the signals behind them, and the date of every source.',
            '',
            'US stocks also return the largest 13F holders and their quarterly change, 13F option positions, insider trades (Form 4), proposed sales (Form 144), 13D and 13G filings, offering filings, FINRA short interest and short volume, fails to deliver, Reg SHO threshold status and a short-squeeze score. Korean stocks return DART disclosures instead: 5% holder reports, executive and major-shareholder reports, and trading plans.',
            '',
            '- The data is lagged. 13F is quarterly and filed up to about 45 days after the quarter ends, Form 4 comes about two business days after a trade, and short interest is published twice a month. Use the dates in the result.',
            '- An axis marked insufficient has no data. That is not the same as neutral.',
            '- Form 144 is a notice of intent to sell. The sale itself appears later as a Form 4, so do not count both.',
            '- 13F option positions are notional values and are often hedges.',
            '- Fails to deliver are not evidence of naked short selling.',
            '- A shelf registration only makes an offering possible.',
            '- With `holder`, `holderLookup` gives the 13F position of that institution, and its `status` says why when there is none.',
        ].join('\n'),
        arguments: {
            holder: 'Name of one institution in English, as it files 13F with the SEC. US stocks only. Omit it for the general picture.',
        },
    },
    get_guide: {
        description:
            "SIGLENS's chart guide: articles on technical-analysis concepts (candle and chart patterns, indicators, strategies), step-by-step how-tos, and a glossary of the labels on SIGLENS screens and mails, in Korean. Returns the best match with its text and page URL, and up to two other matches. One call searches both the Korean and the English names. `screenTerm` says what the label means on a SIGLENS screen. When only the glossary has the term, `kind` is 'glossary', `best` holds that text and its `url` is null.",
    },
    get_my_portfolio: {
        description:
            'The holdings that the owner of this API key saved on SIGLENS: symbol, quantity, average price and currency, with the profit or loss (`pnl`, `pnlPct`) already computed. `weightPct` is the share among the holdings in the same currency, not of the whole portfolio, and `totals` has one row per currency.',
    },
    run_fresh_analysis: {
        description: `Get an AI analysis for a symbol (kind: technical, overall, news or options) in the same structure as get_cached_analysis. A shared cached analysis is returned at no cost (meta.source "cache"). Otherwise a NEW analysis is generated (usually about a minute, at most ${FRESH_ANALYSIS_DEADLINE_SECONDS} seconds) with YOUR registered LLM key (BYOK only: SIGLENS never spends its own LLM key) and counts against the stricter "ai" rate limit. Any listed model can be generated, but only with a registered key for that model's provider.`,
        arguments: {
            kind: 'Which analysis to get.',
            timeframe: TIMEFRAME_FOR_ANALYSIS,
        },
    },
};
