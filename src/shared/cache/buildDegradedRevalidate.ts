/**
 * 렌더의 revalidate를 낮추는 공용 핀들. 모두 같은 메커니즘(렌더 중 짧은 `revalidate`의
 * `unstable_cache`를 불러 렌더 스토어 값을 낮춘다 — 아래 `pin*` 주석)을 쓰되 **값과 쓰임이 다르다**:
 *
 * 1. **빌드타임 핀 — 60초**(`BUILD_DEGRADED_REVALIDATE_SECONDS`). 빌드가 degrade된 채로 구워진 HTML이
 *    배포 후 첫 요청에서 곧 실데이터로 재생성되게 한다.
 *    - FMP 실패(회로 열림 / `FMP_AT_BUILD=off`) — `shortenRevalidateIfFmpFailedAtBuild`
 *    - DB 없는 빌드(배포 빌드의 사설 RDS) — `shortenRevalidateIfDatabaseMissingAtBuild`
 *    - 판정이 이미 끝난 호출부용 무조건 변형 — `shortenRevalidateForBuildDegrade`
 * 2. **런타임 핀 — 300초**(`RUNTIME_DEGRADED_REVALIDATE_SECONDS`). 런타임 읽기 실패로 degrade된
 *    렌더가 6~24h 굳지 않게 한다 — `shortenRevalidateForRuntimeDegrade`. 대상 범위는 호출부가
 *    정한다: 봉·스냅샷은 큐레이션 종목만, FMP 탭 데이터(프로필·재무·의회·펀더멘털 섹션·실적/등급)와
 *    뉴스 카테고리 목록은 전 종목. provider 지속 장애(예: FMP 402)를 매분 다시 부르지 않으려 빌드
 *    값보다 길다.
 * 3. **미완성 데이터 핀 — 1h**. 장중 세션(`shortenRevalidateForIncompleteSession`)·보강 대기
 *    (`shortenRevalidateForPendingEnrichment`)처럼 장애는 아니지만 곧 바뀔 렌더.
 * 4. **404 핀 — 60초**(`MISSING_PAGE_REVALIDATE_SECONDS`). `notFound()`로 끝날 렌더가 라우트 revalidate를
 *    달고 나가 엣지에 오래 남지 않게 한다 — `shortenRevalidateForMissingPage`(`notFoundShortLived`가 감싼다).
 *
 * 원인별 판정은 각 호출부가 맡고, 이 파일은 "이번 렌더의 revalidate를 N초로"만 책임진다.
 */
import 'server-only';
import { unstable_cache } from 'next/cache';
import { isFmpUnavailableAtBuild } from '@/shared/api/offlineBuild';
import { SECONDS_PER_HOUR } from '@/shared/config/time';
import { isDatabaseMissingAtBuild } from '@/shared/db/config';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';

/** FMP 실패·DB 부재로 degrade된 빌드타임 prerender의 revalidate(초). */
export const BUILD_DEGRADED_REVALIDATE_SECONDS = 60;

/**
 * **런타임** degrade 렌더(봉·스냅샷·카테고리 목록·FMP 탭 데이터 읽기 실패)의 revalidate(초).
 * 큐레이션 종목만 낮출지 전 종목을 낮출지는 호출부가 정한다(`shortenRevalidateForRuntimeDegrade`).
 *
 * 빌드타임 값(60초)과 **일부러 다르다.** 런타임 degrade의 흔한 원인은 provider의 지속 장애(예: FMP
 * 402)인데, 60초면 장애 중인 provider를 종목마다 매분 다시 부른다. 5분이면 noindex 노출 창은
 * 여전히 옛 6~24시간에 비해 무시할 만하고 재호출 부하는 1/5이다.
 */
export const RUNTIME_DEGRADED_REVALIDATE_SECONDS = 300;

