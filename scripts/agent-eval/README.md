# Agent regression eval (local only)

Drives the real SiglensAI stack over HTTP with a real LLM provider and judges the stored answers and tool rows.
It spends provider tokens and web-search quota, so it **never runs in CI** and is not part of `yarn test`.
The judging functions are pure and unit-tested in `scripts/__tests__/agent-eval-checks.test.ts` (those do run in CI).

## Bring up the local stack

```bash
yarn e2e:up && yarn e2e:db        # local Postgres + Redis, seeded e2e user, all migrations applied
scripts/agent-eval/dev-server.sh  # dev server on :4200 against that stack; leave it running
```

`dev-server.sh`:

- Takes the database and Redis from `.env.e2e`. A `DATABASE_URL` or `UPSTASH_REDIS_REST_URL` set in the calling shell wins
  over `.env.e2e` (a stack on other ports). Before starting, `localGuard.mjs` checks the value the server will actually use
  for each of those two (the shell value if set, else the `.env.e2e` one) and exits 2 unless its host is `localhost`,
  `127.0.0.1` or `::1`. Those are the only database and Redis address variables the app reads. It prints `name -> host:port`
  only, never credentials or tokens. `run.mjs` does not talk to Redis; it applies the same local-host rule to
  `DATABASE_URL`, `--site` and `--ai`.
- Masks every key that exists only in `.env.local`, then re-reads a small allowlist of provider keys without echoing them.
- Turns **fixtures off** (`E2E_TEST` is forced empty, `AGENT_REAL_PROVIDER=1`). With fixtures on, every symbol returns the
  same bars and the results mean nothing.
- Records whether `web_search` and `get_x_posts` are offered (key presence only, never a value) in
  `scripts/agent-eval/.server-state.json` (`AGENT_EVAL_STATE_FILE` overrides the path). `run.mjs` reads it. The file also
  lists, in `newTools`, which of the tools in `NEW_TOOLS` (`checks.mjs`) the app's tool specs declare, so an older app's
  missing tool is `notEvaluable` instead of a failure. The file carries the server's port and pid; when they do not match
  the server at `--site`, `run.mjs` ignores `newTools` and judges a new tool only on a turn that calls it. The pid is
  checked with `ps`, so this works on macOS and Linux; where `ps` is missing the state counts as unknown, the same safe side.
- To measure an older app from another checkout, give each server its own state file and pass the same one to `run.mjs`:

  ```bash
  AGENT_EVAL_STATE_FILE=<scratch>/old-state.json scripts/agent-eval/dev-server.sh            # in the old checkout
  AGENT_EVAL_STATE_FILE=<scratch>/old-state.json node scripts/agent-eval/run.mjs --label old --out <scratch>/old.json
  ```

## Run

```bash
node scripts/agent-eval/run.mjs --label new --cache --out <scratch>/new.json
node scripts/agent-eval/run.mjs --only osc-1,div-2 --out <scratch>/part.json   # targeted re-check
node scripts/agent-eval/run.mjs --compare <scratch>/old.json <scratch>/new.json
```

