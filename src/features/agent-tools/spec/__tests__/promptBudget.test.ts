import { describe, expect, it } from 'vitest';
import { AGENT_TOOL_SPECS, buildAgentSystemPrompt } from './toolSetHarness';

/*
 * core `promptBudget.test.ts`를 옮긴 것이다. 잰 대상이 siglens 모음 전체(관심종목·가격대 알림 도구 포함)라
 * 예산만 다시 쟀고(아래 2026-11-28 줄), 나머지 본문은 그대로다.
 */

/**
 * Size budgets of the agent's static request prefix (ko, guest, all tools).
 *
 * Raising a budget is a deliberate act: change the constant, and add one dated
 * line below saying why. Each budget is the measured size rounded up to the
 * next 500, and a floor (budget - 2,000) makes a stale, too-generous budget
 * visible as well.
 *
 * - 2026-11-20: set after the oscillator-zone, basis-date, per-share, lookup
 *   and turn-note changes (system prompt 52,039 -> 54,071 chars; tool specs
 *   63,757 -> 63,896 chars of JSON; longest description 6,941 -> 7,007).
 * - 2026-11-20 (review round 1): trimmed redundant wording and re-triggered
 *   the overbought/oversold rule; budgets are now the measured size plus a
 *   small slack (system prompt 54,193, tool specs 63,891, longest
 *   description 7,002).
 * - 2026-11-20 (A/B follow-up): the per-share exemption names what it covers
 *   and the "## Now" pointer bans converting zones (system prompt 54,193 ->
 *   54,452; tool specs unchanged).
 * - 2026-11-21 (WP-08 core-2): computed-fact fields (earnings tally, put/call
 *   reading, level ladder, news session and priceMoves) and the `holder`
 *   lookup are described, the level rule is rewritten and a news-causality
 *   rule is added (system prompt 54,452 -> 55,576 chars; tool specs
 *   63,891 -> 65,879 chars of JSON; longest description stays
 *   `get_fundamentals`, 6,941 -> 7,127, still under its 7,150 limit).
 * - 2026-11-21 (WP-08 review round 1): clearer news-causality, ladder and
 *   holder wording (system prompt 55,576 -> 55,861; tool specs 65,879 ->
 *   66,046; longest description `get_fundamentals` 7,127 -> 7,191, so its
 *   limit goes 7,150 -> 7,500 and the tool specs budget 66,000 -> 66,500).
 * - 2026-11-21 (WP-09 core-2): the `get_price_stats` tool, its routing row
 *   with the swings and index tails, the chart and index mirror sentences, the
 *   guest-line clause and the computed-figures field list (system prompt
 *   55,861 -> 57,798 chars; tool specs 66,104 -> 71,615 chars of JSON; longest description `get_bars_indicators` 7,002 -> 7,262, above `get_fundamentals` 7,191).
 * - 2026-11-21 (WP-09 core-3): the null-handling clauses of
 *   `get_bars_indicators` and `get_fundamentals` moved into result notes
 *   (`resultNotes.ts`) and the system prompt gained one `notes` rule (system
 *   prompt 57,798 -> 57,990 chars; tool specs 71,741 -> 69,870 chars of JSON;
 *   `get_bars_indicators` 7,262 -> 6,671, `get_fundamentals` 7,191 -> 5,911, so
 *   the longest description is now `get_bars_indicators` at 6,671 and its limit
 *   goes 7,500 -> 7,000; the tool specs budget goes 72,000 -> 70,000).
 * - 2026-11-21 (WP-09 core-3 review round 1): the notes rule now says when to follow a
 *   note (question-conditioned) and the pullback clause names the short-history
 *   case, so the system prompt budget goes 58,000 -> 58,500. The owner prefers
 *   raising a budget to cutting routing text. Measured after the fixes: ko guest
 *   58,218, en guest 58,727; tool specs 69,987. Both budgets get one 500-char step
 *   of headroom (system 59,000, tool specs 70,500) so the next small edit is a
 *   deliberate budget decision, not a forced trim.
 * - 2026-11-21 (WP-09 core-3 review round 2): the pullback clause names `range.bars`,
 *   the daily-only note and the notes rule were reworded; measured ko guest 58,297,
 *   en guest 58,806, tool specs 70,017, `get_bars_indicators` 6,818 (budgets unchanged).
 * - 2026-11-22 (WP-30 core-1): the `web_search` description names `excerpt`,
 *   `excerptStatus` and the third-party-text rule, and the `get_fundamentals`
 *   `sharesBasis` sentence became the `valuation.basis` sentence; the system
 *   prompt is unchanged. Tool specs 70,017 -> 71,091 chars of JSON, so the tool
 *   specs budget goes 70,500 -> 71,500; the longest description is unchanged.
 * - 2026-11-28 (WP-23 app-4, siglens): the budgets moved with the tool text into
 *   siglens and are now measured on the siglens tool set, which adds
 *   `get_my_watchlist` and `propose_price_alert` to core's 24 tools (same bytes
 *   as the agent saw before the move). Measured: ko guest 59,063 (core's 24
 *   tools alone 58,580), en guest 59,572; tool specs 74,462 chars of JSON (core's
 *   24 alone 71,091); longest description `get_bars_indicators` 6,818. System
 *   prompt budget 59,000 -> 59,500, tool specs budget 71,500 -> 74,500; the
 *   description limit is unchanged.
 * - 2026-11-28 (WP-23 a5, toolset 2026-11-28.2): `get_cached_analysis` and
 *   `run_fresh_analysis` each describe the `baseRate` fields of a pattern entry
 *   (eventShare, placeboShare, n, verdict, pooled) — both, because either tool
 *   can be available without the other; the watchlist row drops its second
 *   arrow and the alert row stops naming the analysis tools; the watchlist and
 *   alert descriptions stop naming other tools. Measured: ko guest 59,063 ->
 *   59,114, en guest 59,572 -> 59,623; tool specs 74,462 -> 75,339 chars of JSON, so the tool specs budget goes 74,500 -> 75,500; longest
 *   description `get_bars_indicators` 6,818 (unchanged).
 * - 2026-11-28 (toolset 2026-11-28.3): a routing row sends "what changed
 *   since the earlier analysis" turns to `get_cached_analysis` (in 5 of 8
 *   synthetic two-session turns the model called get_bars_indicators
 *   instead and never saw `sinceEarlier`), with a fallback for a result
 *   without it, and that tool's description says when `sinceEarlier` appears.
 *   Measured: ko guest 59,114 -> 59,665, en guest 59,623 -> 60,174; tool
 *   specs 75,339 -> 75,576 chars of JSON. System prompt budget 59,500 ->
 *   60,000, tool specs budget 75,500 -> 76,000; longest description
 *   `get_bars_indicators` 6,818 (unchanged).
 * - 2026-12-03 (toolset 2026-12-03.1): a routing row sends an analysis on a
 *   named timeframe up to 1Day (4시간봉 분석해줘, 4시간봉은?) to
 *   `get_cached_analysis` with that timeframe, with bars on that timeframe as
 *   the fallback when no SIGLENS analysis can be had, and the outlook row says
 *   both tools take the named timeframe. Measured ko guest 60,021 after
 *   tightening the row; tool specs unchanged. System prompt budget 60,000 ->
 *   60,500.
 * - 2026-12-03 (toolset 2026-12-03.2): the news row points at `get_x_posts`
 *   for one company's latest news (a plain news question matched the news row
 *   and never reached the X row: one call in 16 days of production) and names
 *   the exclusions such a question can hit, and the X description says to
 *   leave X out of a news answer when no account is on record. Measured: ko
 *   guest 60,021 -> 60,251, en guest 60,530 -> 60,760; tool specs 75,576 ->
 *   75,648 chars of JSON (budgets unchanged).
 * - 2026-12-04 (toolset 2026-12-03.3): the `get_x_posts` description names the
 *   account `source` field and says how to present an account found by web
 *   search (`acceptedBy`). System prompt unchanged (ko guest 60,251); tool
 *   specs 75,648 -> 75,869 chars of JSON (budgets unchanged).
 * - 2026-12-05 (toolset 2026-12-05.1): core 3.5.0 adds the shared Korean
 *   prose style block (해요체, no middle dot or em-dash) and changes theme
 *   names. Measured: ko guest 60,251 -> 60,329, en guest 60,760 -> 60,838;
 *   tool specs 75,869 -> 75,871 chars of JSON; longest description
 *   `get_bars_indicators` 6,818 (unchanged). Budgets unchanged.
 * - 2026-12-10 (toolset 2026-12-10.1): the SiglensAI audit fixes add the
 *   single-symbol chart routing (`show_chart` description and routing row),
 *   the "why did it move" follow-up rule and the `get_guide` retry sentence.
 *   Measured: ko guest 60,329 -> 60,944; tool specs 75,871 -> 76,441 chars of
 *   JSON; longest description unchanged. System prompt budget 60,500 ->
 *   61,000, tool specs budget 76,000 -> 76,500.
 * - 2026-12-11 (toolset 2026-12-11.1): the `scan_symbols` tool (a group scan of
 *   tracked crypto, popular, watchlist or custom symbols, one line per symbol),
 *   its routing row and its no-recommendation rule line. Measured: ko guest
 *   60,944 -> 61,704; tool specs 76,441 -> 78,842 chars of JSON; longest
 *   description unchanged. System prompt budget 61,000 -> 62,000, tool specs
 *   budget 76,500 -> 79,000.
 * - 2026-12-11 (toolset 2026-12-11.2): the `get_market_expectations` tool (rate
 *   outlook, priced-in and event odds read from the same store as the
 *   /market/expectations page), its routing row, and one `outlook` clause on
 *   `get_market_overview` (market 'us' only) and `get_economy`. Measured: ko
 *   guest 61,704 -> 61,992 (inside the 62,000 budget, unchanged); tool specs
 *   78,842 -> 80,638 chars of JSON (first draft 80,910). Trimmed after review:
 *   the duplicated "never compute new ones or merge sources" clause, the
 *   `consensus`/`value`/`reflection` sub-shapes and `question` in the result
 *   outline, `asOf` from the two `outlook` clauses, the "weave it in" tail,
 *   and wording in the topic enum text and the use-for line. The empty-result
 *   rule is one clause for `available: false` and a non-empty `missing`. The
 *   rest cannot be cut without removing other tools' text. Tool specs budget
 *   79,000 -> 80,700.
 * - 2026-12-11 (toolset 2026-12-11.3): `get_market_overview` gains
 *   `latestArticle` and `activeIssues` ('us' only) and one clause telling the
 *   model to link the article, plus one "Market summaries" rule line (describe
 *   what happened and what is scheduled, no next-open or next-move forecast).
 *   The tool description additions were paid for by trimming redundant wording
 *   in the description (tool specs stay inside the unchanged 80,700). The rule
 *   lines keep their full meaning ("relay the analysis as the earlier view",
 *   "say only that one point is missing", the fear & greed page label), so the
 *   system prompt cannot absorb the new line by trimming without changing
 *   behaviour. Measured: ko guest 61,992 -> 62,127 (the run_fresh_analysis
 *   "UI shows progress" clause and the move-explanation "the tool results do
 *   not show" ending are kept as on master); system prompt budget
 *   62,000 -> 62,200.
 * - 2026-12-11 (toolset 2026-12-11.4): the `get_market_expectations` result
 *   gains a per-item `meaning` and a code-built `summary` (QA saw the model
 *   read a hike probability backwards and call the 10-year breakeven "CPI"),
 *   and the description names both. Measured: ko guest 61,992 (unchanged);
 *   tool specs 80,638 -> 80,686 chars of JSON. Trimmed in the same text to
 *   stay inside the budget (unchanged): `(Fed decisions)`, `(shutdown, tariffs)`,
 *   `by source`, `Optional,` and `payrolls` in the `subject` hint, plus
 *   `payrolls`, `curve` and `funding` in the topic enum text after the market-overview change added
 *   its own text (80,722 -> 80,695). Budgets unchanged.
 * - 2026-12-11 (toolset 2026-12-11.5): `get_market_overview` gains `sessionDate`
 *   and a firmer "always end a US summary with the article and issue links"
 *   sentence; `get_economy` names the per-indicator `meaning`. The earlier
 *   trims of existing instructions (`already computed, quote them as given, do
 *   not recompute them`, the "only screen SIGLENS has" clause, the "what's
 *   coming up this week" example) were reverted on review, so the tool specs
 *   measure 80,898 chars of JSON. Tool specs budget 80,700 -> 80,900 (the
 *   minimum that fits; nothing left to trim without dropping an instruction).
 * - 2026-12-11 (toolset 2026-12-11.6): `get_macro_quotes` gains an intraday mode
 *   (`intradayDate`, `timeZone`: the 15-minute slots where several instruments
 *   moved together past their thresholds, computed by code) with its routing
 *   row, and `get_economy` gains `activeIssues` (up to three, `title`,
 *   `summary`, `url`; 'us' only). Measured: ko guest 62,127 -> 62,410 (the
 *   routing row, trimmed once to its shortest wording that keeps the `intradayDate`
 *   pointer, the zone default and the "when, not why" limit); tool specs 80,898
 *   -> 82,248 chars of JSON (the mode's description and two schema properties,
 *   trimmed once: the instrument list moved into the result's `rule.instruments`; plus the call-shape sentence).
 *   No existing instruction was trimmed. System prompt budget 62,200 -> 62,500,
 *   tool specs budget 80,900 -> 82,350 (measured 82,324 with the one-sentence
 *   call-shape fix below). Why raise rather than trim: both additions
 *   answer questions the tools could not answer before ("when did markets move
 *   together today", "which issues are active"), and the raise is additions-only —
 *   the one extra sentence ("give either `instruments` or `intradayDate`") closes
 *   a call shape that was silently ambiguous.
 * - 2026-12-11 (toolset 2026-12-11.7): the `crypto` topic leaves the
 *   `get_market_expectations` enum and its description (Deribit, OKX and
 *   Binance terms do not allow publishing DVOL or funding rates). The tool
 *   specs shrink; both budgets are unchanged.
 * - 2026-12-12 (toolset 2026-12-12.2): the `get_market_report` and
 *   `get_market_issue` tools, their two routing rows, the result-note
 *   pointers, a macro-term clause on the `get_guide` row and the
 *   market-overview row's summary-link and report-handoff clause (system
 *   prompt -> 63,418 chars; tool specs -> about 86,050 chars of JSON; longest
 *   description unchanged). Both new descriptions were trimmed after review
 *   round 1. Why raise rather than cut existing text: before this the agent
 *   saw only the latest article's title and three one-line issue summaries,
 *   so it could not answer "how did the US close go", "yesterday's Korean
 *   pre-open" or "the rate-hike issue in detail" from SIGLENS content at
 *   all. System prompt budget 62,500 -> 64,000 (about 580 chars of
 *   headroom), tool specs 82,350 -> 87,000 (about 900).
 * - 2026-12-16 (toolset 2026-12-16.1): the dilution row now pairs filings with
 *   news for a US stock, sends a Korean stock to news (SIGLENS has no Korean
 *   offering filings) and searches when both are silent; a new "No-data
 *   fallback" row sends any question whose SIGLENS result came back without
 *   the fact to web_search; the fundamentals row names cash, debt and net
 *   cash; `get_fundamentals` gains `balanceSheet` (one sentence, trimmed once
 *   459 -> 333 chars) and `web_search` names its fallback role. Measured: ko
 *   guest 63,418 -> 65,088; tool specs 86,629 (inside the unchanged 87,000);
 *   longest description `get_fundamentals` 7,039. Why raise rather than cut:
 *   the user asked for offerings to be checked against news, for cash on hand
 *   to be answered at once and for a search whenever SIGLENS has no data; none
 *   of the three was in the prompt before. System prompt budget 64,000 ->
 *   65,300, description limit 7,000 -> 7,100.
 * - 2026-12-30 (core 3.26.7, toolset unchanged): core's frame gains the "US day
 *   market" rule (데이장 hours come from the "## Now" note, a day-market price only
 *   from a tool result that labels one). Measured: ko guest 66,195 chars. Why
 *   raise: the agent answered a 데이장 question with the regular open. System
 *   prompt budget 65,300 -> 66,500; the tool budgets are unchanged.
 * - 2026-12-30 (toolset 2026-12-30.1): `get_quote` describes `dayMarket`, the last
 *   overnight-session trade of a US stock, and its routing row names 데이장. Tool
 *   specs 86,801 -> 87,326 chars of JSON. Why raise rather than cut: the user asked
 *   for day-market prices, which nothing in the prompt covered. Tool specs budget
 *   87,000 -> 87,500; the other budgets are unchanged.
 * - 2026-12-31 (toolset 2026-12-31.1): `get_news` describes `digest.generatedAt`, the
 *   time the category digest was written. Tool specs 87,326 -> 87,417 chars of JSON; all
 *   budgets are unchanged.
 * - 2026-12-31 (core 3.27.0, toolset 2026-12-31.2): core rewrites the frame and adds ten
 *   theme baskets, whose ids and names enter the `get_theme_snapshot` description and two
 *   enums; the theme text no longer says robots, biotech and games have no basket. Measured:
 *   ko guest 66,257, en guest 66,636; tool specs 87,417 -> 87,937 chars of JSON (87,873 with
 *   the core upgrade alone; the rest is the theme text and `get_x_posts` naming its source in
 *   the sentence, as the new frame has no source line); longest description `get_fundamentals` 7,039. Why raise rather
 *   than cut: the growth is the ten new baskets themselves (their ids in two enums and their
 *   names in one description), which the tool cannot offer without naming. Tool specs budget
 *   87,500 -> 88,000; the other budgets are unchanged.
 * - 2026-12-31 (toolset 2026-12-31.3): the indicator agreement, the sell-off reading and the
 *   symbol fear & greed are stated only when asked or in a full read; text that repeated the
 *   frame or a tool description (commodity delay and null rules, the quota clause of two search
 *   rows) and the finished example sentences of `get_swing_history` are gone. New: a row that
 *   looks again when the user repeats an unconfirmed fact, the scan row's priority, the screen
 *   glossary of `get_guide`, and per-turn caps on `get_guide` and `get_news`. Measured: ko guest
 *   66,257 -> 66,136, en guest 66,636 -> 66,515; tool specs 87,937 -> 87,844 chars of JSON;
 *   longest description `get_fundamentals` 7,039 (unchanged). All budgets are unchanged.
 * - 2026-12-31 (toolset 2026-12-31.4): `get_guide` describes `screenTerm` and its per-turn cap,
 *   a `query`-only `get_news` call searches every feed, and the ticker, recheck and discovery
 *   rows name their limits (bare coin codes, earlier answers only, Korean stocks). Measured: ko
 *   guest 66,136 -> 66,408, en guest 66,515 -> 66,787; tool specs 87,844 -> 87,990 chars of JSON.
 *   All budgets are unchanged.
 * - 2026-12-31 (toolset 2026-12-31.5): the discovery row sends listed Korean tickers and the
 *   watchlist to the scan and drops a sentence that repeated its market argument; the coin-code
 *   rule leaves out codes that point to a stock or fund. Measured: ko guest 66,408 -> 66,492,
 *   en guest 66,787 -> 66,871; tool specs 87,990 -> 87,997 (`get_news` says a query-only call
 *   carries no body). All budgets are unchanged.
 * - 2026-12-31 (toolset 2026-12-31.6): `get_news` says which rows `matchedCategories` comes from,
 *   paid for with a shorter `digest` clause. Measured: ko guest 66,492 and en guest 66,871
 *   (unchanged); tool specs 87,997 -> 87,996. All budgets are unchanged.
 * - 2027-01-01 (toolset 2026-12-31.7): the results carry computed relations and the descriptions
 *   name them: bar colour (`d`), `maPosition`, `maAlignment`, `volumeVsAvg20Completed`, `sessions`
 *   and `instrument` in `get_bars_indicators`; `netCash` and `earningsWhen` in `get_fundamentals`;
 *   `ranking` in the quote, price-statistics, theme and scan tools; `sameStart` in `show_chart`;
 *   `sinceAnalysis` on a fresh analysis. The four ranking tools also carry one shared sentence on
 *   ties. Measured: ko guest 66,492 -> 66,488; tool specs 87,996 ->
 *   90,358 chars of JSON; longest description, now `get_bars_indicators`, 7,039 -> 7,692. Why raise
 *   rather than cut: a relation the model is not told to copy is derived again from the numbers, the
 *   error these fields remove. The clauses they replace (a negative `netDebt`, the partial week's
 *   volume) are gone and repeated wording was trimmed; the rest of the text is rules. Tool specs
 *   budget 88,000 -> 90,500, description limit 7,100 -> 7,700.
 * - 2027-01-01 (toolset 2026-12-31.8): five new tools: `get_etf_profile`,
 *   `get_market_movers`, `get_market_calendar`, `get_intraday_window_stats` and
 *   `calculate`, with one routing row each, one rule line each for the last two and
 *   their names in the guest line. Measured: ko guest 66,488 -> 68,455, en guest
 *   68,834; tool specs 90,358 -> 100,147 chars of JSON (the five descriptions are
 *   769 to 1,189 chars, the rest is their argument schemas); longest description
 *   `get_bars_indicators` 7,692 (unchanged). Why raise rather than cut: the user
 *   asked for these tools, no existing text covers what they answer (fund holdings
 *   and fees, market movers, dates across companies, part-of-day volume, exact
 *   arithmetic), and dropping other instructions to pay for them would change how
 *   existing questions are answered. System prompt budget 66,500 -> 68,500, tool
 *   specs budget 90,500 -> 100,500; the description limit is unchanged.
 * - 2027-01-01 (toolset 2026-12-31.9): `get_bars_indicators` lists the RSI divergences
 *   (`divergences`: kind and both swings) and the model names one only from that list. Paid for by
 *   dropping repeated wording in the same description (the daily-history source of the weekly bars,
 *   the 20/60-bar window). Measured: ko guest 68,455 (unchanged); tool specs 100,147 -> 100,154
 *   chars of JSON; longest description `get_bars_indicators` 7,692 -> 7,699. All budgets are
 *   unchanged.
 * - 2027-01-01 (toolset 2026-12-31.10): `get_fundamentals` answers net cash or net debt from
 *   `netCash.position`, which now counts short-term investments, and gives `cashOnly` as a note
 *   when cash alone falls on a different side. Measured: ko guest 68,455 (unchanged); tool specs
 *   100,154 -> 100,448 chars of JSON (`get_fundamentals` 7,384 -> 7,678); longest description
 *   `get_bars_indicators` 7,699 (unchanged). All budgets are unchanged.
 * - 2027-01-01 (toolset 2027-01-01.1): `lastCompletedClose` of `get_bars_indicators` also gives the
 *   colour of that bar (`d`), paid for by a shorter cause clause of `lastBarInProgress`, and the
 *   indicator "families" are "groups", the word the analysis prompt uses. Measured: ko guest
 *   68,455 -> 68,453, en guest 68,834 -> 68,832; tool specs 100,448 -> 100,444 chars of JSON;
 *   longest description `get_bars_indicators` 7,699 -> 7,695. All budgets are unchanged.
 * - 2027-01-01 (toolset 2027-01-01.2): `maAlignment` of `get_bars_indicators` also gives the
 *   previous stage and the bars since the change, paid for by dropping the bar counts of the
 *   weekly and monthly series and the restated cause of an unfinished week; `get_price_stats`
 *   says what `previous_session` and `after_last_close` mean with the exchange calendar known;
 *   `dates` of `get_intraday_window_stats` names its real reach, paid for by the regular-session
 *   sentence its notes repeat; `show_chart` and `get_my_watchlist` tell a failed read from missing
 *   data. Measured: ko guest 68,453 and en guest 68,832 (unchanged); tool specs 100,444 -> 100,497
 *   chars of JSON; longest description `get_bars_indicators` 7,695 -> 7,699. All budgets are
 *   unchanged.
 * - 2027-01-02 (toolset 2027-01-02.1): the result note on intraday bars that stop before the close
 *   comes from core `detectEarlySessionEnd` on the loaded bars instead of a market and timeframe
 *   list, so 30-minute Korean bars carry it too and its times come from the reading. Result notes
 *   are not part of the specs: every size and budget is unchanged
 *   (ko guest 68,453, en guest 68,832; tool specs 100,497 chars of JSON; longest description 7,699).
 * - 2027-01-02 (toolset 2027-01-02.2): `get_company_filings` on a fund it does not cover
 *   returns no_sec_filer with a result note that says so. The description is unchanged and
 *   result notes are not part of the specs: every size and budget is unchanged
 *   (ko guest 68,453, en guest 68,832; tool specs 100,497 chars of JSON; longest description 7,699).
 */