/**
 * **degrade 때문에 `noindex`가 된** 렌더가 페이지 엔트리에 남기는 태그.
 *
 * 300초 핀은 "언제부터 다시 만들 수 있는가"만 정한다. ISR은 stale-while-revalidate라 창이 지난
 * 뒤 첫 요청자는 여전히 옛 사본을 받는다. 색인되는 페이지가 입력원 장애로 안내문 + `noindex`를
 * 그렸다면 그 "첫 요청자"는 몇 시간 뒤의 크롤러이고, 크롤러가 받는 것이 `noindex`다. 캐시 핸들러
 * (`cache-handler/degradedEntry.mjs`)가 이 태그를 보고 창이 지난 엔트리를 miss로 돌려 그 요청에서
 * 블로킹 렌더하게 한다.
 *
 * **모든 degrade 렌더에 달지 않는다.** 봉·번역·섹션 하나가 빠졌을 뿐 본문과 색인 상태가 멀쩡한
 * 렌더는 stale로 내보내는 편이 낫다 — 장애 중에 방문자가 즉시 응답을 받고, 재생성이 실패해도
 * 옛 사본이 남는다. 이 태그는 그 안전망을 포기하므로 "옛 사본이 `noindex` 껍데기"인 경우로 한정한다
 * ({@link flagNoindexDegradedRender}).
 *
 * 누구도 이 태그로 `revalidateTag`를 부르지 않는다 — 무효화용이 아니라 표식이다. 값은 핸들러의
 * 같은 이름 상수와 같아야 하고 `cache-handler/__tests__/degradedEntry.test.mjs`가 고정한다.
 */
export const NOINDEX_DEGRADED_RENDER_TAG = 'noindex-degraded-render';

/**
 * 세션 키 캐시가 **한 세션 뒤처진 값**(`sessionCoverage` = `lagging`)을 받은 렌더의 revalidate(초).
 *
 * 그 값은 캐시에 저장하지 않지만, 렌더된 ISR HTML은 라우트 revalidate(12~24h) 동안 남는다 — 그대로
 * 두면 직전 세션 데이터가 그만큼 굳는다(예전 6h 봉 캐시 시절보다 나쁘다). 그래서 이 렌더만 짧게 한다.
 *
 * 300초(`RUNTIME_DEGRADED_REVALIDATE_SECONDS`)가 아니라 1h인 이유: `lagging`은 장애가 아니라
 * 흔한 상태다 — 그날 체결이 없던 저유동 종목은 다음 세션 롤까지 내내 `lagging`이고, 롱테일까지
 * 포함한 전 종목이 대상이다. 5분이면 그런 종목의 탭마다 하루 수백 번 재생성한다. provider EOD
 * 발행 지연·허브 Redis(1h) 갱신 대기는 대부분 1h 안에 풀리므로, 1h면 옛 6h 봉 캐시보다 빠르게
 * 따라잡으면서 재생성 비용은 탭당 하루 최대 24회로 묶인다.
 */
export const INCOMPLETE_SESSION_REVALIDATE_SECONDS = SECONDS_PER_HOUR;

/**
 * 보강 데이터 일부가 **재시도하면 풀릴 일시 사유**로 빠진 채 저장되지 않은 렌더의 revalidate(초).
 *
 * 300초(`RUNTIME_DEGRADED_REVALIDATE_SECONDS`)가 아니라 1h인 이유: 본문은 멀쩡하고 빠진 것은 보강 한 조각뿐이라
 * 노출 창을 5분까지 줄일 가치가 없다. 반대로 사유가 SEC 같은 외부 한도일 때 5분 주기는 한도를 더 두드린다 —
 * 종목 수만큼 곱해진 재요청이 한도 초과를 길게 만든다. 1h면 12h 고정보다 빠르게 채워지고 재요청은 종목·시간당 1회로 묶인다.
 */
export const PENDING_ENRICHMENT_REVALIDATE_SECONDS = SECONDS_PER_HOUR;

