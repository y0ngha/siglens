# AGENTS.md

When working on this project, read and follow the instructions in `CLAUDE.md` located in this same directory.

## Memory

> 전역(cross-project) 습관/워크플로우는 `~/.codex/AGENTS.md`에 있음. 아래는 siglens 프로젝트 전용 항목.

### User

- **인증은 옵션, 회원 혜택은 tier로만**: 비회원도 모든 기본 기능을 사용할 수 있다. 회원가입은 옵션이다. 로그인이 필요한 경로는 `src/shared/config/authGuardPaths.ts`의 `AUTH_REQUIRED_PATHS`(현재 `/account`)뿐이며, `src/proxy.ts`가 비로그인 사용자를 `/login?next=…`으로 보낸다.

### Feedback

- **E2E는 FMP 키 없음 전제로 설계**: `e2e.yml`에 `FMP_API_KEY`를 주입하지 않는다. unseeded 심볼의 degrade→noindex 동작을 symbol-seo/resilience 테스트가 검증(ground truth=no-FMP). analysis fixture는 `isE2E()`일 때 `src/app/api/analysis/stream/_lib/e2eTechnicalResponse.ts`가 돌려주므로 FMP와 무관하다.
- **deep-tree 등록 훅 렌더 폭풍 주의**: Context 등록 훅 effect deps에 ctx value/객체(result)를 넣으면 무한 재등록 폭풍이 생긴다. 픽스=안정 primitive deps + 객체는 ref 캡처 + 안정 register 의존.
- **`yarn clear:build`로 Next 캐시 정리**: `rm -rf .next/` 직접 실행 금지. `package.json`의 `clear:build` 스크립트를 사용.
- **core=도메인만, 데이터 fetch는 전부 siglens**: 외부세계 연결(fetch)은 siglens 책임, `siglens-core`는 순수 도메인 로직만 가진다.
- **재사용 로직은 siglens-core로 분리**: 모든 consumer가 똑같이 짜는 helper는 siglens 앱이 아니라 core 이슈로 분리해 코어 머지 후 import. Next.js 전용 로직은 예외.
- **QA env 스왑 후 `.env.local`/`.env.production` 복원 확인 필수**: prod-like 빌드용으로 백업 후 복원이 세션을 넘기며 누락되기 쉽다(gitignore라 `git status`에 안 보임). 형제 워크트리와 키셋 비교로 완전성 검증.
- **iOS Safari fixed 오버플로우 디버깅 순서**: fixed 요소 수정 전에 document 너비를 넓히는 원소부터 찾을 것.
- **siglens-core 배포는 사용자→Claude 위임(2026-06-21~)**: PR approve→main 병합→`yarn release`(release-it, v* 태그)→siglens package.json dep bump+install+검증까지 Claude가 수행. APPROVED 전 머지·배포 금지.
- **PR 리뷰 봇 false-positive 사례**: force-static 단일이미지, revalidate 리터럴 등 이 레포 리뷰 봇의 반복 오탐 패턴.

### Project

