export const SECONDS_PER_MINUTE = 60;
export const MINUTES_PER_HOUR = 60;
export const SECONDS_PER_HOUR = SECONDS_PER_MINUTE * 60;
export const HOURS_PER_DAY = 24;
export const SECONDS_PER_DAY = SECONDS_PER_HOUR * HOURS_PER_DAY;
export const SECONDS_PER_YEAR = SECONDS_PER_DAY * 365;
export const MS_PER_SECOND = 1000;
export const MS_PER_MINUTE = SECONDS_PER_MINUTE * MS_PER_SECOND;
export const MS_PER_HOUR = SECONDS_PER_HOUR * MS_PER_SECOND;
export const MS_PER_DAY = SECONDS_PER_DAY * MS_PER_SECOND;
export const KST_OFFSET_HOURS = 9;

/**
 * 30min — 장 마감 뒤 EOD 데이터 정착 대기. 스냅샷 신선도 경계
 * (`seo-snapshot/lib/freshness`)와 캡션의 "직전 완료 세션" 판정(`formatSnapshotAsOf`)이
 * **같은 값**을 써야 한다 — 따로 두면 캡션이 말하는 세션과 신선도가 보는 세션이 갈린다.
 */
export const SETTLE_BUFFER_MINUTES = 30;

/** 12h — 뉴스/옵션/종합 페이지 캐시 TTL(페이지 revalidate와 맞춰 s-maxage clamp 방지). */
export const SECONDS_PER_HALF_DAY = SECONDS_PER_HOUR * 12;
/** 6h — 종목 차트 탭(bars/analysis peek) 캐시 TTL. 이 값을 읽는 라우트는 6h 이하로 clamp된다. */
export const SECONDS_PER_QUARTER_DAY = SECONDS_PER_HOUR * 6;

/**
 * 24h — **세션 날짜를 키에 넣은** 정적 캐시(`sessionBarsStaticCache`, 종목 탭의 시장 공포·탐욕
 * 판독)의 revalidate.
 *
 * 신선도는 이 값이 아니라 키가 책임진다 — 키의 세션 날짜(`lastClosedSessionDate`)가 넘어가면
 * 다음 렌더는 새 키를 읽는다. 그래서 revalidate를 `[symbol]` 탭 중 가장 긴 선언값(24h) 이상으로
 * 둘 수 있고, Next 16의 "렌더 중 읽힌 `unstable_cache` revalidate 최솟값으로 라우트를 clamp"
 * 규칙에 걸리지 않는다. 탭 선언값과의 관계는 `src/__tests__/guards/symbolTabRevalidateClamp.test.ts`가
 * 고정한다 — 탭 revalidate를 24h보다 길게 올리면 이 값도 함께 올려야 한다.
 */
export const SESSION_KEYED_CACHE_REVALIDATE_SECONDS = SECONDS_PER_DAY;

/**
 * 24h — FMP 펀더멘털(프로필·밸류에이션·성장·애널리스트 등)의 Redis(`getOrSetCache`) TTL.
 * 분기 단위 재무와 정합.
 *
 * 아래 `FMP_STATEMENTS_*_TTL_SECONDS`·`CONGRESS_CACHE_TTL_SECONDS`와 함께 이 데이터의
 * 유일한 서버 캐시 계층이다 — 안쪽 `fmpGet`은 Next 데이터 캐시를 쓰지 않는다(`httpClient.ts`의
 * `fmpGet` JSDoc 참고). 화면은 이 위에 `staticSymbolCache`(`unstable_cache`)를 한 겹 더
 * 두지만 그건 렌더 결과 캐시이고, FMP 응답 자체는 여기서만 묵는다.
 */
export const FMP_FUNDAMENTAL_CACHE_TTL_SECONDS = SECONDS_PER_DAY;
/**
 * 7일 — 읽을 때 지금 주가로 다시 맞추는 FMP 값(시가총액·PER 등)의 Redis TTL 상한. 언제 이 값을 쓰는지는
 * `pricedFundamentalsPolicy.ts`가 정한다.
 */