/**
 * **아직 없는 페이지**의 404 렌더 revalidate(초). degrade는 아니지만 같은 핀 메커니즘을 쓴다.
 *
 * ISR 라우트가 `notFound()`로 끝나도 Next는 그 404에 라우트 revalidate를 실어 보낸다
 * (`Cache-Control: s-maxage=<route revalidate>, stale-while-revalidate=…`). 캐시 핸들러는 4xx를 저장하지 않지만
 * 엣지(Cloudflare HTML 캐시 룰이 오리진 TTL을 따른다)는 그 404를 `s-maxage` 동안 colo마다 보관하고, 발행의
 * `revalidateTag`는 오리진 캐시만 비운다. 그래서 발행 전에 한 번 열린 주소(오늘 날짜의 글, 새 슬러그, 새 달)가
 * 발행 뒤에도 `s-maxage` 동안 404로 남는다. 60초면 그 창이 1분이다.
 *
 * 확인: 없는 날짜 주소를 `curl -sI`로 두 번 받아 `cache-control`이 `s-maxage=60`인지, 두 번째 `cf-cache-status`가
 * `HIT`이고 1분 뒤 `EXPIRED`/`MISS`로 바뀌는지 본다. 엣지 설정은 Cloudflare 대시보드 Caching → Cache Rules에서 본다.
 *
 * 없는 주소는 데이터 캐시가 `missing`을 저장하지 않아 렌더마다 DB를 한 번 읽지만, 엣지가 colo마다 1분은 막아 주고
 * 형식·범위 밖 주소는 DB 전에 걸러진다.
 */
export const MISSING_PAGE_REVALIDATE_SECONDS = 60;

/*
 * 렌더 중 호출된 `unstable_cache`는 자기 `revalidate`가 더 짧으면 렌더 스토어의
 * revalidate를 그 값으로 낮춘다(next/dist/server/web/spec-extension/unstable-cache.js,
 * `prerender-legacy` 등 prerender 스토어 분기 — "store.revalidate = min", Next 16.3.6에서
 * 소스 확인 + 로컬 프로덕션 빌드로 실측, 16.3.8·16.4.2·16.4.6에서 같은 분기임을 확인). 공개 계약이 아닌 내부 동작이라
 * `src/__tests__/guards/unstableCacheRevalidateLowering.test.ts`가 분기 존재를 고정한다. 라우트의
 * `export const revalidate` 리터럴은 정적 분석 대상이라 조건부로 바꿀 수 없으므로,
 * 이 공개 API로 "이번 렌더만" 짧게 만든다. 반환값은 쓰지 않는다.
 *
 * ⚠️ 다른 `unstable_cache` 콜백 **안**에서 부르면 효과가 없다(중첩 unstable-cache
 * 스토어는 revalidate를 전파하지 않는다) — 페이지/레이아웃 렌더 경로에서 불러야 한다.
 */
const pinBuildDegradedRevalidate = unstable_cache(
    async () => true,
    ['build-degraded-revalidate'],
    { revalidate: BUILD_DEGRADED_REVALIDATE_SECONDS }
);

const pinRuntimeDegradedRevalidate = unstable_cache(
    async () => true,
    ['runtime-degraded-revalidate'],
    { revalidate: RUNTIME_DEGRADED_REVALIDATE_SECONDS }
);

const pinNoindexDegradedRender = unstable_cache(
    async () => true,
    // 캐시 키다 — 아래 태그 상수와 글자가 같지만 역할이 다르다(키는 이 핀 엔트리의 식별자, 태그는
    // 페이지 엔트리에 남기는 표식). 태그 값을 바꿔도 키를 따라 바꿀 필요가 없어 상수를 공유하지 않는다.
    ['noindex-degraded-render'],
    {
        revalidate: RUNTIME_DEGRADED_REVALIDATE_SECONDS,
        // 렌더 중 읽힌 `unstable_cache`의 태그는 그 페이지 엔트리의 태그로 모인다(위 주석의 같은
        // `prerender-legacy` 분기). 그래서 이 핀을 거친 렌더는 페이지 엔트리에 이 태그가 남는다.
        tags: [NOINDEX_DEGRADED_RENDER_TAG],
    }
);

const pinPendingEnrichmentRevalidate = unstable_cache(
    async () => true,
    ['pending-enrichment-revalidate'],
    { revalidate: PENDING_ENRICHMENT_REVALIDATE_SECONDS }
);

const pinMissingPageRevalidate = unstable_cache(
    async () => true,
    ['missing-page-revalidate'],
    { revalidate: MISSING_PAGE_REVALIDATE_SECONDS }
);

