# Review, Gates and Rule Documents

How work is checked, how review findings are handled, and how the rule documents are kept.
Cite rules as `REVIEW.md#RT-1`. The agents and their routing table are in the root `CLAUDE.md` "Agent System".

**Rule IDs** follow "Rule IDs and references" below.

## What a review reads

The reading list by kind of diff lives in `.claude/agents/review-agent.md` (with its `.codex/agents` mirror) and
`.github/workflows/claude-code-review.yml` (CI review). A rule document added to the root `CLAUDE.md` "Rule Homes"
table is added to all of them; the workflow file goes in its own PR.

### Copy and screens

Guards do not judge wording or screen structure, so review does.

- A diff that adds or changes user-visible text (`messages/*.json`, mail templates, `db/seeds/guide/**`, JSX text, metadata)
  is read against `UX_WRITING.md`. Quote the string and the rule ID in the finding.
- A diff that adds a screen, a flow step, a modal, banner, nudge or empty state is read against `UX.md`, then `DESIGN.md`.
  The author states the screen's one expected action (`UX.md#UX-1`); a second filled button is a finding.
- Copy written by an implementation sub-agent gets the same pass: its prompt names `UX_WRITING.md` and `UX.md`.

## Review loop

### Handling Findings

When review-agent returns findings, fix both `required` and `recommended` findings directly.

**Skip a finding only if it is:**
- A false positive — the code is correct and the concern does not apply in context
- Too trivial to justify a fix — e.g. minor comment wording with no functional or readability impact

All other findings should be fixed. When in doubt, fix it.

If **all** findings (required and recommended) are skipped, proceed directly to `mistake-managing-agent`.

### Regression Detection

When review-agent marks a finding as a **regression** (a fix applied in a previous round that was reintroduced):

1. **Stop and notify the user before fixing.** Do not silently repair it.
2. Report: which round originally fixed it, what reintroduced it, and what the systemic cause is.
3. Only proceed to fix after notifying the user.

### Invoking review-agent (Round 2+)

review-agent runs in an independent context each round — it has no memory of previous rounds.
To prevent redundant re-reading of already-reviewed files, pass the previous round's findings when invoking round 2 or later:

```
Review the code on branch {branch}. This is round {N}.

Previous round findings (already fixed):
{previous findings JSON}

modified_files (files changed in this fix round):
{list of file paths you edited}

Focus only on modified_files above.
Do not re-review files that were already approved in the previous round.
```

This ensures review-agent only reads the files that were actually modified in the fix round, not the full diff against master.

### Exit Signal Contract

Every sub-agent ends its response with a JSON exit signal and nothing else.

```json
// review-agent — approved
{ "agent": "review-agent", "status": "approved" }

// review-agent — findings exist
{ "agent": "review-agent", "status": "changes_requested", "round": 1, "findings": { "required": [...], "recommended": [...] } }

// review-agent — loop limit reached
{ "agent": "review-agent", "status": "loop_limit_reached", "round": 3, "message": "..." }

// mistake-managing-agent — success
{ "agent": "mistake-managing-agent", "status": "done", "promoted": 2 }

// mistake-managing-agent — failure
{ "agent": "mistake-managing-agent", "status": "failed", "reason": "..." }

// git-agent — new PR created
{ "agent": "git-agent", "status": "done", "action": "pr_created", "pr_url": "..." }

// git-agent — existing PR updated
{ "agent": "git-agent", "status": "done", "action": "pr_updated", "pr": 23 }

// git-agent — failure
{ "agent": "git-agent", "status": "failed", "reason": "..." }
```

## Gates

<a id="RT-1"></a>

#### RT-1 — Verify gates by running them, and verify claims exhaustively

- "Tests/lint/format/build pass" is reported only after the command ran and its full output (exit code, warning count) was read. Never trust the last line of piped output; read the exit code.
- A `@y0ngha/siglens-core` version bump has no changed files in `src/`, so the consumers are every importer of each changed core export: grep the export name across `src` and run those tests (e.g. a changed tool spec is also pinned by the public `src/app/api/v1` tests), not only the folder you edited.
- Source-scanning guards also live in route/slice `__tests__` folders outside `src/__tests__/guards` (`src/app/[locale]/__tests__`, `src/shared/i18n/__tests__`). When a change moves calls, directives (`'use client'`) or exports into a helper, include those folders in the scope and update the guard to follow the moved code.
- Derive the test scope from the file graph (changed files + their consumers), not a hand-typed path list — `[bracketed]` dynamic-route directories are easy to miss. Always include `src/__tests__/guards` and `src/shared/i18n/__tests__` (e.g. `noClientHookInServerComponent`), because scoped runs skip the repo-wide guards. Before removing a `'use client'` directive, confirm the component calls no client-only hook.
- Run `yarn format:check` before committing; a skipped formatter pass is the most common gate miss.
- Rerun every gate covering a file after each code-changing review fix, React Doctor included; a pass on the earlier version does not carry over to the fixed one.
- A claim of cleanup ("removed the dead mocks from both files") is verified with a repo-wide grep, and a claim of absence ("the page has no such control") is checked against the component source, not inferred from the rendered page.
- A rule added or sharpened in a PR is swept across that PR's own diff before pushing (grep for the violating pattern in every changed file), not only the file the reviewer named; otherwise the PR violates its own new rule. The same sweep applies to any review finding that names a pattern, even when no rule text changed: grep the whole PR diff for that pattern before pushing the fix. "Every changed file" includes test files and test helpers: code rules (the "Enforced rules" table in `docs/conventions/CONVENTIONS.md`, CP-4, CP-6) apply there too, so a sweep limited to production files leaves the same violation behind.
- ❌ `yarn vitest run src/a src/b` reported as "all green" while `src/app/[locale]/[symbol]/__tests__` was never executed. ✅ Run the scope derived from the changed files plus `src/__tests__/guards`, then read the failures.