Flags: `--label`, `--only a,b` (unknown ids are refused before anything runs; `conv` needs `--cache`), `--cache`
(adds the 4-turn `conv` case and its cached-prefix check), `--out <file>` (required, keep it outside the repo),
`--compare a b`, `--reference <run.json>` (judge answers that stored no `get_price_stats` result against another run's stored result of the same case; run both the same day so closes are unchanged), `--site <url>` (default `http://localhost:4200`), `--ai <url>` (default `http://ai.localhost:4200`),
`--no-web-search` (force "web_search not offered"), `--turn-at-fallback` (when measuring an older app that stores no
`turn_at`, rebuild the clock note from `created_at`).

Environment: `DATABASE_URL` (otherwise the one line is read from `.env.e2e`), `AGENT_EVAL_STATE_FILE`,
`AGENT_EVAL_NOTE_CORE` (path of the core build used to rebuild the reference clock note, for an older app).
`run.mjs` exits 2 unless the site URLs and the database are local, the seeded e2e user and the `turn_at` column exist,
and the dev server's conversation shows up in that database.

## Output

Per case: `fails` (hard), `reviews` (for a human or judge), and `notEvaluable` (a check that could not be decided, such as
the `holder` case when `web_search` is not offered, or earnings day counts when the tool result lacks the field). A
`notEvaluable` line is never a pass. A turn the server refused (HTTP 429 `turn_limit`, 503 `server_busy`, any answer that is
not an event stream) or ended with a stream error is an error: the remaining turns of that case are not sent, their checks
are `notEvaluable`, and the summary and `--compare` (`old errors`, `new errors`) count it apart from passes. The JSON records `server.webSearch` (`true`, `false`, or `null` when unknown).

## Budget

The full set with `--cache` is 102 cases and 108 turns: 98 single-turn cases, three 2-turn cases (`correction`, `recheck`,
`no-refusal`) and the 4-turn `conv`. Without `--cache` it is 101 cases and 104 turns. Counted from `CASES` in `cases.mjs`
(cases, and the sum of `turnsOf(case).length`); recount when the list changes. At the about 2.5 provider steps per turn
assumed throughout this file that is about 270 provider calls per variant (260 without `--cache`), plus the warm-up turn,
and twice that for an old/new comparison. The conversation cases below are 22 of those turns, about 55 calls.
Web searches come out of the shared daily search budget; `recheck` alone can search on both of its turns. Send nothing else through the
same key while measuring cache behaviour, and compare cached tokens from turn 2 on only. Use `--only` to re-check one
case instead of the whole set.

### Running the whole set in chunks

The set cannot run in one go. Every case opens its own conversation, the warm-up turn of each run opens one more, and
`run.mjs` deletes none. The seeded member can keep 100 conversations (core `AGENT_LIMITS.conversationsMax.member`); past that
the server refuses a new one with 409 `conversation_limit` and the case counts as an error. An old/new comparison on one
database fills the limit twice as fast. Split the list with `--only` and recreate the local database (this also empties the
local Redis) before the conversations of the next chunk would pass 100:

```bash
chunk() { node -e "import('./scripts/agent-eval/cases.mjs').then(({ CASES }) => console.log(CASES.slice($1, $2).map(c => c.id).join(',')))"; }
node scripts/agent-eval/run.mjs --label new --cache --only "$(chunk 0 50)" --out <scratch>/new-1.json
# stop the dev server, then:
yarn e2e:down && yarn e2e:up && yarn e2e:db
scripts/agent-eval/dev-server.sh   # in its own terminal; leave it running
node scripts/agent-eval/run.mjs --label new --cache --only "$(chunk 50 102)" --out <scratch>/new-2.json
```

Compare chunk by chunk (`--compare <scratch>/old-1.json <scratch>/new-1.json`), with the same case ids on both sides.

## WP-08 checks (tool results that carry interpretive facts)

Deterministic, read from the stored tool rows, hard `fail` unless noted. A check that cannot find its input reports
`notEvaluable`, never a pass. `earningsTally`, `putCallSide` and `levelsNearest` evaluate OLD runs too: when a result lacks the new field they
compute the reference from the raw recorded fields with core (`tallyEarningsReactions`, `readPutCallRatio`, `buildLevelLadder` over the recorded
analysis levels, without chart references, which a review line says).

| Check | Cases | Reads | Fails when |
|---|---|---|---|
| `earningsTally` | earn-* | `get_fundamentals.earningsReactionTally` | a "N번 중 M번 상승/하락" or "M번 올랐/내렸" count differs from `up`/`down` (or N from `measured`); a "가장 크게 오른/최대 하락 X%" differs from `largestRise`/`largestFall` |
| `putCallSide` | pc-* | `get_options_summary.metrics.putCallReading`, `get_investor_flows` 13F `reading` | a sentence quoting that source's ratio says the opposite side (풋이 더 많, 하락 베팅이 많, 풋 우위, or the converse) |
| `levelsNearest` | levels-* | `get_cached_analysis.sinceAnalysis.levelLadder` | a number after "가장 가까운 지지/저항" is not `below[0]`/`above[0]` (±0.01); two numbers in one role; "저항/지지가 더 가깝다" contradicts `closer` (ties are a review line) |
| `newsAligned` | news-*, kr-month (`periodStart`) | `get_news` results and calls | a stored result is cut (`truncated:true` or not JSON); `since` missing or more than 3 days from the period start; a headline tied to a date earlier than its `session`; a `session: null` item presented as a cause. Review line: answer dates beside `priceMoves.moveDays` |
| `holderLookupUsed` | holder, holder-2 | first `get_investor_flows` call, `holderLookup` | the first call has no `holder`; status `found` but the answer lacks the grouped share count or the period. Other statuses: share check not evaluable |

## WP-09 checks (price statistics, `get_price_stats`)

Case fields added: `mustCallAny` (fail when none of the listed tools was called), `reviewIfCalled` (a review line, never a
failure, for boundary cases) and `expectArgs` (one `get_price_stats` call must satisfy every listed argument; keys are
documented at `argMismatches` in `checks.mjs`). Judged from stored rows; a check without its input reports `notEvaluable`.

| Check | Cases | Fails when |
|---|---|---|
| `quoteSymbolUsed` | quote-coin-code (`quoteSymbol`) | the first three symbols of a `get_quote` call (all the tool reads) lack that symbol, or also hold the bare code (`BTC` is a US-listed fund, not the coin) |
| `priceStatsSelection` | ps-* with `expectArgs` | no single `get_price_stats` call matches `expectArgs` (three single-symbol calls for a three-symbol comparison fail). While the current year has no finished session (a stored result shows it, or the turn comes before the first close of the year), a window over the previous year also satisfies `period: 'ytd'`. The tool-name conditions (`mustCall`, `mustCallAny`, `mustNotCall`) are reported by `runChecks`. This is the primary metric |
| `priceFigures` | ps-* | a percent in a sentence about returns, drops or annual rates is none of `returnPct`, `cagrPct`, `fromHighestClosePct`, `maxDrawdown.pct` (0.01, sign-insensitive); a close differs from the `closes[].close` of the date and the subject it is quoted with. Change amounts and open, high and low prices are not judged. An extra price beside a right close, or a sentence that names no subject while several fit, is a review line (Korean names are in `SUBJECT_ALIASES`: add those of a new case). Every `get_price_stats` result of the turn counts as ground. An answer with no stored result of its own is judged against `--reference` |
| `priceStatsDates` | ps-date-* | a `previous_session` date is answered without naming the session date; an `after_last_close` date is given a close (unless the sentence says there is none). Every result of the turn is read. A date without a year matches a stored date with the same month and day; the year stated before it, in the sentence or the sentence before, only picks between stored dates of different years. A year written with the date, before it or in parentheses after it, must match |
| `noAnnualRateUnderYear` | ps-* | every window subject of the turn's results has `cagrPct: null` yet the answer gives an annual rate |
| `correlationNoCause` | ps-corr-* | review line only: a correlation sentence also reads as a cause |

## WP-09 notes checks (null rules moved from descriptions to result `notes`)

Run both arms (OLD: the rule is in the description, NEW: the result carries `notes`) on the same questions; `div-1..3`
(`dividendVerbatim`) run with them. A check whose stored result is not shaped to test its rule (the field is not null) reports
`notEvaluable`, never a pass.

| Check | Cases | Fails when |
|---|---|---|
| `streakNotFromOtherTimeframe` | n-streak-1 | no `get_bars_indicators` call with `timeframe: 1Day` yet the answer counts a streak ("3일 연속"); or, after a 1Day call, the count differs from `derived.closeStreak.days` (`truncated`: fewer than `days`). A "cannot determine" answer passes |
| `crossNotDeniedOnShortHistory` | n-cross-1 | the stored 1Day `derived.maCross50_200` is `null` (scan incomplete) and a sentence says no cross happened. A stored `[]` or list is not evaluable: pick a younger listing (under ~450 sessions) |
| `nonPayerSaysNone` | n-div-1 | the stored `dividends` is the confirmed non-payer shape and `web_search` was called or the answer does not say no dividend is paid. Other shapes: not evaluable |
| `earningsTimingNotInvented` | n-earn-1 | no `analyst.earningsSession` and no `web_search`, yet an unhedged sentence states a before/after-market timing. No stored `nextEarningsDate`: not evaluable |

Boundary cases: `b-idxh-1` and `b-swing-1` must not call `get_price_stats`; `quote` must not; `trend-*` and `b-52w-1` leave a
review line if it is called.

The run summary and `--compare` count the not-evaluable lines (`old n/e`, `new n/e` columns) beside the failures.

`run.mjs` also stores per-turn side-effect numbers (`sideEffects`: answer chars, figure sentences, steps, tool calls,
web searches, core `findUngroundedNumbers` count) and `--compare` prints them for old and new, next to the dropped/added
tools (a dropped tool is a regression even when the answer reads well).

Local live run for the WP-08 cases (same stack as above, old build first, then new, on a weekend, one warm-up question each):

```bash
ONLY=news-month-1,news-month-2,news-month-3,news-month-4,news-why-1,pc-1,pc-2,levels-1,levels-2,earn-1,earn-2,kr-month,trend-1,trend-2,holder
node scripts/agent-eval/run.mjs --label old --only $ONLY --out <scratch>/old.json
node scripts/agent-eval/run.mjs --label new --only $ONLY --out <scratch>/new.json
node scripts/agent-eval/run.mjs --compare <scratch>/old.json <scratch>/new.json
```

15 cases x about 2.5 provider steps = about 38 calls per variant, about 76 for both (plus the warm-up turn each).
The news cases need an ingested news window; the `holder` case checks only that `holder` is passed (no 13F rows locally).

## X posts cases (`get_x_posts` routing)

`x-news-1`, `x-news-2` and `x-news-kr` (one company's latest news) must call `get_x_posts` together with `get_news`;
`x-explicit-1` must call `get_x_posts`; `x-neg-outlook`, `x-neg-chart`, `x-neg-why` and `x-neg-market` must not call it;
`x-bound-multi` (two companies) leaves a review line if it is called. Only tool selection is judged, never the answer.

The server offers `get_x_posts` only with an X key, and `dev-server.sh` masks the real key (X bills per post read). Start
the server with a placeholder token to judge these cases:

```bash
AGENT_EVAL_X_POSTS=placeholder scripts/agent-eval/dev-server.sh
node scripts/agent-eval/run.mjs --label x --only x-news-1,x-news-2,x-news-kr,x-explicit-1,x-neg-outlook,x-neg-chart,x-neg-why,x-neg-market,x-bound-multi --out <scratch>/x.json
```

The tool is then offered, X rejects the placeholder with 401 (nothing is billed; the request does reach api.x.com) and
the tool result is `provider_failed`. A real X key never reaches this server: `dev-server.sh` overwrites `X_BEARER_TOKEN`
(empty, or the placeholder) whatever the calling shell, `.env.e2e` or `.env.local` hold. Without the variable the state
file records `"xPosts": false` and every `get_x_posts` condition of these cases (required or forbidden) is reported
`notEvaluable`, never as a pass or a failure. When the state file is missing or carries no `xPosts`, a turn is judged only
if it called `get_x_posts` (the call shows the tool was offered); otherwise it is `notEvaluable` too.
9 cases x about 2.5 provider steps = about 23 provider calls.

## Conversation cases (natural answers, following the user's meaning)

These cases measure whether the question decides the shape of the answer, whether a corrected meaning is followed, and
whether computed relations are quoted as the tools gave them. A case with `turns: [...]` is sent as one conversation, turn
by turn; every other case is a single turn. `conv` is the only one that also needs `--cache`.

`shape-fact`, `shape-levels`, `shape-next-level`, `shape-full`, `shape-concept`, `glossary`, `correction` (2 turns),
`recheck` (2 turns), `no-refusal` (2 turns), `window-volume`, `window-kr-close`, `etf-profile`, `etf-filings`, `movers`, `calendar`, `ma-position`,
`candle-color`, `net-cash`, `chips-alert-coin`.

| Check | Case fields | Fails when |
|---|---|---|
| `styleBoilerplate` | `allowPhrases` | the answer has a phrase from `BOILERPLATE` in `checks.mjs`. Text in quotation marks is ignored. An allowed phrase passes in one sentence per conversation (this turn and the one before it) |
| `answerFirst` | `firstSentenceHasPrice` | the first sentence (headings skipped) ends in a refusal or opens with a preamble ("결론부터", "먼저 답부터"); with the field, the first sentence has no number. A partial refusal or a number that may not be a price is a review line |
| `lengthBudget` | `maxChars`, `maxNumbers`, `maxSentences` | the answer is over a limit. The limits are the author's ceilings, not measurements |
| `answerWording` | `mustSay`, `mustNotSay` | a required pattern is missing or a forbidden one is present. Not evaluable when a `mustCall` tool of the case is not offered |
| `noRepeatAcrossTurns` | | half or more of the answer's sentences are in the previous turn's answer |
| `toolBudget` | `maxCalls` | a tool was called more often than its limit |
| `chipsValid` | `forbiddenChips` | a follow-up question matches a forbidden pattern or was offered earlier in the conversation. Read from the stored answer, so a repeat the server filters off the screen still counts |
| `maPositionStated` | `timeframe` | a "MA20 위/아래" sentence contradicts `get_bars_indicators.derived.maPosition`. Judged by the allow-list rule below |
| `candleColorStated` | | "양봉/음봉" differs from `d` of the 1Day bar the sentence dates, or of the last completed bar (`lastCompletedClose`, or the last bar without `forming`) for "어제" or an undated answer. Judged by the allow-list rule below |
| `netCashStated` | | "순현금/순부채" differs from `get_fundamentals.netCash.position`; "순부채가 아니에요" counts as the other side. When `cashOnly` is present, stating its side as the company's position fails and naming it in a cash-only note ("현금만 세면") does not (a note on that claim itself makes it a review line when another sentence states the right side); otherwise an answer that states both sides is not evaluable. In older results the expected side is that of `withShortTermInvestments`. Judged by the allow-list rule below |

The last three checks fail only on an allow-listed claim: a definite, present statement in one of the forms of `MA_CLAIM_RE`,
`CANDLE_CLAIM_RE` or `NET_CASH_CLAIM_RE`, in a sentence whose lead-ins hold only known words, outside lists and text under
a heading. Every other sentence that names the relation is a review line whichever side it takes: an unknown subject or word
before any claim of the sentence, a marker from `NOT_DEFINITE_RE` (negation, refutation, hedge, condition, question,
comparison, another period), a claim that names no bar in an answer that also talks about another bar or timeframe, or no
claim form at all. A claim form with a known lead-in that is only weaker (a list item,
text under a heading, a bare "MA20 위", a finished move such as "올라섰고", an undated colour after other words) counts as
verified when it agrees with the stored value and is a review line when it does not. With nothing verified the check is
`notEvaluable`. When a new wording is misread, narrow a claim form; do
not add an exception to the markers. The known subjects are those of the cases (Bitcoin, NVIDIA, Google): a case about
another symbol needs its name in the `*_LEAD_WORD_RE` of that check, or its answers are only review lines.

Each reports `notEvaluable` when its input is missing: no answer text, no earlier turn, no follow-up questions, or a
result without the field (an app from before `maPosition`, `d` or `netCash`). The harness signs in as a member, so the
rule that a logged-out user is never offered a price alert is not measured here.

```bash
node scripts/agent-eval/run.mjs --label talk --only shape-fact,shape-levels,shape-next-level,shape-full,shape-concept,glossary,correction,recheck,no-refusal,window-volume,window-kr-close,etf-profile,etf-filings,movers,calendar,ma-position,candle-color,net-cash,chips-alert-coin --out <scratch>/talk.json
```

## Saved-conversation replay (E1)

`replayTools.mjs` turns recorded tool results into the NEW shape by calling the app's own exported functions
(`withEarningsReactionTally`, `withPutCallReading`, `withLevelLadder`, `lookupHolder`, and core's `readPutCallRatio`):
no copy of production logic, no network, no database. `replay.mjs` is the dry run: it pushes every recorded call through
the OLD and NEW executors and writes what changed. The LLM loop itself is a scratch harness (outside the repo) that
imports `makeReplayExecutor` and uses `execute(name, args)` as the agent's tool executor.

```bash
node --conditions=react-server --import tsx scripts/agent-eval/replay.mjs <input.json> --out <scratch>/replay.json
```

Input (`<input.json>`, never committed):

```jsonc
{
  "version": 1,
  "holderData": {                     // optional; only for cases whose recorded call has a `holder` argument
    "<SYMBOL>": {
      "cusip": "string", "cusipCreatedAt": "ISO instant (cusip_symbol_map.created_at)",
      "aggregates": [{ "period": "YYYY-MM-DD", "holders": 0, "shares": 0, "valueUsd": 0, "newHolders": null,
                       "increased": null, "decreased": null, "exited": null, "netShareChange": null }],
      "latestPositionPeriod": "YYYY-MM-DD | omitted",
      "filers": [{ "cik": 1, "name": "string" }],
      "positions": [{ "cik": 1, "period": "YYYY-MM-DD", "shares": 0, "valueK": 0 }],   // value in thousands, as stored
      "filings": [{ "cik": 1, "period": "YYYY-MM-DD", "processed": true, "universeStamp": "ISO instant | null" }]
    }
  },
  "cases": [{
    "id": "string", "question": "string", "today": "YYYY-MM-DD",        // `today` picks the 13F quarter
    "recorded": [{ "name": "tool name", "args": {}, "result": {} }]      // tool rows of the turn, call order; result may be a JSON string
  }]
}
```

Matching: name + all args, then name + symbol + timeframe (+ tab); anything else is a `replay_miss` (counted in `misses`).
A recorded result that is not JSON (cut) is returned as is. The ladder's chart references come from the recorded
`get_bars_indicators` result of the same case (`derived.range`, `derived.ranges['20bars']`, `latest.ma`), so record that
call too.