const pinIncompleteSessionRevalidate = unstable_cache(
    async () => true,
    ['incomplete-session-revalidate'],
    { revalidate: INCOMPLETE_SESSION_REVALIDATE_SECONDS }
);

/**
 * 빌드 중 FMP가 실패했으면(회로 열림 또는 `FMP_AT_BUILD=off`) 이 페이지의
 * revalidate를 60초로 낮춘다. 런타임 렌더와 정상 빌드에서는 아무것도 하지 않아
 * 라우트 고유 revalidate(market·fear-greed 3600, economy 86400)가 그대로 쓰인다.
 *
 * 효과: degrade된 빌드 HTML이 서빙되는 배포(파일시스템 ISR 캐시 — 로컬 `next start`,
 * S3 핸들러 미등록 self-host)에서 배포 후 첫 요청(warm-isr.sh·봇·사용자)이 60초 뒤
 * 실데이터로 재생성한다. S3 핸들러가 붙은 프로덕션은 GIT_SHA prefix가 비어 있어
 * 어차피 첫 요청이 런타임 렌더를 하므로, 거기서는 prerender-manifest의 초기값만
 * 60이 된다(인스턴스 기동 직후 한 번 더 재생성될 수 있는 정도의 비용).
 *
 * FMP 실패를 페이지별이 아니라 프로세스 단위 회로로 판정하므로, 회로가 열린 뒤
 * 렌더된 페이지는 자기 데이터가 멀쩡해도 60초가 될 수 있다 — 재생성 1회의 비용이라
 * 감수한다. 반드시 해당 페이지의 FMP 로더를 기다린 **뒤** 부른다(그래야 그 로더가
 * 연 회로가 보인다).
 */
export async function shortenRevalidateIfFmpFailedAtBuild(): Promise<void> {
    if (!isFmpUnavailableAtBuild()) return;
    await pinBuildDegradedRevalidate();
}

/**
 * DB 없이 도는 빌드(배포 빌드의 사설 RDS — `isDatabaseMissingAtBuild`)면 이 페이지의
 * revalidate를 60초로 낮춘다. 런타임과 DB가 있는 빌드에서는 아무것도 하지 않는다.
 *
 * DB를 읽는 모든 정적 prerender 라우트(`/economy`·`/economy/kr`·`/news`·`/news/us`·
 * `/symbols`)가 부른다. 이 라우트들은 DB 실패를 삼키고 빈/이름 없는 목록으로
 * degrade하는데(noindex이거나 티커만 찍힌다), 그 렌더가 라우트 고유 revalidate
 * (12h~24h)로 굳으면 배포 후 반나절~하루 동안 얇은 페이지가 나간다. 배포 직후
 * `scripts/warm-isr.sh`와 첫 요청이 60초 뒤 실데이터로 재생성한다.
 *
 * 같은 `unstable_cache` 래퍼를 쓰므로 `shortenRevalidateIfFmpFailedAtBuild`와 제약이
 * 같다 — 페이지/레이아웃 렌더 경로에서 불러야 하고, 다른 `unstable_cache` 콜백 안에서는
 * 효과가 없다.
 */
export async function shortenRevalidateIfDatabaseMissingAtBuild(): Promise<void> {
    if (!isDatabaseMissingAtBuild()) return;
    await pinBuildDegradedRevalidate();
}

/**
 * 호출한 이 렌더의 revalidate를 무조건 60초로 낮춘다 — **빌드타임** degrade, 판정이 이미 끝난
 * 호출부용(예: 배포 빌드에 DB가 없어 `/terms`·`/privacy`가 안내문 fallback으로 구워지는 경우).
 *
 * 런타임 degrade는 이 함수가 아니라 `shortenRevalidateForRuntimeDegrade`(300초)를 쓴다.
 *
 * "이게 degrade인가" 판정은 호출부 몫이다. 같은 `unstable_cache` 래퍼 방식이라
 * `shortenRevalidateIfFmpFailedAtBuild`와 동일한 제약이 붙는다: 다른 `unstable_cache` 콜백 안에서
 * 부르면 효과가 없고, 페이지/레이아웃 렌더 경로에서 불러야 한다.
 */