## Agent Working Rules

<a id="RT-2"></a>

#### RT-2 — Sub-agents are read-only; protect uncommitted work

- Review and other auxiliary sub-agents never run a formatter in write mode and never perform git writes. Only `git-agent` writes to git.
- Never `git checkout -- <file>` (or `git restore`) a file that holds uncommitted work: it reverts to HEAD and silently discards the real edit together with the scratch tweak. Copy the intended content first, or revert by anchored edit.
- ❌ Falsification-test a fixture by editing it, then `git checkout -- file` to undo. ✅ Copy to a temp path first, or undo with the same anchored replacement.

<a id="RT-3"></a>

#### RT-3 — Confirm a file is new before using `Write`

`Write` overwrites silently. Before writing a file you believe is new, confirm it does not exist; an `M` (not `??`) in `git status` for such a file means you overwrote something, and passing tests do not detect deleted tests. For existing files use `Edit`, and check the deleted-line count of the diff.

## Rule documents

**Rule IDs and references.** A rule that code or another doc cites carries a short, stable ID: an `<a id="CP-2"></a>` line directly above its heading (`#### CP-2 — title`). IDs are never renumbered or reused; delete a rule only together with every reference to it, and list the deleted ID on a `Retired IDs: A-1, B-2` line (one per rule-home file, right after its prefix legend) so it is never issued again. A new ID is the highest number among that prefix's anchors and retired IDs + 1 (a review-time rule; the guard checks the items listed next, not the number). Cite as `FILE#ID` — the basename for `docs/conventions/*` files (`CONVENTIONS.md#CP-2`, `TESTING.md#TE-1`), the repo-relative path for CLAUDE.md files (`src/app/CLAUDE.md#AP-1`). `src/__tests__/guards/ruleReferences.test.ts` fails on a dangling reference, on a retired ID that has an anchor or is cited (bare IDs too), and on a malformed or duplicated `Retired IDs` entry.

**Promotion.** Review fixes are first logged in the local scratch file `docs/__agents_only__/fix-log.md` (gitignored, shared across worktrees, append-only for other sessions). When the same violation recurs, `mistake-managing-agent` promotes it as a durable rule (do/don't + why, at most one ❌/✅ pair, no PR narration) into its home (root `CLAUDE.md` "Rule Homes") and assigns the next ID (see above; never fill a gap left by a removed rule). Rule documents are read in full on every review, so their total size is budgeted by the
`Rule-document budget` line of the root `CLAUDE.md`. The budget only goes down; raising it needs the user's approval stated in the PR body. `yarn rules:size` prints per-file bytes and headroom, and `src/__tests__/guards/ruleDocSize.test.ts` fails when the rule documents (`docs/conventions/*.md`, the root and layer `CLAUDE.md` files, `skills/CLAUDE.md`) exceed it. Before adding a rule, `mistake-managing-agent` checks the headroom and greps **every** rule home (not only the destination) so a rule is never duplicated: an existing rule is extended by at most one sentence or example. A rule with a crisp syntactic test is reported for mechanization instead of written as prose. When headroom is short, it first frees bytes by shrinking rules that a lint rule or guard now enforces, merging duplicates into the older ID, and retiring rules about things that no longer exist; a bullet no other doc, lint rule or guard states is never deleted.

**Public vs local.** `docs/conventions/` and every CLAUDE.md are public. Infra IDs, resource names, runbook steps, audit results and production incident detail stay in the local `docs/architecture/` runbooks.

**Deleting guidance.** Before removing a block of "generic" guidance, check each bullet: if no other doc, lint rule or code states it, keep or move it. Trimming generic advice has dropped real rules before. A compression keeps each rule's exact scope: compare subject and quantifier clause by clause, not only the do/don't verb.
