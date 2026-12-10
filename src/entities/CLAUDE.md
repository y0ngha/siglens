# `entities/` — Domain Models, API, and Query Hooks

> Entity는 도메인 개념(user, session, ticker 등)을 소유한다. API(Server Action, DB repository), 도메인 순수 함수(lib/), 타입(model.ts)을 포함.

## 의존 방향

entities는 `shared/`만 import 가능. **상위 레이어(features, widgets, pages, app)를 import할 수 없다.**

## 의도적 예외 (cross-slice import)

FSD 정석으로는 같은 레이어 안의 다른 슬라이스끼리 import 금지이나, 다음 케이스는 의도적으로 허용:

| from | to | 사유 |
|---|---|---|
| `entities/analysis/actions/*`, `entities/analysis/server/overallAnalysisRunner.ts` | `entities/news-article`, `entities/earnings-report`, `entities/options-chain` | 종합 분석이 여러 entity 데이터를 조합(`'use server'` 파일에 non-action export 불가라 본문은 `server/`) |
| `entities/news-article/actions/*`, `entities/news-article/server/*` | `entities/analysis` | submitNewsAnalysisAction이 byokGate 경유로 analysis 의존 |
| `entities/agent-suggestions/api.ts` | `entities/market-news/api/marketNewsRepository`, `entities/llm-provider` | 헤드라인과 agent provider를 조합 |
| `entities/analysis` (`server/overallAnalysisRunner.ts`, `api.ts`) | `entities/investor-flows/server/getOverallInvestorFlowsScorecard` | 종합 분석 입력, 세 경로가 같은 함수(inputHash) |
| `entities/investor-flows/server/getInvestorFlowsEvaluationOptions.ts` | `entities/bars/server/sessionBarsStaticCache` | 숏스퀴즈 점수의 완결 일봉, 지연 import |
| `entities/analysis` (`server/overallAnalysisRunner.ts`, `server/overallAxisInputs.ts`) | `entities/financials-statements/server/getFinancialsSnapshot` | 재무 축이 재무 탭과 같은 스냅샷(inputHash) |
| `entities/sitemap-entry/server.ts` | `entities/market-news/api/marketNewsRepository`, `entities/terms/api` | sitemap `lastmod`를 위해 뉴스·약관 발효일 조합 |
| `entities/analysis` (`server/overallAnalysisRunner.ts`, `api.ts`), `entities/news-article` (`server/newsAnalysisRunner.ts`, `api.ts`) | `entities/economy/api/loadNewsMacroCalendar` | 두 경로가 같은 매크로 캘린더(뉴스 캐시 키) |
| `entities/fundamental-facts/server/getFundamentalFacts.ts` | `entities/earnings-report`, `entities/financials-statements`, `entities/investor-flows` (`api`·`server/*`) | 펀더멘털 사실 블록의 multi-entity 조합 |
| `entities/fundamental-facts/server/getFundamentalFacts.ts`, `entities/fundamental-facts/model.ts` | `entities/analyst-views/server/loadEarningsHint`, `entities/analyst-views/lib/resolveNextEarnings`, `entities/analyst-views/model` | 다음 실적일 판정을 표면들이 공유 |
| `entities/earnings-report/api.ts`, `entities/earnings-report/lib/applyResolvedNextEarnings.ts` | `entities/analyst-views/server/loadEarningsHint`, `entities/analyst-views/lib/resolveNextEarnings` | DB 일정을 Yahoo 힌트로 한 함수에서 대조 |
| `entities/company-filings/server/getCompanyFilings.ts`, `entities/earnings-report/server/loadSecQuarters.ts` | `entities/investor-flows/api/investorFlowsFilingsRepository` | SEC CIK 맵은 investor-flows 소유, 읽기만 |
| `entities/company-filings/server/getCompanyFilings.ts` | `entities/ticker/lib/resolveMarketProfile` | 한국 주식·크립토(SEC 제출자 아님) 판별, 읽기 전용 |
| `entities/earnings-report/lib/secQuarters.ts`, `entities/index-history/server/indexMembership.ts` | `entities/bars/lib/percent`, `entities/options-chain/lib/etTimeZone` | 등락률 반올림·ET 시간대 상수 재사용 |
| `entities/siglens-api-key/api.ts` | `entities/llm-provider/lib/retiredModelSuccessors` | 퇴역 모델 ID 매핑 재사용 |
| `entities/index-history/server/loadIndexMonthEnds.ts`, `entities/bars/server/loadDailyCloseHistory.ts` | `entities/market-fear-greed/lib/parseFmpEodRows` | 일별 종가 파서 재사용 |
| `entities/analysis` (`api.ts`, `server/overallAnalysisRunner.ts`, `actions/runFundamentalAnalysisAction.ts`) | `entities/kr-valuation/server/withKrValuation` | 한국 PER·PBR·EPS를 DART 기준으로 통일(inputHash) |
| `entities/kr-valuation/server/getKrValuationInputs.ts`, `entities/kr-valuation/server/loadKrLastClose.ts` | `entities/investor-flows/server/getKrDartCorp`, `entities/bars/server/barsDataCache`, `entities/bars/lib/quantizeBars` | DART 매핑 소유권, 에이전트와 같은 일봉 종가 |
| `entities/market-calendar/{api,lib}`, `entities/market-article/model.ts` | `analyst-views/{server/loadEarningsHint,model}`, `ticker/server/koreanNameStore`, `market-calendar/model` | 시각 |