export async function shortenRevalidateForBuildDegrade(): Promise<void> {
    await pinBuildDegradedRevalidate();
}

/**
 * **런타임** degrade 렌더의 revalidate를 300초로 낮춘다(`RUNTIME_DEGRADED_REVALIDATE_SECONDS`).
 * 이 함수는 범위를 판정하지 않는다 — 호출부가 정한다.
 *
 * 쓰는 곳:
 *  - 큐레이션 종목만: 봉·스냅샷 읽기 실패(`getBarsStatic`·세션 봉·`getSeoSnapshotsStatic`·
 *    `getAssetInfoResilient`). 롱테일은 noindex라 재생성 비용을 쓰지 않는다.
 *  - 전 종목: FMP 탭 데이터 실패(`getProfileResilient`, 펀더멘털 섹션 `degradeSection`, 재무 빈
 *    스냅샷, 의회 거래 degrade, 뉴스 탭 실적·등급), 뉴스 카테고리 목록 실패, 차트 탭의 지난 분석
 *    읽기 실패(`peekPastAnalysisStatic`). 렌더 경로 FMP는 짧은
 *    예산(`renderBudget.ts`)으로 돌아 일시 지연만으로도 degrade될 수 있어, 방문자가 보는 빈 카드가
 *    24h 굳지 않게 한다. ISR은 방문이 있어야 재생성하므로 비용은 장애가 이어지는 동안 방문당 최대
 *    5분에 한 번의 재렌더다.
 *
 * 라우트 고유 revalidate(6~24h) 그대로면 그 degraded 렌더가 반나절 넘게 굳는다. throw(500) 대신 이 핀을 쓰면 콜드 렌더에서 사람이 에러 화면을 보지 않고, 노출 창이 5분으로
 * 줄어든다. 60초가 아닌 이유는 `RUNTIME_DEGRADED_REVALIDATE_SECONDS` 주석 참고.
 *
 * 런타임 ISR에서도 동작한다 — Next 16.3 `unstable-cache.js`가 `prerender-legacy` 스토어의
 * `revalidate`를 더 짧은 값으로 낮춘다(`unstableCacheRevalidateLowering.test.ts`가 그 분기를
 * 고정한다). 페이지/레이아웃 렌더 경로에서 불러야 하고, 다른 `unstable_cache` 콜백 안에서는
 * 효과가 없다.
 */
export async function shortenRevalidateForRuntimeDegrade(): Promise<void> {
    // 핀은 **최선 노력**이다 — 실패해도 호출부(degrade 처리 중인 catch 블록)를 던지게 만들면 안 된다.
    // 호출부는 이미 원래 에러를 처리하는 중이라, 여기서 던진 에러가 그 에러를 덮어쓰고 degrade가
    // 500이 된다. 던질 수 있는 경로는 Next 렌더/라우트 컨텍스트 밖(`incrementalCache` 없음 —
    // `unstable-cache.js`의 `Invariant: incrementalCache missing`)뿐이다. 페이지 렌더 안에서는 아무
    // 일도 일어나지 않고, 라우트 핸들러(`request` 스토어)·다른 `unstable_cache` 콜백 안(중첩)에서는
    // revalidate를 낮추지 못할 뿐 부작용이 없다(`unstableCacheRevalidateLowering.test.ts`).
    try {
        await pinRuntimeDegradedRevalidate();
    } catch (error) {
        console.warn(
            '[shortenRevalidateForRuntimeDegrade] pin skipped (outside a Next render?):',
            redactDbErrorForLog(error)
        );
    }
}

