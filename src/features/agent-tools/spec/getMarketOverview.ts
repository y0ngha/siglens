import { type AgentToolDefinition } from '@y0ngha/siglens-core';

/**
 * `get_market_overview` 도구 명세: 모델이 읽는 설명과 인자 스키마.
 * 결과 필드를 바꾸면 같은 PR에서 이 설명도 고치고 `AGENT_TOOLSET_VERSION`을 올린다.
 */
export const GET_MARKET_OVERVIEW_SPEC: AgentToolDefinition = {
    name: 'get_market_overview',
    description:
        "Market-wide fear & greed index with its factor breakdown and `comparisons` (the index at past sessions — quote score and date as given), major index levels and day change (`price` is the live quote; `lastClose`/`lastCloseDate`, when present, is the official daily close — use it for the most recent close), SIGLENS's market `briefing` when cached (`summary`, `dominantThemes`, `riskSentiment` — relay it as SIGLENS's view), and the sector signal scan (golden crosses, RSI divergences, squeezes among large caps) in `sectorSignals` — `countsBySector` plus `topSignals`, each flagged symbol with its rule. All three markets carry the scan. `market: 'crypto'` scans the major and popular coins SIGLENS tracks (a curated list, not a market-cap ranking; the scan is cut to the flagged few, so never say it covers all coins); it has no fear & greed index and no sector ETFs, so `fearGreed`, `sectors`, `sectorBreadth` and `bestWorstSpreadPp` are null or empty there and coin groups are in `countsBySector`. Each sector carries its `name` and `rank` (by day change, best to worst), plus `sectorBreadth` (up/down/flat counts of the listed sector ETFs, not market-wide advancers/decliners) and `bestWorstSpreadPp` (best-minus-worst sector spread) — already computed, quote them as given, do not recompute them. `outlook` (market 'us' only, else null) is the next major US event's top expected outcome (`prob` percent, `sourceKind`; only 'futures' may be called priced in). `latestArticle` and `activeIssues` ('us' only, else null) are SIGLENS's latest market article (`title`, `url`, `publishedAt`) and up to three issues (`title`, `summary`, `url`): a US market summary always ends with `latestArticle` as a markdown link `[title](url)` and the first issue as `[title](url)`, never skipped. `sessionDate` is the close's trading date (US: New York): state it, never the date of `asOf`. Use for \"how is the market\", index or sector questions, and as the only screen SIGLENS has when the user asks which sectors or stocks are worth looking at.",
    costClass: 'cached',
    inputSchema: {
        type: 'object',
        properties: {
            market: {
                type: 'string',
                enum: ['us', 'kr', 'crypto'],
                description: 'Which market to summarize',
            },
        },
        required: ['market'],
        additionalProperties: false,
    },
};