const SYSTEM_PROMPT_CHAR_BUDGET = 68_500;
const TOOL_SPECS_JSON_CHAR_BUDGET = 100_500;
const TOOL_DESCRIPTION_MAX_CHARS = 7_700;
const FLOOR_SLACK = 2_000;

const guestPrompt = (
    tools: readonly (typeof AGENT_TOOL_SPECS)[number][] = AGENT_TOOL_SPECS
): string => buildAgentSystemPrompt({ locale: 'ko', tools, guest: true });

describe('agent prompt size budgets', () => {
    const systemChars = guestPrompt().length;
    const toolSpecsChars = JSON.stringify(AGENT_TOOL_SPECS).length;
    const longestDescription = Math.max(
        ...AGENT_TOOL_SPECS.map(t => t.description.length)
    );

    it('system prompt stays within its budget', () => {
        expect(systemChars).toBeLessThanOrEqual(SYSTEM_PROMPT_CHAR_BUDGET);
        expect(systemChars).toBeGreaterThan(
            SYSTEM_PROMPT_CHAR_BUDGET - FLOOR_SLACK
        );
    });

    it('tool specs stay within their budget', () => {
        expect(toolSpecsChars).toBeLessThanOrEqual(TOOL_SPECS_JSON_CHAR_BUDGET);
        expect(toolSpecsChars).toBeGreaterThan(
            TOOL_SPECS_JSON_CHAR_BUDGET - FLOOR_SLACK
        );
    });

    it('no single tool description outgrows its budget', () => {
        expect(longestDescription).toBeLessThanOrEqual(
            TOOL_DESCRIPTION_MAX_CHARS
        );
        expect(longestDescription).toBeGreaterThan(
            TOOL_DESCRIPTION_MAX_CHARS - FLOOR_SLACK
        );
    });
});