- **ISR 캐시는 S3에 둔다**: Next `cacheHandler`(`cache-handler/index.mjs`)가 저장하며 DynamoDB는 의도적으로 쓰지 않는다. 페이지 엔트리는 GIT_SHA prefix라 배포마다 갈리지만 데이터 캐시(`fetch()`·`unstable_cache`)는 배포를 넘어 공유되므로, 캐시된 값의 모양을 바꾸면 키 버전을 함께 올린다(`docs/conventions/SERVER.md` "Server Data Cache Rules"). S3 오류는 fail-open이고 `ISR_CACHE_DISABLED=true`로 끈다.
- **빈 페이지를 ISR 캐시에 남기지 않는다**: 로더는 FMP 오류(402 등)를 던지지 않고 catch해서 degrade한다. 재검증 중 잡히지 않은 throw는 0-byte 캐시로 굳는다. 마지막 방어선은 `src/app/global-error.tsx`와 `src/app/[locale]/error.tsx`다.
- **빌드타임 ISR env는 3곳 모두 필요**: `/economy`·`/market` 빌드타임 prerender용 FMP_API_KEY는 Dockerfile secret mount + deploy.yml `--secret` + GH Actions secret 3곳 모두 설정해야 한다.
- **호스팅**: siglens.io는 AWS에서 서빙하고 앞단은 Cloudflare다. Vercel은 쓰지 않는다. AI 분석은 앱의 SSE 라우트(`src/app/api/analysis/stream`)가 직접 실행한다.
- **Cloudflare 앞단**: 클라이언트 IP는 `cf-connecting-ip`를 먼저 본다(`src/shared/api/getClientIp.ts`). HTML은 엣지에서도 캐시되며 RSC 요청은 따로 구분한다.
- **ISR revalidate는 페이지별로 다르다**: 현재 값은 각 `page.tsx`의 `export const revalidate` 리터럴이 원본이다(`src/app/CLAUDE.md` "페이지별 revalidate"). 종목 페이지 전수 cron은 도입하지 않는다(전수 재생성 비용).
- **ISR 비용·SEO 최적화**: 롱테일 sitemap 라우트 통합, robots AI봇 하이브리드, 캐시키 pageSize 임베드.
- **model-gate 빈 test.skip 2개는 의도된 placeholder**: 로그인 세션(storageState)이 있어야 돌릴 수 있어 미뤄 둔 것. 감사 시 재플래그/제거 금지.
- **테스트 파일 간 `process.env` 격리**: `unstubEnvs: true`와 `src/__tests__/utils/processEnvGuard.ts`가 env를 되돌린다. 둘 다 유지한다.
- **CI/E2E 경로 게이팅**: PR 변경이 전부 무관하면 무거운 잡 스킵(dorny 필터). `ci-required`·`e2e-required`가 master ruleset의 required status check.
- **e2e 시간은 샤딩으로만 줄인다**: pre-push는 `SIGLENS_RELEASE_E2E=1`일 때만 e2e를 돌리고, CI는 잡마다 Postgres·Redis·Next 서버를 따로 띄워 샤딩한다(`.github/workflows/e2e.yml`). 한 서버에 워커를 여러 개 붙이면 DB 쓰기 액션이 flaky해지고, incremental build·distDir 분리도 회귀를 내서 되돌렸다.
- **siglens-core 릴리스 방법**: npm 공개 아니라 GitHub Packages(npm.pkg.github.com). `publish.yml`은 `v*` 태그 push 트리거이며 main 머지만으론 publish 안 됨.
- **지표 payload 축소는 RSC 시드에서만**: `src/entities/bars/lib/seedBars.ts`의 `toSeedBarsData`가 첫 페인트에 필요한 rsi·macd·buySellVolume만 남긴다. 클라이언트 재요청 경로인 `getBarsAction`은 축소하지 않는다. 축소한 시드를 그 재요청이 원본으로 바꿔 주기 때문이다.

### Reference

- **보조지표 시그널 레퍼런스**: `refs/indicators/new/`에 13종 보조지표 시그널 정보 정리.
- **투자 이론 레퍼런스**: `refs/theory/`에 엘리어트 파동이론·이동평균선 투자법 정리.
- **PR 토글 스크립트**: `scripts/pr_toggle_ready.sh`로 Draft→Ready 토글(GraphQL 대신 사용).
- **프롬프트 변경 시 PROMPT_TEMPLATE_VERSION bump**: core 분석 캐시 키가 `PROMPT_TEMPLATE_VERSION`+skill catalog 해시. 프롬프트 텍스트만 바꾸면 즉시 반영 안 됨(TTL까지 self-healing) — 즉시 반영하려면 core version bump+재릴리스.
- **새 심볼 탭 추가 표준 레시피**: core port+siglens adapter+캐시 데코, 2계층 단일 TTL, AI 분석은 `src/app/api/analysis/stream/_lib/dispatch.ts`의 `DISPATCH` 표에 등록(SSE), SEO/ISR, overall 스코어카드, 룰점수 detectSignals 패턴, 90% 테스트 커버리지. 예시: `docs/superpowers/specs/2026-06-15-symbol-financials-tab-design.md`.
