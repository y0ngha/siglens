# `features/` — User-Facing Interactions

> Feature는 user interaction을 소유한다: 폼 제출, 모델 선택, 검색 등. Context, hooks, UI를 포함.

## 의존 방향

features는 `entities/`와 `shared/`만 import 가능. **상위 레이어(widgets, pages, app)를 import할 수 없다.**

## 의도적 예외 (cross-feature import)

| from | to | 사유 |
|---|---|---|
| `features/auth-signup` | `features/auth-email-verification` | 가입 흐름 안의 이메일 인증 phase 전환 |
| `features/auth-signup`, `features/auth-oauth-consent` | `features/email-report-settings` | 메일 리포트 수신 선택 행(`EmailReportSignupOptIn`) 재사용 |
| `features/auth-signup`, `features/analysis-nudge` | `features/reasoning-toggle` | 기능 이름의 단일 소스(`REASONING_FEATURE_LABEL_KEY`) 재사용 |
| `features/symbol-model` | `features/analysis-nudge` | provider가 공유 가입 넛지 모달을 단일 인스턴스로 호스팅 |
| `features/symbol-model` | `features/premium-gate` | 모델 선택 상태가 premium 모델 게이트를 호스팅 |
| `features/symbol-model` | `features/reasoning-toggle` | reasoning 토글 상태·라벨을 provider가 조율 |
| `features/portfolio-management` | `features/ticker-search` | 종목 선택에 `TickerAutocomplete` 재사용 |
| `features/ticker-search` | `features/watchlist` | 검색 결과의 ★(`SearchWatchlistStar`, `useWatchlist`) 재사용 |
| `features/email-report-nudge` | `features/watchlist` | 넛지 조건·CTA가 통합 훅 `useWatchlist`를 사용 |
| `features/analysis-nudge`, `features/pwa-install` | `features/visitor-ping` | 재방문일 판정에 저장된 방문 이력을 읽기 전용으로 사용 |
| `features/share` | `features/symbol-model` | 공유 스냅샷에 현재 모델·티어 상태 반영 |

각 사유의 긴 근거는 import 지점의 주석에 있다. features 간 import는 루트 `CLAUDE.md`가 허용하고 oxlint는 막지 않는다. 순환은 `src/__tests__/guards/importCycles.test.ts`가 막는다.

## 에이전트 도구 문구

도구 설명·스키마·라우팅 줄·도구별 규칙·결과 notes는 `agent-tools/spec`에만 두고(core `domain/CLAUDE.md` DOM-9·15), 문구를 바꾸면 `AGENT_TOOLSET_VERSION`을 올린다.

## 데이터 접근

UI 파일은 훅을 통해서만 데이터에 접근한다(`REACT.md#RQ-1`·`#RQ-2`).

## `'use server'` 규칙

`src/entities/CLAUDE.md` § `'use server'` 규칙을 따른다(개별 `actions/<name>.ts`, re-export 파일 금지).
