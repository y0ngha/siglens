import {
    AGENT_PRICE_STATS_MAX_SUBJECTS,
    SESSION_WINDOW_SESSIONS,
    SWING_MIN_PCT,
    type AgentToolSpec,
} from '@y0ngha/siglens-core';
import { MARKET_ARTICLE_EARLIEST_DATE } from '@/entities/market-article/lib/articlePaths';
import {
    SCAN_CUSTOM_MAX,
    SCAN_WATCHLIST_MAX,
} from '@/features/agent-tools/lib/scanUniverse';
import { GET_ETF_PROFILE_TOOL } from '@/features/agent-tools/spec/getEtfProfile';
import {
    GET_INTRADAY_WINDOW_STATS_TOOL,
    WINDOW_SESSIONS_DEFAULT,
} from '@/features/agent-tools/spec/getIntradayWindowStats';
import {
    CALENDAR_ITEMS_MAX,
    GET_MARKET_CALENDAR_TOOL,
} from '@/features/agent-tools/spec/getMarketCalendar';
import { GET_MARKET_EXPECTATIONS_TOOL } from '@/features/agent-tools/spec/getMarketExpectations';
import { GET_MARKET_ISSUE_TOOL } from '@/features/agent-tools/spec/getMarketIssue';
import { GET_MARKET_MOVERS_TOOL } from '@/features/agent-tools/spec/getMarketMovers';
import { GET_MARKET_REPORT_TOOL } from '@/features/agent-tools/spec/getMarketReport';
import { SCAN_SYMBOLS_TOOL } from '@/features/agent-tools/spec/scanSymbols';
import { GET_MY_WATCHLIST_TOOL } from '@/features/agent-tools/spec/watchlistAlertTools';
import { CRYPTO_TRACKED_APPROX_COUNT } from '@/shared/config/dashboard-tickers-crypto';
import {
    MACRO_SLOT_MINUTES,
    MACRO_SNAPSHOT_RETENTION_DAYS,
} from '@/shared/config/macroPulse';
import { isOwnerOnlyMode } from './ownerOnlyMode';
import { agentSpecsWithTexts } from './publicApiTools';
import type { PublicToolText } from './publicToolTexts';

/**
 * 지정 회원 전용 상태(`PUBLIC_API_OWNER_USER_IDS`)의 MCP에서만 여는 에이전트 도구와 그 설명.
 *
 * 공개 계약에서 뺀 이유(`PUBLIC_API_EXCLUDED_TOOLS`의 감사 기록)는 대부분 제3자에게 다시 내보낼 때의 라이선스 문제다. 사이트
 * 운영자가 자기 계정으로 쓰는 동안에는 재배포가 아니므로 연다. 전체 출시(`PUBLIC_API_ENABLED`)로 바꾸면 이 목록은 저절로 닫힌다.
 * REST, OpenAPI, SKILL.md, `/developers`에는 어느 상태에서도 나가지 않는다.
 *
 * 그래도 열지 않는 도구:
 * - `web_search`·`get_x_posts`: 부를 때마다 사이트가 검색·X 사용료를 낸다. MCP 클라이언트에는 대개 자체 웹 검색이 있다.
 * - `show_chart`·`propose_price_alert`: 결과가 사이트 화면에 그려지는 카드라, 받을 화면이 없으면 의미가 없다.
 * - `calculate`: 연결한 모델이 스스로 계산한다.
 */
