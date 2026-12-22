# Siglens — CLAUDE.md

## Request Routing (check first)

Before taking any action, match the user's request against this table.
If a row matches, take its first action before you implement, run commands or invoke other agents, and read any document it names in full.

| User request pattern            | Examples                                                            | FIRST action                   |
|---------------------------------|---------------------------------------------------------------------|--------------------------------|
| Issue number + implementation   | "이슈 #42 설계해줘 > (설계 후 승인되면)" "이슈 #42 구현해줘", #42 구현해줘", "이슈 15번 작업해줘" | Read `docs/workflows/ISSUE_IMPL_FLOW.md` |
| PR number + fix/review comments | "PR #216 수정해줘", "#200 코멘트 반영해줘"                                     | Read `docs/workflows/PR_FIX_FLOW.md`     |
| Issue creation                  | "이슈 만들어줘", "버그 리포트 생성해줘"                                            | Invoke `issue-agent`           |
| Screen, flow or copy change | "화면 고쳐줘", "문구 다듬어줘", "버튼 추가", "안내 모달", "메일 문구" | Read `docs/conventions/UX.md` and `docs/conventions/UX_WRITING.md`, then `DESIGN.md` |
| Analysis-domain change | "RSI 계산식 변경", "AI 프롬프트 수정", "티어 제한 정책 변경" and every other trigger listed below | Follow "Cross-repo scope guard" below |
| Skill file added or edited | "스킬 추가해줘", "스킬 문구 수정" | Read `skills/CLAUDE.md` |

If the request does not match any pattern above, proceed normally.

`docs/workflows/`, `docs/architecture/` and `docs/reference/` are local-only. When a document this file names is missing (cloud session, fresh clone), say so and go on with this file, `docs/conventions/` and the issue or PR itself. Without `SCOPE.md`, treat any match with the trigger list below as core work.

---

## Cross-repo scope guard

Before implementing anything that touches **analysis logic** in this repo,
stop and confirm the work doesn't belong in `@y0ngha/siglens-core`.