각 사유의 근거는 import 지점의 주석에 있다. entities 간 import는 루트 `CLAUDE.md`가 허용하고 oxlint는 막지 않는다. 이 표는 사유가 비자명한 조합을 적은 것이지 허용 목록이 아니다.

## `lib/` 순수성

<a id="EN-1"></a>

### EN-1 — `entities/{slice}/lib/`는 순수 함수만 둔다

- `lib/`에는 부수효과(외부 I/O — `fetch` 포함, `localStorage`, `Date.now()`)가 없는 순수 도메인 로직만 둔다.
  부수효과는 `api.ts`·`actions/`(entity) 또는 `shared/db`·`shared/api`(횡단)로 간다. 위젯 전용 부수효과(예: 팝업
  dismiss 저장)는 그 위젯의 `utils/`에 둔다.
- 도메인과 무관한 범용 유틸(React·도메인 의존 없음, 예: URL 프로토콜 검증)은 `widgets/*/utils`나 entity `lib/`가
  아니라 `shared/lib/`로 간다.
- 표시 전용 요소(한국어 라벨, CSS 클래스명, UI 설정 enum)는 entity `lib/`에 두지 않는다 — `shared/lib/`나 해당
  위젯 모듈로 간다. 도메인 규칙과 화면 어휘를 섞으면 entity가 UI 변경마다 흔들린다.
- ❌ `entities/notice/lib/noticeStorage.ts`(`localStorage.getItem`) ✅ `widgets/notice-popup/utils/noticeStorage.ts`
- **허용된 예외:** 저장소를 인자로 주입받아 부수효과를 호출자가 통제하는 파이프라인 단계(예:
  `lib/analyzeNewsCards.ts`, `lib/ingestNewsForSymbol.ts`)는 `lib/`에 둘 수 있다. 파일 JSDoc에 예외 사유
  (인접 파이프라인 단계, 주입된 저장소, 호출자 공유)를 적는다. 새 예외를 만들지 말고 기존 지역 예외 패턴에 맞춘다.
  DB·FMP·캐시 무효화 같은 I/O 의존성은 `lib/` 안에서 만들지 않고 app 레이어에서 구성해 인자로 주입한다.

## `'use server'` 규칙

Server Action이 던지지 않고 결과를 반환하는 계약 등 오류 처리 규칙은 `SERVER.md#SA-1`을 따른다.

### action은 개별 파일에서 직접 import

`actions.ts` 같은 re-export 파일을 두지 않는다. 각 action은 `actions/<name>.ts`에서
`'use server'`를 선언하고, 소비자는 그 파일에서 직접 import한다.
Next.js 16 Turbopack은 `'use server'` 파일에서 async function 직접 export만 허용하며,
re-export 문(type export 포함)은 빌드 오류를 유발한다.

### `'use server'` 파일에서 non-function export 금지

`'use server'` 파일은 async function만 export할 수 있다.
class, interface, type, 상수 등은 별도 파일로 분리하고 import한다.

```
// ❌ BAD — 'use server' 파일에서 class export
'use server';
export class MyError extends Error { ... }  // Turbopack 빌드 오류
export async function myAction() { ... }

// ✅ GOOD — class를 별도 파일로 분리
// myTypes.ts
export class MyError extends Error { ... }

// myAction.ts
'use server';
import { MyError } from './myTypes';
export async function myAction() { ... }
```

## import 규칙 (barrel 금지)

barrel 금지는 루트 `CLAUDE.md`가 정한다.

server-only 모듈(`import 'server-only'`, `next/headers`, drizzle/DB client, Node 전용 라이브러리 등)은
서버 소비자(RSC, route handler, Server Action, 다른 server-only 모듈)만 import한다. client component의
import 그래프에 들어가면 빌드가 깨진다 — `src/shared/__tests__/noServerOnlyInClientBundle.test.ts`가
빌드 전에 잡는다.