/**
 * 이 렌더가 **degrade 때문에 `noindex`로 나간다**고 표시한다 — 페이지 엔트리에
 * {@link NOINDEX_DEGRADED_RENDER_TAG}가 남아, 캐시 핸들러가 300초 창이 지난 그 사본을 stale로
 * 내보내지 않는다(다음 요청이 블로킹 렌더한다). revalidate도 같은 300초로 낮춘다.
 *
 * 부르는 곳은 "정상이면 색인되는 페이지가 입력원 장애로 `noindex` 껍데기를 그리는" 분기뿐이다 —
 * 지금은 펀더멘털 탭의 프로필 degrade와 사실 블록 입력 실패(`[symbol]/fundamental/page.tsx`), 재무제표 탭의
 * 프로필 degrade와 재무 3표 전부 빔(`[symbol]/financials/page.tsx`).
 * 본문이 멀쩡한 부분 degrade에는 `shortenRevalidateForRuntimeDegrade`만 쓴다(위 태그 주석).
 *
 * 제약은 다른 핀과 같다 — 페이지/레이아웃 렌더 경로에서 불러야 하고, 다른 `unstable_cache` 콜백
 * 안에서는 효과가 없다. 실패는 삼킨다(degrade를 처리 중인 호출부를 던지게 만들지 않는다).
 */
export async function flagNoindexDegradedRender(): Promise<void> {
    try {
        await pinNoindexDegradedRender();
    } catch (error) {
        console.warn(
            '[flagNoindexDegradedRender] pin skipped (outside a Next render?):',
            redactDbErrorForLog(error)
        );
    }
}

/**
 * 세션 키 캐시가 한 세션 뒤처진 값을 받은 렌더의 revalidate를 1h로 낮춘다
 * (`INCOMPLETE_SESSION_REVALIDATE_SECONDS`) — 큐레이션 여부와 무관하게 모든 종목에 쓴다.
 *
 * 쓰는 곳: `sessionBarsStaticCache`(헤더 칩·공포·탐욕·포지션 탭의 봉)와 종목 탭의 시장 공포·탐욕
 * 판독(`marketFearGreedReading`). 제약은 다른 핀과 같다 — 렌더 경로에서 불러야 하고, 다른
 * `unstable_cache` 콜백 안에서는 효과가 없다. 실패는 삼킨다(호출부 렌더를 깨뜨리지 않는다).
 */
export async function shortenRevalidateForIncompleteSession(): Promise<void> {
    try {
        await pinIncompleteSessionRevalidate();
    } catch (error) {
        console.warn(
            '[shortenRevalidateForIncompleteSession] pin skipped (outside a Next render?):',
            redactDbErrorForLog(error)
        );
    }
}

/**
 * 보강 조각이 일시 사유로 빠진 렌더의 revalidate를 1h로 낮춘다(`PENDING_ENRICHMENT_REVALIDATE_SECONDS`).
 * 쓰는 곳: 뉴스 탭 공시 섹션의 제목 로드 실패(`news:company-filings`). 제약은 다른 핀과 같다 — 렌더 경로에서
 * 불러야 하고, 다른 `unstable_cache` 콜백 안에서는 효과가 없다. 실패는 삼킨다.
 */
export async function shortenRevalidateForPendingEnrichment(): Promise<void> {
    try {
        await pinPendingEnrichmentRevalidate();
    } catch (error) {
        console.warn(
            '[shortenRevalidateForPendingEnrichment] pin skipped (outside a Next render?):',
            redactDbErrorForLog(error)
        );
    }
}

/**
 * `notFound()`로 끝날 렌더의 revalidate를 60초로 낮춘다(`MISSING_PAGE_REVALIDATE_SECONDS`) — 404 응답의
 * `s-maxage`가 라우트 revalidate(24h) 대신 60초가 되어, 엣지에 박힌 404가 발행 뒤 하루 동안 남지 않는다.
 *
 * 반드시 `notFound()` **전에** await한다(던진 뒤에는 부를 수 없다). 제약은 다른 핀과 같다 — 페이지/메타데이터
 * 렌더 경로에서 불러야 하고, 다른 `unstable_cache` 콜백 안에서는 효과가 없다. 실패는 삼킨다(404 판정을 바꾸지 않는다).
 */
export async function shortenRevalidateForMissingPage(): Promise<void> {
    try {
        await pinMissingPageRevalidate();
    } catch (error) {
        console.warn(
            '[shortenRevalidateForMissingPage] pin skipped (outside a Next render?):',
            redactDbErrorForLog(error)
        );
    }
}