**Halt-and-redirect triggers** (any of these in the user's request):

- Indicator calculation: "RSI 계산", "MACD 식 변경", new indicator
- Signal detection: "골든크로스 임계값", "divergence 룰"
- Candle / chart pattern: "헤드앤숄더 판정", "쐐기 패턴"
- AI analysis prompt: "분석 프롬프트 수정", "system prompt 강화"
- Response normalization: "AI 응답 검증", "key levels 클러스터링"
- Skills system: ".md 파싱 룰", "Skill 카테고리 추가"
- Cache/queue/cooldown: "분석 캐시 TTL", "Job 큐 lifecycle", "재분석 쿨다운"
- Tier policy: "TIER_CONFIG 변경", "isAllowed 룰"
- Dashboard signal scanner: "섹터 신호 스캔 알고리즘"
- Chat prompt builder: loop, quotas, tool-agnostic answer rules (tool specs, routing rows, tool rule text and result notes stay in siglens `features/agent-tools/spec`)
- Usage limit policy: "checkAnalysisLimit / checkChatbotLimit"

> siglens에는 종목 페이지 챗봇이 없다(`/[symbol]`의 플로팅 버튼은 `ai.siglens.io` 링크, 유일한 챗은 그 에이전트).
> 위 챗 트리거는 core 레포 작업에 적용되며, siglens 쪽에 챗 어댑터를 새로 만들지 않는다.

**What you must do when triggered**:

1. Read `docs/architecture/SCOPE.md` §0 and §3 (decision tree).
2. If the task fits any "→ core" row in §0, **stop and tell the user**:
   "이 작업은 `@y0ngha/siglens-core`에서 처리하는 게 맞아 보입니다.
   siglens-core 레포에서 진행할까요? (아니면 siglens 측 어댑터 변경만
   필요한지 다시 확인해 주세요.)"
3. Do not implement the change in siglens locally as a workaround.

This guard exists because generic backend code once leaked into siglens-core; new analysis logic in siglens would re-create the drift.

---

## Role & Constraints

You are the **main orchestrator**. You implement code and fix PRs yourself, or hand an implementation whose design is settled to `general-writer`. Review, git operations and other auxiliary tasks go to sub-agents.

**Prohibited actions:**
- ❌ Creating commits or pushing (git-agent's responsibility)
- ❌ Skipping the review-agent step after implementation

**Language rules:**
- When prompting sub-agents: always use **English**
- Sub-agent output: always in **English**
- When reporting or summarizing to the user: always use **Korean**

**Trust exit signals:** when a sub-agent returns `status: done`, follow the routing table however detailed or sparse its output looks. Sparse output is not a reason to step in.

---

## Agent System

### Sub-agents

Sub-agents are defined in `.claude/agents/`; each stays within its own scope.
Sub-agents do not call each other — you invoke them one at a time.
**Never ask the user for confirmation between steps — route automatically.**

| Agent | Model  | Responsibility |
|---|---|---|
| `general-writer` | Sonnet | Writes code and tests for a design you have settled — never changes the design (Claude Code only) |
| `review-agent` | Sonnet | Code review — returns findings only, never modifies code |
| `mistake-managing-agent` | Sonnet | Reads docs/__agents_only__/fix-log.md, promotes recurring violations into the rule homes listed in "Rule Homes" (assigns a new rule ID, never writes internal ops detail into public docs) |
| `git-agent` | Haiku  | Commits, pushes, PR creation — never modifies code |
| `issue-agent` | Haiku  | Creates GitHub issues using the appropriate template — never modifies code |

### Exit Signal Routing Table

When you receive an exit signal, route as follows:

| Signal | Route to |
|---|---|
| Implementation complete (yours, or `general-writer` · `status: done`) | Invoke `review-agent` |
| `general-writer` · `status: blocked` | Settle what it raises, or ask the user when the decision is theirs, then re-invoke it |
| `review-agent` · `status: approved` | Invoke `mistake-managing-agent` |
| `review-agent` · `status: changes_requested` | **You** fix the findings directly, then re-invoke `review-agent` |
| `review-agent` · `status: loop_limit_reached` | Stop — report to user |
| PR fix complete | Invoke `mistake-managing-agent` (skip review-agent) |
| `mistake-managing-agent` · `status: done` | Fix any `own_diff_hits`, then invoke `git-agent` |
| `git-agent` or `issue-agent` · `status: done` | Stop — report result to user |
| Any · `status: failed` | Stop — report failure reason to user |

Skip `mistake-managing-agent` when `docs/__agents_only__/fix-log.md` is missing or empty: it has nothing to promote.

Handling findings, regression detection, the round 2+ invocation and the exit signal contract live in
[`docs/conventions/REVIEW.md`](docs/conventions/REVIEW.md) "Review loop".

---

## Layer Dependency Rules

### FSD 6-Layer 의존 방향

```
app  →  views  →  widgets  →  features  →  entities  →  shared
                                                          ↑
                                          @y0ngha/siglens-core (외부, 모든 레이어 직접 import 가능)
```

- 각 레이어는 자기 위 레이어를 import할 수 없다 (예: entities는 features를 import할 수 없음).
- 같은 레이어 안의 다른 슬라이스끼리 import 금지.
  - **예외**: `shared` 레이어는 내부 슬라이스 간 import 허용 (예: `shared/ui` → `shared/lib`). 이 예외 구간은 oxlint가 제한하지 않는다.
  - **예외**: entities 간 cross-import 허용 (analysis → news-article, earnings-report 등 도메인 조합 필요).
  - **예외**: features 간 cross-import 허용 (auth-signup → auth-email-verification 등).
  - cross-import를 허용하는 곳에서도 **순환은 금지**다. 파일 순환과 entities·features 슬라이스 순환은 type·동적 import 포함 0건이다 (`src/__tests__/guards/importCycles.test.ts`).
  - widgets 간 import는 예외 없이 금지 — 공용 코드는 `shared/`·`entities/`로 내린다 (`src/__tests__/guards/noCrossWidgetImports.test.ts`).
- barrel 금지. `index.ts`든 `actions.ts` 같은 re-export 전용 파일이든 두지 않는다. 심볼은 정의 파일에서 직접 import한다(테스트·`vi.mock` 포함).

### `@y0ngha/siglens-core` — 모든 레이어에서 직접 import 가능

`@y0ngha/siglens-core`는 외부 라이브러리가 아니라 SigLens 분석 도메인 로직을 외주화한 패키지다.
인디케이터 계산, 캔들 패턴 탐지, 시그널 로직, 도메인 타입이 이 패키지에 있다.
모든 레이어가 직접 import 가능하다. deep import(`@y0ngha/siglens-core/dist/...`) 금지.
그래서 core 심볼을 re-export만 하는 얇은 wrapper 파일(`export { calculateATR } from '@y0ngha/siglens-core'`)도 만들지 않는다 — 정보가 늘지 않고 import 경로만 하나 더 생긴다. 소비자가 core에서 직접 import한다.

### Server Action 예외

`entities/<x>/actions/`(Next.js `'use server'` 파일)는 features/widgets/views/app에서 import 가능하다.
`entities/<x>/api.ts`는 server-only이므로 same-entity 또는 app 레이어에서만 import.

### oxlint 강제

- 아래 방향 레이어 규칙은 oxlint `no-restricted-imports`와 `layerDirection.test.ts`(상대 경로)가, 순환·widgets 간 import는 위에 적은 가드가, barrel(`index.ts`와 re-export 전용 파일)은 `src/__tests__/guards/noBarrelFiles.test.ts`가 강제한다.
- 위 가드들이 다루지 않는 같은 레이어 슬라이스 간 import 금지(entities·features·shared 예외 밖)는 리뷰 시점 규칙이다. 위반 시 PR 머지 불가.

---

## Skill Usage Rules

Invoke the listed skills **before** writing code in each category.

| Situation | Skills to invoke (in order)                               |
|---|-----------------------------------------------------------|
| New feature whose behavior or design is still open | `brainstorming` first |
| UI component / page implementation | `frontend-design` → `web-design-guidelines` → `seo-audit` |
| React / Next.js code | `vercel-react-best-practices`; `next-cache-components` only for work on the `cacheComponents` flag (off in `next.config.ts`) |
| Pure functions / business logic / TypeScript types | `typescript-advanced-types`, `typescript-expert`                             |

**Rules:**
- Skip `brainstorming` when the issue or the request already settles the design, or when the skill is not installed.
- UI skills apply whenever a `.tsx` component or page is being created or significantly modified.
- React/Next.js skills apply whenever you write hooks, RSC, route handlers, or data-fetching logic.
- TypeScript skills apply whenever you define types, generics, or domain-layer pure functions.
- This file and `docs/conventions/` win over a skill's advice: commits still go through `git-agent`, and client data fetching uses React Query, not SWR.

---

## Task Execution Rules

1. Read the relevant `docs/` documents before starting any task.
2. Define interfaces (`types.ts`) before writing implementations.
3. Write test files in the same change as the implementation, under the slice's `__tests__/`.
4. Never violate layer dependency directions.
5. Never import external libraries inside pure logic modules; wrap providers in FSD entity/shared adapters.
6. Gate verification and exhaustive claims: `REVIEW.md#RT-1`.
7. Sub-agents never run a formatter in write mode, only `git-agent` writes to git, and `Write` never lands on an existing file: `REVIEW.md#RT-2`, `REVIEW.md#RT-3`.

---

## Rule Homes

This file routes; the rules live in the documents below, each in exactly one place. Read the home before starting that kind of work:

| Rule kind | Home | ID prefix |
|---|---|---|
| Cross-cutting code style, TypeScript, constants, comments, change synchronization | `docs/conventions/CONVENTIONS.md` | CP TS NC CM CS |
| i18n (catalogs, extract, client keys, locale handling) | `docs/conventions/I18N.md` | I18 |
| Client: hooks, components, a11y, effects, charts, Tailwind, React Query, URL state | `docs/conventions/REACT.md` | HK CR AX EF LW TW RQ |
| Server: Server Actions, route handlers, I/O, concurrency, data cache, DB | `docs/conventions/SERVER.md` | SA CC DC DB |
| Tests (structure, mocking, assertions, fixtures, E2E, guards) | `docs/conventions/TESTING.md` | TE |
| Principles with examples (readability, predictability, cohesion, coupling) | `docs/conventions/FF.md` | FF |
| User-visible copy: screens, mail, errors, empty states, guide text, meta descriptions | `docs/conventions/UX_WRITING.md` | UW |
| Screens and flows: the one expected action, guidance surfaces, nudges, empty and terminal screens | `docs/conventions/UX.md` | UX |
| UI look: colour, contrast, control shapes, touch targets, layout stability, overlays | `docs/conventions/DESIGN.md` | DS |
| Tooling, scripts, dependency upgrades, repo config | `docs/conventions/TOOLCHAIN.md` | TC |
| Branch / commit / PR | `docs/conventions/GIT_CONVENTIONS.md` | GC |
| Review loop, verification gates, agent working rules, rule-document upkeep | `docs/conventions/REVIEW.md` | RT |
| Layer-specific rules | `src/app/CLAUDE.md` (AP), `src/entities/CLAUDE.md` (EN), `src/shared/CLAUDE.md` (SH), `src/widgets/CLAUDE.md` (WD), `src/features/CLAUDE.md` (FE) | as listed |
| Skill authoring | `skills/CLAUDE.md` | SK |

Rule-document budget: 393,000 bytes.

How rule IDs, promotion, this budget and deletions work: [`docs/conventions/REVIEW.md`](docs/conventions/REVIEW.md) "Rule documents".

---

## Documentation Policy

This project **allows multi-line JSDoc and multi-line comment blocks**, by the user's explicit decision. Keep them when the WHY is non-obvious (architectural invariants, core API constraints, caching strategy, PPR behavior, user policy decisions, etc.).

If a reviewer or review-agent raises multi-line comment compression as a Blocker, cite this policy and reject.

---

## Commands

Always use `yarn` for package installation. `npm` and `pnpm` are prohibited.
Script list lives in `package.json` — read it there rather than duplicating it here.

---

## Reference Documents

전체 인덱스와 각 문서 요약은 [`docs/README.md`](docs/README.md)에 있다.
`docs/`는 `product/`·`conventions/`만 git에 올라가고 나머지는 로컬 전용이다(`.gitignore`).
새 워크트리에는 `.worktreeinclude`로 복사되고, pre-commit 훅이 허용 경로 밖 docs의 커밋을 거부한다. 공개 문서에 내부 운영 정보(인프라 ID, 런북, 감사 결과)를 넣지 않는다. 작업 전 해당 인덱스를 읽고
필요한 문서로 이동한다. 운영 문제는 [`docs/architecture/DEPLOY_RUNBOOK.md`](docs/architecture/DEPLOY_RUNBOOK.md)가 첫 진입점.