const OWNER_ONLY_TOOL_TEXTS: Readonly<Record<string, PublicToolText>> = {
    get_analyst_views: {
        description: [
            'What analysts think of a US or Korean stock: consensus price targets, the rating distribution, rating and target changes by firm (US stocks only), and how earnings estimates have moved.',
            '',
            '- `actions.available: false` means there is no history to read, as for Korean stocks. It does not mean that no firm changed its view.',
            '- `targets.yahoo` and `targets.fmp` are two aggregators and can disagree. When `targets.sourcesDisagree` is true, give both with their names. `upsidePct` is measured against `price`.',
            '- `actions.rows` lists only the latest changes. `actions.tally` counts all of them over 30 and 90 days.',
            "- `estimates` shows the consensus EPS now and 7 to 90 days ago. `change30d` and `change90d` are amounts in the stock's currency, not percentages. There is no history for revenue estimates.",
            '- A source named in `degraded` failed to load this time. That is not the same as having no data.',
            '- `available: false` with `not_a_stock` or `no_analyst_data` means analysts do not cover the instrument. With `provider_failed` it could not be loaded.',
        ].join('\n'),
    },
    get_macro_quotes: {
        description: [
            'Prices of commodities, US index futures, the dollar index and exchange rates, with changes over a week to a year and the 52-week range. These are not SIGLENS symbols. Give either `instruments` or `intradayDate`.',
            '',
            '- A price with a `contract` is the front-month futures price, not the spot price. For a futures price, the 1-week and 1-month changes compare the same contract month. The 3-month and 1-year changes and the 52-week range include contract rolls.',
            '- `jpy_krw` is won per 1 yen. Korean quotes use 100 yen.',
            '- `quoteDelayMinutes` above 0 means the quote is delayed.',
            '- `found: false` means the quote could not be fetched.',
            `- With \`intradayDate\`, it returns the ${MACRO_SLOT_MINUTES}-minute slots of that day in which several markets moved sharply together. They show when, not why. The day is read in Korean time unless \`timeZone\` says otherwise, and only the last ${MACRO_SNAPSHOT_RETENTION_DAYS} days are kept.`,
        ].join('\n'),
    },
    get_theme_snapshot: {
        description: [
            'How a themed basket of stocks is trading: each member with its 1, 5 and 20-day change and distance from the 52-week high, and a summary with the average, the median and how many rose and fell.',
            '',
            '- The baskets are chosen by SIGLENS and are not official indexes. A theme that is not on the list has no basket.',
            '- Windows count trading sessions, so `20d` is about a month.',
            '- `ranking.byChangePct1d` orders the members by the 1-day change, highest first. `tied` groups names with the same value, and `unranked` names those without one.',
            '- `missing` names the members whose prices could not be loaded. `available: false` means none could be.',
        ].join('\n'),
    },
    get_index_history_stats: {
        description: [
            'Long-run statistics of a stock index from month-end closes: returns by year, by calendar month and by US presidential cycle year. S&P 500 from 1950, Nasdaq Composite from 1971, KOSPI from the end of 1996, KOSDAQ from late 2000.',
            '',
            '- Returns exclude dividends. `maxDrawdownPct` is between month-end closes, so daily lows were deeper.',
            '- `midtermForward12m` answers "after a midterm election". `presidentialCycle` answers "in a midterm or election year". Both are null for Korean indexes.',
            '- Give the sample count with every figure. This is the past, not a forecast.',
            '- `available: false` means the history could not be loaded.',
        ].join('\n'),
    },
    get_swing_history: {
        description: [
            'Past declines and rallies of one symbol from its daily closes: how long and how far each went, how long recoveries took, and where the current move stands against them.',
            '',
            `- A move counts once the close reverses by \`minSwingPct\` (default ${SWING_MIN_PCT.default}). Use 20 for bear and bull markets, 5 for short pullbacks.`,
            '- `current` is the move still in progress. `pastBiggerThanNow` out of `pastEpisodes` went further than it has so far.',
            '- `current.afterThisAge` covers past moves that were also unfinished at this age: how many already had their low or high, and how many more days the rest took to reach it.',
            '- `current.endsAtClose` is the close that would end the current move under this rule.',
            '- `days` are calendar days and `sessions` are trading days. Prices exclude dividends.',
            '- For a whole index, pass a tracking ETF such as SPY, QQQ, 069500.KS or 229200.KS.',
            '- `found: false` means there is no price history. `available: false` means it could not be loaded.',
        ].join('\n'),
    },
    get_price_stats: {
        description: [
            `Return, annual rate, highest and lowest close, largest drawdown and correlation over a period you choose, for up to ${AGENT_PRICE_STATS_MAX_SUBJECTS} subjects in one call. Subjects are \`symbols\` plus an optional \`index\`.`,
            '',
            '- Set the window with one of `period` (default 1y), `year`, or `from` with an optional `to`. `dates` adds the closes of single days. With `dates` and no window argument, only those closes come back.',
            '- Figures use daily closes of completed sessions, adjusted for splits and without dividends.',
            '- `ranking.byReturnPct`, for two or more subjects, orders them by return, highest first. `tied` groups names with the same value, and `unranked` names those without one.',
            '- `cagrPct` is null for windows of a year or less.',
            '- `status` in `closes` says when the close comes from an earlier session or does not exist.',
            '- `notes` explain partial windows and replaced dates.',
        ].join('\n'),
        arguments: {
            symbols: `1 to ${AGENT_PRICE_STATS_MAX_SUBJECTS} ticker symbols as used on SIGLENS (e.g. AAPL, 005930.KS, BTCUSD). Put the symbols you compare in one call.`,
            period: 'Window ending at the last completed session. Default 1y, unless you pass only dates. Omit it when you pass year or from.',
            year: 'One calendar year.',
        },
    },
    [SCAN_SYMBOLS_TOOL]: {
        description: [
            'Read many symbols in one call: one line each with trend, RSI(14), counts of bullish and bearish signals, volume against its 20-bar average and the change from the previous bar. For one to three symbols, get_bars_indicators says more.',
            '',
            `- \`universe\`: crypto_tracked (about ${CRYPTO_TRACKED_APPROX_COUNT} coins SIGLENS follows), popular (popular US stocks and ETFs), watchlist (the watchlist of the account, up to ${SCAN_WATCHLIST_MAX}) or custom (your \`symbols\`, up to ${SCAN_CUSTOM_MAX}).`,
            '- `sortBy` only orders the lines. To filter, for example RSI below 30, read all of them.',
            '- `ranking` lists the highest and lowest few on the `sortBy` measure. `tied` groups names with the same value, `tiedMore` counts further symbols that share the last listed value, and `unranked` names those without a value.',
            '- `errors` lists symbols that could not be read, and `errorsOmitted` counts the ones beyond that list.',
        ].join('\n'),
        arguments: {
            universe:
                'Which group to scan. custom needs `symbols`; watchlist is that of the account.',
            timeframe: 'Bar interval. 1Day suits most questions.',
        },
    },
    [GET_MARKET_EXPECTATIONS_TOOL]: {
        description: [
            'What markets expect: rate decisions, inflation and growth releases, price levels, events such as a government shutdown, breakeven inflation and positioning.',
            '',
            '- `sourceKind: futures` is what prices imply. `prediction_market` is what bettors on a prediction market think, which is not the same as being priced in. `bond_market`, `cftc` and `derivatives` are readings, not probabilities, and come as `value` with a `unit`.',
            '- Probabilities in `outcomes` are rounded to steps of 5 percent. Give them with `asOf` and `source`.',
            '- Items with little trading behind them are left out unless you name a `subject`.',
            '- `meaning` says what a number measures. For example, breakeven inflation is not CPI.',
            '- `missing` names what returned nothing: it could not be read, or nothing matches the topic or `subject`. Try again without `subject`. `available: false` means the data cannot be read now.',
        ].join('\n'),
    },
    [GET_MARKET_REPORT_TOOL]: {
        description: [
            'The market report SIGLENS published for one US or Korean session, after the close or before the open: its summary, a link, and the tables it was written from, such as indexes, sectors, rates, currencies and, for Korea, investor flows.',
            '',
            `- Reports start on ${MARKET_ARTICLE_EARLIEST_DATE}. Without \`date\` you get the latest one.`,
            '- `investorFlows` is in units of 100 million won. Negative means net selling.',
            '- The tables carry only the top rows, so do not count them as the whole session. A missing field never means zero: the report did not carry it, or it was left out. `notes`, when present, lists what was left out for size or could not be collected.',
            '- `not_found` means there is no such report. `unavailable` means it cannot be read now.',
        ].join('\n'),
        arguments: { market: 'us or kr.' },
    },
    [GET_MARKET_ISSUE_TOOL]: {
        description: [
            'News issues that are moving markets, as tracked by SIGLENS. Without arguments it lists the active ones. With `slug` or `query` it returns one issue: a summary, how markets moved within an hour of the first report, what it means for Korean investors, background and recent articles.',
            '',
            '- Only recent articles are listed. A long `explainer` is shortened and can lose its sections, and nothing in the result says so. The page at `url` has the full text. Other missing fields mean the issue has none to show.',
            '- `not_found` means there is no issue with that slug. `no_match` means the query matched nothing, so try a shorter keyword. `unavailable` means it cannot be read now.',
        ].join('\n'),
        arguments: {
            market: 'Narrows the list or the query to one market. Omit it for both.',
        },
    },
    [GET_MY_WATCHLIST_TOOL]: {
        description: [
            'The SIGLENS watchlist of the account that owns the API key: saved symbols, newest first, each with its last price and day change, plus the active price alerts.',
            '',
            '- These are symbols being followed, not holdings. get_my_portfolio has the holdings.',
            '- `priceAlerts: null` means the alerts could not be read.',
        ].join('\n'),
    },
    [GET_ETF_PROFILE_TOOL]: {
        description: [
            'What an ETF or ETN holds and how it is built: issuer, yearly fee, size, what it tracks, the daily leverage multiple, its asset mix, sector and country weights, and the largest holdings.',
            '',
            "- `leverage` is the daily multiple stated in the fund's name, and null when the name states none. Weights are shares of net assets, so do not multiply them by `leverage`.",
            '- `topHoldings` lists the largest holdings, not all of them. `sectorsOmitted` and `countriesOmitted` count the rows left out.',
            '- A negative value in `assetMix` is a short position.',
            '- An empty list means the provider lists none. Null means the data is not available, as for most fields of Korean funds. `notes` says which.',
            '- `available: false` comes with `not_etf`, `unknown_symbol` or `provider_failed`. Only `not_etf` says that the symbol is not a fund.',
        ].join('\n'),
    },
    [GET_MARKET_MOVERS_TOOL]: {
        description: [
            'The US stocks and ETFs moving most, in the order of the data provider: top gainers, top losers or most traded. US market only.',
            '',
            '- It is a list of price moves, not a recommendation, and it is not filtered by company size. The top rows are usually very small companies.',
            '- Rows under 1 dollar and over-the-counter rows are left out unless `includePenny` is true. `excluded` counts them.',
            '- No row says why it moved. get_news has the news of a symbol. `actives` carries no volume figure.',
            '- When `marketOpen` is false, the moves are those of the finished session in `lastSessionDate`.',
            '- `available: false` means the ranking could not be read now.',
        ].join('\n'),
        arguments: {
            kind: 'gainers, losers or actives (most traded).',
            includePenny: 'true includes penny and over-the-counter stocks.',
        },
    },
    [GET_MARKET_CALENDAR_TOOL]: {
        description: [
            'US market dates across many companies: earnings reports, ex-dividend dates or new listings over a range of days.',
            '',
            '- `scope: watchlist` covers the SIGLENS watchlist of the account that owns the API key. The default is the US stocks popular on SIGLENS. New listings have no scope.',
            `- \`total\` and the \`count\` of a day cover the whole scope, while at most ${CALENDAR_ITEMS_MAX} entries are listed. \`trimmed\` counts the rest.`,
            '- `timing` says before_market or after_market, and is absent when it is not known. Estimated revenue is in the reporting currency of the company.',
            '- For dividends, `date` is the ex-dividend date. For new listings, `fund: true` marks a fund launch, and a row without it may still be a fund.',
            '- Dates ahead can still change. `notes` says what could not be read or is not covered, such as Korean stocks in the watchlist.',
            '- `available: false` with `provider_failed` means the dates or the watchlist could not be read, not that nothing is scheduled.',
        ].join('\n'),
        arguments: {
            kind: 'earnings, dividends (ex-dividend dates) or ipos (new listings).',
            scope: 'popular (default), watchlist (that of the account) or all.',
        },
    },
    [GET_INTRADAY_WINDOW_STATS_TOOL]: {
        description: [
            'Volume, open, high, low and close of one symbol between two clock times, on each of its latest trading dates, with the volume of the newest window compared with the earlier ones.',
            '',
            '- Clock times are in the time zone of the exchange unless `timeZone` says otherwise: New York for US stocks, Seoul for Korean stocks, UTC for coins. This API does not know the time zone of the user. `window.timeZone` names the one that was used.',
            '- Only trades of the regular session count.',
            '- `complete: false` means the window is still running, so its figures are totals so far.',
            '- A `comparison` value of 1.5 means 50% more volume. It has no ratio when no earlier window is comparable.',
            '- `sessionDate` is the trading date at the exchange and appears only when it differs from `date`.',
            '- `notes` says when a window was rounded, when dates are missing and when data is short or delayed.',
            '- `found: false` means there is no intraday data for the symbol. `available: false` means it could not be read.',
        ].join('\n'),
        arguments: {
            timeZone:
                'exchange (default): New York for US stocks, Seoul for Korean stocks, UTC for coins. user: the usual time zone of the request language, such as Seoul for Korean.',
            sessions: `How many of the latest dates, ${SESSION_WINDOW_SESSIONS.min} to ${SESSION_WINDOW_SESSIONS.max}. Default ${WINDOW_SESSIONS_DEFAULT}.`,
        },
    },
};

/** 지금 MCP에 더할 지정 회원 전용 도구의 명세. 전체 출시 상태면 비어 있다. */
export function ownerOnlyToolSpecs(): AgentToolSpec[] {
    return isOwnerOnlyMode() ? agentSpecsWithTexts(OWNER_ONLY_TOOL_TEXTS) : [];
}

/** 지정 회원 전용 도구의 명세. 그 도구가 아니거나 지금 닫혀 있으면 `undefined`. */
export function findOwnerOnlyToolSpec(name: string): AgentToolSpec | undefined {
    return ownerOnlyToolSpecs().find(spec => spec.name === name);
}