describe('tool names in the rendered system prompt', () => {
    const TOOL_NAME_RE = /\b(?:get|run|show|search|web|propose)_[a-z_]+\b/g;
    const specNames = new Set(AGENT_TOOL_SPECS.map(t => t.name));

    it('every tool-shaped name is a spec name', () => {
        const mentioned = new Set(guestPrompt().match(TOOL_NAME_RE) ?? []);
        const unknown = [...mentioned].filter(name => !specNames.has(name));
        expect(unknown).toEqual([]);
    });

    /**
     * Lines (by their opening words) that still name a tool the model may not
     * have this turn. Known gaps, kept explicit so a NEW leak fails the test:
     * each entry is `<removed tool>: <line start>`.
     */
    const KNOWN_UNGATED = [
        // The "Never write internal tool names" list is a ban, not a route.
        'get_quote: - Never write internal tool names',
        'get_news: - Never write internal tool names',
        'run_fresh_analysis: - Never write internal tool names',
    ];

    it.each([...specNames])(
        'rendering without %s leaves no routing row or rule that names it',
        removed => {
            const prompt = guestPrompt(
                AGENT_TOOL_SPECS.filter(t => t.name !== removed)
            );
            const section = prompt.slice(
                prompt.indexOf('### Which tools to call'),
                prompt.indexOf('## Data boundary')
            );
            const named = new RegExp(`\\b${removed}\\b`);
            const leaks = prompt
                .split('\n')
                .filter(line => named.test(line))
                .filter(line => section.includes(line))
                .map(line => `${removed}: ${line}`)
                .filter(
                    leak => !KNOWN_UNGATED.some(known => leak.startsWith(known))
                );
            expect(leaks).toEqual([]);
        }
    );
});
