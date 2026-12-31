import {
    AGENT_PRICE_STATS_MAX_SUBJECTS,
    SWING_MIN_PCT,
    type AgentToolSpec,
} from '@y0ngha/siglens-core';
import { MARKET_ARTICLE_EARLIEST_DATE } from '@/entities/market-article/lib/articlePaths';
import {
    SCAN_CUSTOM_MAX,
    SCAN_WATCHLIST_MAX,
} from '@/features/agent-tools/lib/scanUniverse';
import { GET_MARKET_EXPECTATIONS_TOOL } from '@/features/agent-tools/spec/getMarketExpectations';
import { GET_MARKET_ISSUE_TOOL } from '@/features/agent-tools/spec/getMarketIssue';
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
};

/** 지금 MCP에 더할 지정 회원 전용 도구의 명세. 전체 출시 상태면 비어 있다. */
export function ownerOnlyToolSpecs(): AgentToolSpec[] {
    return isOwnerOnlyMode() ? agentSpecsWithTexts(OWNER_ONLY_TOOL_TEXTS) : [];
}

/** 지정 회원 전용 도구의 명세. 그 도구가 아니거나 지금 닫혀 있으면 `undefined`. */
export function findOwnerOnlyToolSpec(name: string): AgentToolSpec | undefined {
    return ownerOnlyToolSpecs().find(spec => spec.name === name);
}
