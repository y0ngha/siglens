# Server Conventions

Server-side rules for Server Actions, route handlers, I/O, concurrency, the server data cache and the database. General coding rules live in [`CONVENTIONS.md`](CONVENTIONS.md), client rules in [`REACT.md`](REACT.md).

## Rule IDs

IDs follow the `REVIEW.md` "Rule IDs and references". Cite them as `SERVER.md#SA-1`.

| Prefix | Topic |
|---|---|
| `SA` | Server Actions, Route Handlers & I/O boundaries |
| `CC` | Concurrency, batching & background work |
| `DC` | Server data cache |
| `DB` | Database & migrations |

---

## HTTP Status Codes

```typescript
// ✅ Use built-in node:http2 constants — no external packages needed
import { constants } from 'node:http2';
const { HTTP_STATUS_BAD_REQUEST, HTTP_STATUS_NOT_FOUND } = constants;

// ❌ No local constant redefinition — node:http2 already provides standard constants
const HTTP_STATUS = { BAD_REQUEST: 400 };

// ❌ No hardcoded literals
return NextResponse.json({ error: '...' }, { status: 400 });
```

---

## Server Actions, Route Handlers & I/O Boundaries

Rules for code that sits on a trust or failure boundary: Server Actions (`entities/<x>/actions/`),
route handlers, adapters and anything else that talks to a DB, a provider or the network.

### Errors

<a id="SA-1"></a>

#### SA-1 — Server Actions never throw to the client