export const FMP_REPRICED_CACHE_TTL_SECONDS = SECONDS_PER_DAY * 7;
/**
 * 24h — 재무제표의 기본 TTL. 새 결산이 나올 수 있는 동안과 한국 종목(yahoo)이 쓴다. 실적 발표
 * 직후 하루 넘게 옛 값을 보이지 않게 한다.
 */
export const FMP_STATEMENTS_CACHE_TTL_SECONDS = SECONDS_PER_DAY;
/** 7일 — 새 결산이 나올 수 없는 동안의 재무제표 TTL. 언제 쓰는지는 `statementsCachePolicy.ts`가 정한다. */
export const FMP_STATEMENTS_SETTLED_CACHE_TTL_SECONDS = SECONDS_PER_DAY * 7;
export const CONGRESS_CACHE_TTL_SECONDS = SECONDS_PER_DAY; // 24h — 의회 거래 공시지연 ~45일

/**
 * 60s — 미국 프리마켓·애프터마켓 시세(`quote:ext:<SYM>`)의 Redis TTL.
 *
 * 클라이언트 폴링 주기(`EXTENDED_QUOTE_REFETCH_MS`)와 같은 값이다 — 종목·분당 FMP 호출이
 * 열려 있는 탭 수와 무관하게 최대 1회로 묶인다. 이 키는 확장 세션 안에서만 쓰이고
 * (세션 밖은 FMP도 Redis도 건드리지 않는다), 정규장 시세·봉 캐시 키와 분리돼 있다.
 */
export const EXTENDED_QUOTE_CACHE_TTL_SECONDS = SECONDS_PER_MINUTE;

/**
 * 10s — 체결 조회가 시간 초과로 포기됐을 때 `null`을 굳히는 짧은 TTL. 회복한 FMP를 오래 가리지
 * 않으면서, 느린 FMP에 폴링마다 새 재시도 체인이 쌓이는 것을 종목당 분당 6회로 묶는다.
 */
export const EXTENDED_QUOTE_TIMEOUT_CACHE_TTL_SECONDS = 10;

/** 60s — 데이장 마지막 체결(`quote:day:<source>:<SYM>`)의 Redis TTL. 종목·분당 업스트림 조회를 한 번으로 묶는다. */
export const DAY_MARKET_TRADE_CACHE_TTL_SECONDS = SECONDS_PER_MINUTE;

/**
 * `'YYYY-MM-DDTHH'`(길이 13) — `new Date().toISOString().slice(0, 13)`이 현재 UTC 시
 * 문자열(예: `'2026-06-17T14'`)을 돌려주며, 여러 호출부가 `unstable_cache`/캐시 키의
 * 시간 버킷으로 쓴다. `@y0ngha/siglens-core`의 `ISO_DATE_HOUR_PREFIX_LENGTH`(비공개 —
 * 예: `peekBriefingCache`의 자체 시간 버킷. 매크로 브리핑은 UTC 날짜 버킷으로 옮겨졌다,
 * `macroBriefingDayKey` 참고)와 같은 값을 유지해야 한다.
 */
export const ISO_DATE_HOUR_SLICE_END = 13;

/**
 * `'YYYY-MM-DD'`(length 10) — ISO 인스턴트에서 날짜만 잘라낼 때 쓰는 상수.
 * `Date` → UTC 날짜 문자열은 이 상수를 쓰는 `toUtcIsoDate`(`shared/lib/isoDate`)를
 * 호출한다. 여러 모듈이 각자 리터럴 10을 들고 있었다 — 한 곳으로 모아 드리프트를 막는다.
 */
export const ISO_DATE_LENGTH = 10;

/** 12h — Form 4 내부자 거래(FMP `insider-trading/*`) Redis 캐시 TTL. 공시 지연이 T+2라 반나절이면 충분하다. */
export const INVESTOR_FLOWS_INSIDER_CACHE_TTL_SECONDS = SECONDS_PER_HALF_DAY;
/** 24h — 5% 대량보유(13D/G)·유통주식수 Redis 캐시 TTL. 공시가 수일 단위로 갱신된다. */
export const INVESTOR_FLOWS_LARGE_HOLDER_CACHE_TTL_SECONDS = SECONDS_PER_DAY;