Wrap the whole action body in `try/catch` and return a typed error result (`{ ok: false, error: 'server_error' }`
or the slice's own error shape). An uncaught throw (DB failure, provider timeout, unknown id) reaches the client as
a 500 and breaks the calling hook. This holds for every action, including ones that look pure or file-backed.

- ❌ `return getProviderForModel(input.model)` unguarded; it throws on an unknown model id.
- ✅ The same call inside `try`, with `catch` returning `{ ok: false, error: 'server_error' }`.

<a id="SA-2"></a>

#### SA-2 — Wrap every boundary I/O in try/catch

DB queries, provider calls, auth/session reads and `response.json()` parsing can all throw. When one I/O call in a
module is protected, every I/O call at the same call depth must be protected the same way; return the error
result instead of letting the exception propagate. Log before returning (see SA-4).

- ❌ `response.json()` (can throw `SyntaxError`) outside any `try`, though sibling actions guard `getCurrentUser()`.
- ✅ It sits in `try`; `catch` logs and returns `{ ok: false, error: 'parse_error' }`.

<a id="SA-3"></a>

#### SA-3 — Keep the exception-safety scope when refactoring

If code declares a containment invariant ("X failing must not break Y"), the `try/catch` must cover the whole
guarded operation including setup (client construction, report building, initialization). Extracting a helper or
hook and leaving the construction outside the `try` silently turns a contained failure into an uncaught one.

- ❌ `const client = getDatabaseClient();` before the `try`: it can throw and bypasses containment.
- ✅ Construction inside the guarded block.

The inverse also holds: a best-effort side effect (syncing a hint cookie, warming a cache) gets its own `try/catch` and log,
separate from the primary lookup, so the function's return value depends only on that lookup and a failed side effect
cannot turn a confirmed result into a fallback one.

Cleanup code follows the same rule: do not call an unguarded cleanup step in front of a `try/catch`'d one
(for example `detachCulling()` before a guarded series removal).

<a id="SA-4"></a>

#### SA-4 — Log before degrading

An unexpected error that is turned into an error result, an empty value or a fallback must be logged first
(`console.error('[moduleName] operation failed:', redactDbErrorForLog(err))`, SA-26), otherwise the root cause is invisible. The same applies
when an optional cost-saving store (DB-backed cache, memo layer) is unavailable: log once per process, so a
misconfiguration that makes every request pay the full provider cost shows up in the logs. A bare `catch { return null }` or
`catch { return [] }` in a tool executor or loader is the same violation: the model or caller sees "no data" and the
cause is lost. Do not leave debug
`console.log` calls in actions, API modules or adapters; logging belongs at the boundary that handles the failure.

Which helper to log through: SA-26 (default), SA-19.

- ❌ `catch (err) { return { error: 'service_unavailable' }; }` leaves no trace of the cause.
- ✅ `console.error('[quoteAction] fetch failed:', redactDbErrorForLog(err))` first, then the same return.

<a id="SA-5"></a>

#### SA-5 — One status per outcome

A status that means "nothing to do" (`alreadyFresh`) must not also absorb failures, skip reasons or cooldowns when
the caller reacts to the status (revalidation, re-fetch, logging). Give every distinct outcome its own value
(`alreadyFresh`, `cooldown`, `failed`); otherwise outages look like normal success and callers invalidate caches
for values that were never confirmed.

<a id="SA-6"></a>

#### SA-6 — Fire-and-forget work has a timeout and swallows errors

Fire-and-forget `fetch()` calls carry a timeout (`signal: AbortSignal.timeout(5000)`), and fire-and-forget Server
Actions catch, `console.warn` and return normally; an error that propagates from background work blocks or breaks
the caller. When code reads back something written by an un-awaitable fire-and-forget write (for example a cache
`SET` the library does not await), a single immediate read can race the write and report a false mismatch: retry
the read a bounded number of times before concluding.

- ❌ A bare `await fetch('/cancel', { method: 'POST' })` in an action: it throws into the caller and can hang forever.
- ✅ The same call with the timeout signal, inside `try`; `catch` only warns.

### Input validation

<a id="SA-7"></a>

#### SA-7 — Validate in order: type, size, then parse

Check `typeof`/`instanceof` first, then length or byte size, and only then run a regex, `String()` conversion or
parse. A size cap placed after the regex still lets an oversized input trigger quadratic backtracking; stringifying
an untrusted object before the size check runs its arbitrary `toString()`. Validate size before mutating state too
(do not decrement a budget and then reject the oversized write).

<a id="SA-8"></a>

#### SA-8 — Match fixed codes as whole tokens

Do not detect fixed codes (SQLSTATE, error ids, constants) with `includes()` or an unanchored regex; user data such
as `pk_constraint_53300_check` produces false positives. Use `\b(code1|code2)\b`, or extract the code and test
`Set#has`.

<a id="SA-9"></a>

#### SA-9 — Enforce the real constraint at the server trust boundary

Never rely on client-side normalization (`trim()`, length limits) for a rule the server depends on. Whitespace-only
input that the client would have rejected must also be rejected by the server-side validator. Route handlers
reject invalid types and formats with `400` (not `204` or silence), and validate against an explicit allowlist
(`Set`), not a truthiness check.
A Server Action also never trusts a client-supplied upstream or provider symbol: resolve it server-side from the
validated asset identity.

<a id="SA-10"></a>

#### SA-10 — A "never throws" contract holds for every valid input form

A helper documented as never throwing (IP canonicalization, parsers) must be tested against every legal input shape,
not just the common one: IPv6 with a zone id (`fe80::1%eth0`), IPv4-mapped IPv6 (`::ffff:192.0.2.1`), empty and
oversized values. Either handle the shape or narrow the documented contract.

<a id="SA-11"></a>

#### SA-11 — Sanitize logged user input

Truncate or escape user-controlled payloads before logging (`JSON.stringify(body).slice(0, 500)`). A raw newline
turns one log record into two and can trigger log-based metric filters or poison parsers.

### External API contracts

<a id="SA-12"></a>

#### SA-12 — Verify field semantics against known reference events

Do not infer a provider field's meaning (timezone, unit, adjusted vs raw) from its name or how earlier code
treated it. Check it against an event whose real value is known (a central-bank decision, an exchange close) and
record the result next to the parsing code. UTC read as local wall-clock time shifts every consumer by hours with no
error. Judge when a value is final from several sessions' stamps, with margin past the latest.

A community-edited source (Wikidata and the like) read as "official" needs the same care: filter statements by end date
and rank (deprecated out, preferred-only when any preferred exists), and when one key (a ticker) matches more than one
item, return no result rather than merging both. Otherwise former officers and another company's accounts surface as
current facts.

<a id="SA-13"></a>

#### SA-13 — Pass range parameters and validate freshness

Endpoints that default to "latest available" may silently return old rows when a bound parameter (`to`, `limit`) is
omitted. Pass explicit range parameters, then validate that the result is fresh and complete enough for the caller
instead of trusting a 200.

### Timeouts

<a id="SA-14"></a>

#### SA-14 — Remote reads on a deadline-bound path carry their own timeout

Any new network read on a request path that has a time budget must be inside that budget with its own timeout, not
rely on the client library's default (some HTTP-based DB drivers have none). A hung read then degrades to the
fallback instead of consuming the whole deadline. For loops under a deadline, see CC-5.

A process-global rate gate is a shared budget: a request-path feature bounds how many gated calls one request may
queue (for example load metadata for the newest few items only, `FILING_META_LOAD_MAX`) and passes request-path
options (no retries, a short timeout, a total budget) instead of the cron-grade defaults, so one cold request cannot
starve the render-path callers that share the gate. Read only the part of a remote document that is used, and cache
that part.

- ❌ A tool queues 20 gated fetches with a 30 s timeout and retries, behind a gate that pages share with an 8 s budget.
- ✅ The request loads at most a handful of entries with the request-path options and head-only reads.

### Request trust & abuse

<a id="SA-15"></a>

#### SA-15 — Trust decisions use only non-spoofable inputs

Exemptions, quota bonuses and rate-limit classes must be keyed on values the client cannot forge: the client IP set
by the edge, a verified reverse-DNS result. Never key them on `X-Forwarded-For` fallbacks, `User-Agent` or custom
headers; a generic script client can claim to be a crawler. Public routes that call a paid upstream get a per-IP
rate limit through one shared helper, not a copy per route. A paid model generation that a visitor, crawler or public
API caller can repeat also needs a bound that survives a failed or unusable answer (one holder at a time, a backoff after
failure, saved text or an error for everyone else), and new reads on a public API path run inside the guard that forbids
the server's own model key.

<a id="SA-16"></a>

#### SA-16 — Security allowlists name exact patterns

An allowlist for verified hosts (reverse-DNS suffixes and the like) lists exact domain or subdomain patterns. A bare
suffix match admits unrelated hosts under the same parent (mail servers, dev instances). Pin the accepted pattern
with a test that includes a near-miss that must be rejected.

<a id="SA-17"></a>

#### SA-17 — Cap in-flight work per untrusted input

Work triggered per client-supplied value (DNS lookups, Redis calls) needs a per-value in-flight cap and a
memory-only rejection path once the cap is hit; otherwise one spoofed value can hold every slot and starve the
rest. Test the capacity bound, negative lookups (NODATA/NXDOMAIN) and mapped address forms, not only the happy path.

<a id="SA-18"></a>

#### SA-18 — An empty or malformed upstream result is not "no data"

A body of the wrong shape (a non-array where a list is expected, a missing field), an empty `200 []` for a range that
should have rows, or a 200 whose body carries only an `errors` array (a suspended or protected account, a partial
failure) is a failure, not an empty answer. Throw or return the error result so the caller degrades, and never cache it
or let it set a completion flag: a stored `[]` hides the gap for the whole TTL, and a swallowed chunk makes a partial
result look complete. The same holds for a durable completion marker: derive it only from writes that succeeded, so an attempt
whose write failed does not count as done.

- Keep three outcomes distinct: absent by nature (an ETF with no analyst coverage; cache it as a legitimate empty
  result), a failed load (never cached; an empty result for a non-empty window is returned uncached or with a short TTL
  so the next call retries), and a real zero. A tally is `null`, not `0`, when the data is unavailable.
- A long-TTL cache of a paged provider history validates coverage, not only non-emptiness: each page's first row falls
  near its requested start and the series begins at a known first period. Row-capped providers drop the oldest rows
  silently, so a truncated page is non-empty yet incomplete.
- A read that degraded to empty (a caught DB error turned into `[]`/`null`) never reaches its consumer as a plain empty
  result; in an LLM tool result it is an explicit `unavailable` marker or an error result, so the model does not report
  the outage as "no data".
- A parser refactor or "defensive" touch-up keeps the failure mode: do not skip a malformed row (`if (!row?.title)
  continue`, `?? []`) where the code used to throw. Add a tolerance only for a shape the provider is known to emit,
  pinned by a test.

- ❌ `Array.isArray(body) ? body : []` per chunk, then the merged result is cached or marks the day as done.
- ✅ A malformed chunk throws; the surrounding catch logs and degrades per SA-4.
<a id="SA-19"></a>

#### SA-19 — A Server Action that wants only the error name and code uses `logActionError`

`logActionError(tag, error)` from `shared/lib/logActionError` logs just the error `name` and driver `code` as one
object. Use it where a Server Action has no use for the message at all; the general rule for every other caught-error
log is SA-26 (`redactDbErrorForLog`), which keeps non-database messages readable. This refines SA-4: the failure is
still logged before degrading.

<a id="SA-20"></a>

#### SA-20 — Validators check semantic validity, not only shape

A format regex proves the shape, not that the value exists. Validate the meaning too (a real calendar date, an email
that parses, an error code that something actually emits) before acting on it or showing a success state.

- ❌ `/^\d{4}-\d{2}-\d{2}$/.test(date)` accepts `2026-13-45`.
- ✅ The pattern check is followed by a calendar check (round-trip the parsed date) before the value is used.

<a id="SA-21"></a>

#### SA-21 — Date keys come from the instrument's exchange time zone

A provider stamps a daily bar at the exchange-local session boundary, which is not UTC midnight (a London-stamped bar is
`23:00Z` of the previous day during summer time). Derive a day key from the timestamp in the instrument's exchange time
zone, never from `toISOString().slice(0, 10)`: the UTC slice dates those bars a day early for half the year with no error.

- ❌ `new Date(bar.time * 1000).toISOString().slice(0, 10)` for a Europe/London FX bar.
- ✅ Format the instant with `Intl.DateTimeFormat` and the instrument's `timeZone`, then test it with a summer-time bar.

<a id="SA-31"></a>

#### SA-31 — A day change comes from one series and one calendar

Take the previous value and day change from the series being shown (same contract, trading calendar and day boundary),
never another series or market calendar. Before labelling a provider's day change "vs previous close", check when its
day starts: a mismatch publishes wrong figures, even with the opposite sign, and raises no error.

<a id="SA-23"></a>

#### SA-23 — Untrusted, size-capped input is processed in linear time

Text a third party controls (filer HTML, user content) is bounded by a size cap, but a quadratic pattern inside the cap
still blocks the event loop for seconds. Use no `[^>]*`-style class that can cross the next opening delimiter (use
`[^<>]*`), apply a lazy `open[\s\S]*?close` pattern only up to a real close (find that span end with the same close
pattern the block regex uses, as `closedSpanEnd` in `entities/company-filings/lib/htmlToText.ts` does), and never run a
per-item scan that restarts at index 0 (slice forward instead). Pin it with a regression test that feeds a cap-sized
adversarial input under a time bound.

A scan that returns at the first match becomes a full fall-through once you add skip/continue conditions, so re-check
every per-item helper it calls (and its siblings in the same file) for searches from index 0 and for `slice(from)`
copies of the remainder: compute spans once or search a bounded window, and add one cap-sized adversarial test per new
skip class. Anchor label-only skip patterns to the whole line so they do not match the first words of real titles. A
callback that handles third-party input (a response or stream handler) catches, tears the connection down and rejects: a
throw there leaves the promise unsettled.

A helper that gains a new caller (for example when it moves to a shared file) gets its input bound re-checked: a
per-match `slice(0, index)` that is safe for a bounded caller is quadratic for an unbounded one. Bound constant factors
too (rescans per start item, look-ahead per blank line), not only asymptotic growth, and measure the adversarial test
locally with a wide margin (aim under 10 % of the test bound) because CI runners are several times slower.

- ❌ `/<!--[\s\S]*?-->/g` over a body with thousands of unclosed `<!--` rescans to the end from each one.
- ✅ The pattern runs only inside the span that ends at the last real `-->`; the unclosed tail is dropped.

<a id="SA-24"></a>

#### SA-24 — A display-only artifact passes the client's validator before the model is told it was shown

When a tool emits a block the client renders (a chart, a card) and then reports `rendered: true` to the model, the server runs the same validator the client applies. A block the client would drop must not be reported as shown, or the model narrates something the user never sees.

- ❌ Emit the block and answer `rendered: true` after only building it.
- ✅ `isChatVisualBlock(block)` gates both the emit and the reported flag.

<a id="SA-25"></a>

#### SA-25 — Authorization-gated responses never use long-lived `immutable` caching

A browser serves an `immutable` response without contacting the server, so the owner check is skipped after logout or account switch. Owner-only or tier-gated bodies use `Cache-Control: private, no-cache` plus an `ETag`: every reuse revalidates and re-runs the check, and unchanged bytes still answer 304.

- ❌ `Cache-Control: private, max-age=31536000, immutable` on an owner-only image.
- ✅ `private, no-cache` with an `ETag`.

<a id="SA-22"></a>

#### SA-22 — List every consumer before changing a provider method's failure mode

Changing a provider method to throw where it used to return a value (or the reverse) changes every caller, including the
ones inside `@y0ngha/siglens-core`: the library calls the app's provider implementations, for example its
fundamental analysis reads provider methods inside a bare `Promise.all`, so one new throw fails the whole analysis.
Grep the method name in the app and in `node_modules/@y0ngha/siglens-core/dist`, and guard or pin each caller before
changing the behaviour. When a throw is only meant to keep a fallback out of a cache, prefer returning the fallback
tagged as degraded with a short TTL.

- ❌ A decorator starts throwing on a second-source failure; the three app callers are guarded, the library path is not.
- ✅ The fallback value is tagged and cached briefly; no caller sees a new failure mode.

<a id="SA-26"></a>

#### SA-26 — Server code logs a caught error through `redactDbErrorForLog`

drizzle puts a failed query's bound parameters into the error message, and a catch cannot tell statically whether it holds a database error. So every `console.*` call in server code that passes a caught error (`catch (e)`, a `.catch(e => …)` callback, an `error` parameter) wraps it in `redactDbErrorForLog(e)` from `shared/db/redactDbErrorForLog`, and so does code that stores or returns an error's text (a delivery row's error column, a response body). Keep the fixed text before the error argument (`TOOLCHAIN.md#TC-38`). `src/__tests__/guards/dbErrorLogRedaction.test.ts` enforces this for logs; its header gives the full reason and what it cannot see.

<a id="SA-27"></a>

#### SA-27 — Sign-in paths trust provider identity data only after the same checks on every path

An OAuth or other sign-in entry path applies every check the email path applies before it looks up or writes a user:

- A provider's email is trusted only when its verification claim is strictly `=== true`; the adapter refuses otherwise, before any lookup, and the writer that records `email_verified = true` states the invariant it relies on.
- An identifier with a canonical form (email: trim + lowercase) is normalized at the single entry point of every path that reads or writes it, and again at the repository boundary (`findByEmail`, `createOAuthUser`), because the column's unique constraint is case-sensitive.
- A documented "already normalized" input contract is enforced in code, not assumed.

Without these, a mixed-case or unverified address bypasses the duplicate check or squats another person's account.

- ❌ The OAuth adapter passes the provider's raw `email` to `findByEmail` and inserts it as verified.
- ✅ The adapter requires `email_verified === true`, normalizes the email once, and the repository normalizes again.

<a id="SA-28"></a>

#### SA-28 — A promise-returning function never throws synchronously

A non-`async` function returning a promise, or a chain started on a call that can throw, lets a sync throw skip the
caller's `.catch`. Make it `async`, or start with `Promise.resolve().then(() => call())`.

- ❌ `return load(id).then(parse)` where `load` may throw first

<a id="SA-29"></a>

#### SA-29 — A read-only "is there a result?" check reads the cache key, not the generation path

A mount-time or background check calls the cache read directly: a GET route over the core `peek*` helper. It never reuses the generation stream route in a cache-only mode, which meters quota, takes a concurrency slot, loads every input and ignores the viewer's model settings.

- ❌ A one-line summary strip opens the analysis SSE route with `cacheOnly`.
- ✅ It GETs a route that peeks the cache key.

<a id="SA-30"></a>

#### SA-30 — A global or fire-and-forget read is a GET route, not a Server Action

Next runs one client's Server Actions one at a time, and they share the router's action queue. A mount-time, first-interaction or rarely-changing read behind an action queues behind slow actions and can revert a navigation fired by the same event (the URL bounces back). Use a cacheable GET route handler and `fetch`.

- ❌ A hook calls a Server Action on the first pointer event, which is often a tab click.
- ✅ It `fetch`es a GET route.

---

## Concurrency, Batching & Background Work

<a id="CC-1"></a>

#### CC-1 — Bound provider fan-out

Never fan out an unbounded `Promise.all`/`Promise.allSettled` over provider calls. Name the limit per call site
(`QUOTE_CONCURRENCY`, `SYMBOL_CONCURRENCY`, ...), process items in chunks of that size and await each chunk. Provider
limits differ (FMP depends on the plan, `yahoo-finance2` is unofficial, LLM providers depend on the API tier), and
two chunked pipelines started together double the effective concurrency. Use `Promise.allSettled` inside a chunk
when one failure must not discard its siblings.
When job durations vary under a caller deadline, chunk-and-await (or round-robin slot pinning) lets a fast job wait
behind a slow one while capacity sits idle; use a first-free-slot FIFO semaphore with a wait deadline instead.

- ❌ `Promise.allSettled(SECTOR_STOCKS.map(fetchQuote))`: every symbol at once.
- ✅ Await `chunked(SECTOR_STOCKS, QUOTE_CONCURRENCY)` chunk by chunk.

<a id="CC-2"></a>

#### CC-2 — A gate protects only the work that depends on it

An early return or guard (`if (changed === 0) return`) must not skip downstream work whose input is not derived from
the gated value. It is safe when everything after it is derived from the gated input (an empty `fresh` list makes
`fresh.filter(...)` empty too); it is unsafe when a later step re-queries the DB or another source for state that is
independent of the gated input. Gate the specific side effect (a cache invalidation) and let the rest fall through.

<a id="CC-3"></a>

#### CC-3 — Capped loops report processed vs total

A scan with a per-run cap (`LIMIT = 20`) must report how many rows it processed and whether the limit was hit, so
"finished" and "stopped at the cap" are distinguishable in logs and return values.

<a id="CC-4"></a>

#### CC-4 — Reset counters per pass

Counters in multi-pass jobs (`failed`, `processed`) are reset at the start of each pass or count distinct rows. A
counter that accumulates across passes counts attempts, can exceed the table size and misleads the closing summary.

<a id="CC-5"></a>

#### CC-5 — Hold a lock only as long as the per-item timeout allows

When a loop holds a lock or TTL-bound slot, give every iteration its own timeout; a deadline checked only between
targets lets one hung target keep the lock past its TTL.

<a id="CC-6"></a>

#### CC-6 — A long gate must not engage while capped work remains

A per-run cap combined with a long re-run gate (hours) drains a backlog extremely slowly. Set the long gate only
when the backlog is empty (return `pending` from the capped step), so the backlog drains over consecutive short runs,
or document the drain time next to the cap.

<a id="CC-7"></a>

#### CC-7 — Time budget is the sum of worst cases

For a unit chaining several capped steps (ingest + analysis + sequential translations), the documented time budget
is the sum of each step's worst case, written next to the caps. A budget claimed from the typical case silently
exceeds the platform timeout.

A step documented as "DB only" gains no external call: compute a derivation in the step that already resolved its
inputs, and update that step's comments, budget and lease in the same change.

<a id="CC-8"></a>

#### CC-8 — Bound a drain loop with a sufficiency condition

"Drain until empty" never terminates for sources that produce faster than the job consumes. Stop on a sufficiency
condition (enough processed this run, backlog below a threshold) and make sure the downstream gate can still engage.

<a id="CC-9"></a>

#### CC-9 — Retry and fallback decisions are sticky across steps

When retry or fallback logic repeats a function, state that was reduced or decided earlier (a consumed budget, "this
provider is stalling, use the fallback") is passed through explicitly, for example one ref created above the retry
loop. Re-initializing it per call or per step resets the reduction (a multi-step turn pays a stall timeout on every
step) and loses what earlier attempts learned.

<a id="CC-10"></a>

#### CC-10 — State concurrency bounds per path, and make limit checks atomic

- A concurrency comment names the bound per code path. Two chunked calls inside one `Promise.all`, or another fetch
  running alongside, add their in-flight counts, so "batch-wide limit N" is false unless one shared limiter enforces it.
- A count-then-insert limit check (per-user cap) races across tabs and requests. Run it in a transaction holding a row
  lock on the owner, and let an item that already exists bypass the cap instead of failing the re-add.
- Take row locks in one parent→child order on every path; a batch job (cron prune) that locks child rows first
  deadlocks (40P01) against user paths that lock the parent first. An FK insert takes only KEY SHARE on the parent, so
  lock the parent row explicitly (`FOR NO KEY UPDATE`) before inserting the child.

<a id="CC-11"></a>

#### CC-11 — A "backlog is empty" gate needs a drain guarantee, and counts the right unit

A gate that waits for a backlog to reach zero stalls forever unless every failure mode either drains the backlog or
is surfaced as a separate state. Give each failure mode an exit (retry cap, dead-letter, skip-with-record) and bound the wait.

- Count per the unit the policy names: a "N days of failure" counter increments once per day, not once per run.
- A blanket outage (provider down, auth failure) is not a per-symbol fault; do not charge it against each item's failure budget.
- One counter per failure kind, each with its own cap and give-up reason, in one map typed `satisfies Record<FailureKind, ...>` (shared with the fake); one counter against several caps lets one kind spend another's budget.
- A per-row failure backs off before its capped give-up; a version-keyed job records the version it failed at, and a transient "missing" result is seen on separate days before it is terminal.
- ❌ Gate holds until `pending = 0`, while an item that always errors never leaves `pending`; a per-run counter trips the threshold in one busy day.
- ✅ Failing items move to a terminal state after a cap, the day counter is keyed by date, and an outage trips a run-level breaker instead.

<a id="CC-12"></a>

#### CC-12 — Enforce ordering preconditions in code with a durable gate, and alarm on liveness

A correctness precondition ("job A must run before job B") written only in a comment or runbook drifts from the
deploy script and breaks silently. Encode it as a durable check the dependent step reads (a stored watermark or
marker row), and add an alarm for the gate that never opens so a stalled prerequisite is noticed.

- ❌ "Runs after the ingest cron" in a comment while the schedule says otherwise.
- ✅ The dependent job refuses to run until the prerequisite's durable marker for that period exists.

<a id="CC-13"></a>

#### CC-13 — No item or step may starve another in a shared run

In a job that processes a backlog or chains several steps under one deadline, give each step its own reserved share
of the budget, and track attempts so a permanently failing item rotates out of the front of the queue. Otherwise one
slow step (a long backfill) or one poison item consumes the whole run and the rest never executes.

- ❌ A 13F backfill eats the shared deadline, so the filings step never runs; a failing newest item is retried first forever.
- ✅ Each step gets a bounded slice, and items record attempts so failures move to the back.

<a id="CC-14"></a>

#### CC-14 — Give an early-started promise a no-op rejection handler at creation

A promise started early and awaited only after other work (`await Promise.all(...)`) can reject while nothing is
listening, which surfaces as an unhandled rejection. Right after creating it, attach `void p.catch(() => undefined)`,
then still `await` the original so the error reaches the real handler.

- ❌ `const p = load(); await Promise.all(others); await p;` (a rejection of `p` during `Promise.all` is unhandled).
- ✅ `const p = load(); void p.catch(() => undefined); await Promise.all(others); await p;`

<a id="CC-15"></a>

#### CC-15 — A rotation or scan cursor advances only by the units actually attempted

A cursor over a rotating or paged backlog moves by the number of units processed in this run, not by the planned tick or
page size. A run cut short by a deadline, cap or overflow that advances the full size skips the unprocessed units for a
whole rotation.

- ✅ `cursor += attemptedCount;`

---

## Server Data Cache Rules (`unstable_cache` / `fetch`)

In production the Next data cache (every `unstable_cache` entry and every cached `fetch()`)
lives in S3 under a prefix that is **shared across deploys**:
`siglens-isr/data-v<DATA_CACHE_VERSION>-next<next version>/fetch/`
(`cache-handler/config.mjs`). Page/HTML entries stay build-scoped. A deploy therefore does
**not** clear cached data, and during a rolling deploy old and new builds read each other's
entries. If you change what a cached function returns without changing its key, the new code
reads values in the old shape (and the old code reads the new shape).

When you change the **shape or meaning** of a cached value, change its key in the same PR:

| Change | Do this |
|---|---|
| One cache entry's return shape (fields added/removed/renamed, units, enum values) | Bump that call site's versioned keyPart: `['bars-static-v2', …]` → `'bars-static-v3'`. If the key has no version yet, add `-v1` now. |
| A helper shared by many cached call sites changes shape, or the entry wrapper/serialization changes (`cache-handler/serialize.mjs`, `index.mjs` entry) | Bump `DATA_CACHE_VERSION` in `cache-handler/config.mjs` (the whole data cache restarts cold once). |
| The data must be re-read on every deploy (e.g. legal terms published "effective on deploy") | Put the release id (`process.env.GIT_SHA`) in the keyParts — see `RELEASE_ID` from `shared/config/release.ts`, used in `entities/terms/api.ts`. Use sparingly: that entry goes cold every deploy. |
| A Next.js upgrade | Nothing — the Next version is part of the prefix. |
| Only the request changes (`fetch()` URL, headers, body) or the TTL/tags | Nothing — the key or the read-time check already changes. |

**The rule covers every layer that stores the value, not just the one you edited.** A single payload is often
cached in several places: the Redis snapshot or `getOrSetCache` key, the `unstable_cache` keyParts of each page or
loader that reads it, and auxiliary keys such as last-good, stale-fallback or per-section copies. When a cached
value's shape **or meaning** changes (a field's unit, what a ratio is computed from, which period a figure
represents), grep for every key that holds it and bump each one in the same PR; bumping the producer's key while a
page-level `keyParts` or a last-good key keeps the old version serves the old meaning through the surviving layer.

- ❌ Snapshot key bumped to `v3`, but the page's `unstable_cache(load, ['flows-page', symbol])` and the last-good key
  stay unversioned, so deploys keep serving old-shape values from them.
- ✅ `rg` the payload's builder and consumers, and bump the snapshot key, every consumer's keyParts and the
  auxiliary keys together.

**`staticSymbolCache` / `cacheNonEmpty*` keys** are keyParts only: the wrapper passes a fixed
callback and prepends `STATIC_SYMBOL_CACHE_VERSION` (`'ssc-v1'`), so two call sites with the same
keyParts read **the same entry**. That makes key stability the call site's job:

- Build keyParts only from inputs that decide the result, so every build produces the same strings.
- When a fetcher's return shape or meaning changes, add or bump a `-vN` keyPart for that call site in the
  same PR (`'fundamental:profile'` → `'fundamental:profile-v2'`).
- Never let two call sites share keyParts unless they return the same data. Check with
  `rg "staticSymbolCache|cacheNonEmpty"` before adding a key.
- Bump `STATIC_SYMBOL_CACHE_VERSION` only when the wrapper itself changes meaning; that retires every
  entry it owns at once.

The old prefix/keys are not deleted by hand; the bucket's 7-day lifecycle removes them.

### Cache Correctness Rules

<a id="DC-1"></a>

#### DC-1 — Cache keys include every result-affecting input

Every parameter that can change the output is in the key, and when a function gains a parameter (a `limit`, a new
option) every key construction site is audited. A closure-captured value that is not in the key makes different
requests share one entry. This includes dedup hashes: a snapshot's `content_hash` must cover every field that can
differ between users (chart data, locale, plain-language prose); a field missing from the hash means a second user
silently inherits the first user's row. Canonical detail lives in the JSDoc of
`entities/shared-analysis/lib/contentHash.ts`.

A new module or field added to a shared cached provider call is an opt-in option per caller with its own key suffix.
Existing callers keep their key, cache entries and response size; a global key bump empties every caller's cache at
deploy and makes lite paths fetch data they discard.

- ❌ `limit` is added later and the key stays `bars:${symbol}:${timeframe}`.
- ✅ `bars:${symbol}:${timeframe}:${limit}`.

<a id="DC-2"></a>

#### DC-2 — Key formation is identical for every caller class

Optional key fields are included or excluded the same way for every caller class (bot, user, prewarm, server). A
request path that skips a key input creates its own namespace, so prewarmed entries never hit for that class.
When a dependency adds an optional field to its key builder, grep every call site and update them together; types
and unit tests will not catch it, so add a test that the classes hit the same key. Writers that share a key build it
from, and read with, the same inputs; a parity test compares those inputs, with a case where they would differ.

<a id="DC-3"></a>

#### DC-3 — Every branch stores the same cached shape

Background jobs, retry paths and fallbacks write the same fields as the main path (`fmpSymbol` present on both).
A narrower shape from one path is read later by code that assumes the full shape.

<a id="DC-4"></a>

#### DC-4 — Wrap multi-use RSC loaders in React `cache()`

A loader called several times per request (for example one provider constructed three times in one page) is wrapped
in React `cache()` and called through the same helper with the same arguments; `cache()` dedupes by reference
identity, so a different wrapper or equal-but-distinct argument objects miss. Document any discard cost when work is
started early (`cache()` also replays rejections).

<a id="DC-5"></a>

#### DC-5 — Rehydrate every `Date` field after the JSON round trip

`unstable_cache` serializes to JSON, so a cache hit returns `Date` columns as strings while the type says `Date`.
Rehydrate each Date field next to its siblings in the read path, and extend that code whenever a new Date column is
added.

<a id="DC-6"></a>

#### DC-6 — Count remote round-trips and bytes before claiming savings

Reordering lookups can put a large shared-cache read in front of every request: the command count stays the same
and the bytes multiply. Count round-trips and payload size per path, and remember that helper mocks hide both. New
short-lived entries never reuse a key that still holds legacy values in a different shape or TTL (see the key
versioning table above).

<a id="DC-7"></a>

#### DC-7 — On refresh failure serve the last good value

A memo or cache that refreshes periodically returns the previous (even expired) value when the refresh fails, and
keeps its expiry so the next call retries. Returning an empty value turns a transient failure into wrong answers
(entries briefly classified as unknown).

A negative memo stores "not found" only for a definite negative answer, so every error path that would collapse to null
or an empty series (a throwing lookup, a failed cache read) stays distinguishable (tagged result, rethrow) up to the memo
decision.

<a id="DC-8"></a>

#### DC-8 — Keep a short-lived fallback write when removing a cache layer

A cache layer often also absorbs failures of the layer behind it (DB unavailable). Before removing one, write down
what it absorbed and keep a short-TTL fallback write for the DB-unavailable path, otherwise an outage becomes
repeated provider calls. Back the fallback with a test that fails when the write is removed (see TESTING.md#TE-13).

<a id="DC-9"></a>

#### DC-9 — State the cache's staleness window and never write what every read discards

Document the accepted lag next to a time-bounded cache: which changes (a moved date, a newly scheduled event) can
stay invisible for up to the TTL, not only the one guarantee it gives. A cache derived from another cache keeps a value
no longer than the moment every layer below it has turned over. If the read-side freshness check rejects a
class of values, skip the write for that class with the same predicate; a write that every read discards costs a
round-trip for nothing.

```ts
// ❌ stores past-dated results although isFresh rejects them on every read
await cache.set(key, report, ttl);
// ✅ one predicate decides both write and read
if (shouldCache(report)) await cache.set(key, report, ttl);
```

<a id="DC-10"></a>

#### DC-10 — Invalidation must outlive requests already in flight

A request that started before an invalidation can finish after it and write the stale value back. Invalidate in a way
that the late writer cannot undo: clear the in-flight (single-flight) promise too, and record a tombstone or bump a
generation that every writer re-checks before it stores. Decide the re-check's failure mode on purpose; if the store
holding the tombstone errors, fail closed (skip the write) rather than storing unchecked.

```ts
// ❌ delete the key; a slower in-flight load then sets the old value again
await cache.del(key);
// ✅ tombstone first, and the writer re-checks it before set
await cache.set(tombstoneKey, now, ttl);
if (!(await isTombstoned(tombstoneKey, startedAt))) await cache.set(key, value, ttl);
```

---

## Database & Migrations

<a id="DB-1"></a>

#### DB-1 — Migration journal entries are in chronological order

`drizzle/meta/_journal.json` lists migrations earliest first; out-of-order entries break drizzle-kit's assumptions.
If an applied migration turns out to be wrong, do not edit it retroactively; add a new forward migration.

<a id="DB-2"></a>

#### DB-2 — Every migration file is registered in the journal

An `.sql` file in `drizzle/` that is not in `_journal.json` is ignored by `drizzle-kit migrate` and becomes dead code
with duplicate-schema risk. Each SQL file has a journal entry.

<a id="DB-3"></a>

#### DB-3 — Published seeds are immutable; publish a new version

Seed rows written with `onConflictDoNothing` (terms, privacy text) cannot be changed by editing the source file once
the row exists. Publish a new version (new id, effective date) instead of editing the committed one. Generated
manifests follow the same logic: after editing sources run the generator (see `I18N.md#I18-1`) so downstream output is not stale.

<a id="DB-4"></a>

#### DB-4 — Scripts that write to an env-resolved DB call the remote-write guard first

A script writing to a database resolved from the environment calls `guardRemoteWrite(databaseUrl, '<name>')`
(`db/scripts/lib/dbTarget.ts`) before connecting. Docs must not claim broader coverage than the code provides
(for example "covers every `yarn db:*` script") unless every such script calls it.

<a id="DB-5"></a>

#### DB-5 — A new table that references `users` joins the dev-seed exclusion list

`scripts/db-dev-seed-from-prod.sh` copies production data into a dev database and must not copy per-user rows. Add every
new table with a foreign key to `users` to its `EXCLUDED_TABLES` in the same change; its test fails otherwise. A schema
change reaches that script and `scripts/__tests__`, so derive the test scope from the file graph and include them
(see `REVIEW.md#RT-1`), not just `src` paths.

- ❌ New `users`-FK table, scoped test run over `src/` only, CI catches the missing exclusion.
- ✅ Table added to `EXCLUDED_TABLES` and `scripts/__tests__` run locally.

<a id="DB-6"></a>

#### DB-6 — Multi-step state transitions are atomic or leave a durable pending record

A transition spanning several writes (mark a ledger row processed and recompute the dependent aggregate, replace rows
and re-apply derived state, switch a mode) must not have a crash window in which one step is committed and the next is
lost. Do all steps in one transaction, or write the follow-up work into a durable "pending" record in the same
transaction that a later run drains.

- ❌ Mark the input processed, commit, then recompute; a crash between them leaves the recompute never done.
- ✅ Mark processed and enqueue (or perform) the recompute in the same transaction.

<a id="DB-7"></a>

#### DB-7 — Compare timestamps from one clock

Do not compare an app-clock timestamp (`new Date()`, `Date.now()`) with a DB-clock one (`now()`, a `defaultNow`
column) in a predicate or guard; skew flips the result. Take both from the database in the statement, or both from
one injected value.

<a id="DB-8"></a>

#### DB-8 — Baseline and eligibility rules key on the ingestion fact, not wall-clock or mapping time

A rule such as "is this the first observation / a baseline" must be decided from the recorded fact about the data
(the period or filing date it describes, the ingestion order) rather than when the code happened to run or map it;
wall-clock rules are wrong for backfill and replays.

- ❌ `isBaseline = now - createdAt < window` — a backfilled old row is misclassified.
- ✅ Decide from the stored period or ingestion marker, so a replay yields the same answer.

<a id="DB-9"></a>

#### DB-9 — Dedupe batch upsert inputs by the conflict key before chunking

A multi-row `INSERT ... ON CONFLICT DO UPDATE` fails the whole statement (Postgres `21000`, "cannot affect row a second time")
when two input rows share the conflict-target key. Collapse the whole input to one row per key before chunking, by a
documented deterministic keep rule, so the same input always writes the same row. The generic helper keeps the last row per
key, which is what sequential single-row upserts would have left. Where "last" means nothing (several symbols claiming one
identifier), use a domain rule that ignores input order, such as keeping the already-mapped live symbol and otherwise the
lexicographically smallest one, and return the dropped rows so the caller can log them.
Many-to-one mappings (two symbols resolving to one identifier) produce such duplicates only at production scale, so a
small-universe rehearsal will not surface them. Cover it with a duplicate-key batch test against a real Postgres; mocks do not raise `21000`.

- ❌ Map rows to the target key and insert in chunks; one duplicate aborts the whole run.
- ✅ `uniqueForUpsert(table, rows, keyOf, log)` (last row per key, one warning when rows were dropped) or a domain resolver like `resolveCusipMapConflicts` first, then chunk and upsert.

<a id="DB-10"></a>

#### DB-10 — A result that may depend on one user's input carries a marker every writer sets

A stored result that may be conditioned on one user's input (holdings) records that in a required column
(`personalized`). Every reader that reuses the row for others (statistics, prior-result context, public pages) filters
on it; find the readers by grepping the repository, and treat a legacy `NULL` as unknown, not as false.

- ❌ An outcome capture and a prior-analysis read take every row, so one member's holdings-based plan feeds other users.
- ✅ The capture takes `= false`; the prior read takes `false`, or `NULL` only where the tier rules holdings out (`free`).

<a id="DB-11"></a>

#### DB-11 — Exactly-once sends: terminal writes never overwrite a success, and streams cross-check each other

A send that must happen once per recipient keeps its outcome in a durable record, and:

- The final status write is conditional (`WHERE status <> 'sent'`); a late failure path never overwrites `sent`.
- With an idempotency-keyed provider, an "already accepted" rejection on a retry is a success, and "in flight" means retry later without spending an attempt. Neither is a send failure.
- When two jobs can mail the same person (e.g. a welcome and a regular report), each checks the other's sent and in-flight records before claiming, so a retry or a duplicate cron invocation cannot send both.

- ❌ `UPDATE ... SET status = 'failed'` after the provider rejected a retry with "already accepted"; the delivered mail is recorded as failed and re-sent.
- ✅ Map the rejection to success, guard the write with `status <> 'sent'`, and exclude recipients the other stream already sent to or has in flight.

<a id="DB-12"></a>

#### DB-12 — Row-mutating data methods bind ownership inside the statement

A repository method that links, updates or deletes rows owned by an identity takes only the authenticated `userId` (or states the guest case, `user_id IS NULL`) and puts the owner in the `WHERE`. Any proof the action needs (a verified address, `email_verified`) is derived in the same statement, not taken from an argument the caller could pass wrongly. An unguessable row id is not authorization. A child table under an owner-scoped parent takes the owner too, not the parent's id.

- ❌ `deleteLink(id, email)` that trusts the caller-supplied email, or `update ... where id = $1` alone.
- ✅ `update ... where id = $1 and user_id = $2` (and `email_verified` joined in the query).
