export const LOCAL_STORAGE_ANALYSIS_MODEL_KEY =
    'siglens:selected-analysis-model';

/**
 * One-time flag marking that the legacy analysis-model migration has run in this
 * browser. Once set, users who stored the old default (`gemini-3.5-flash-lite`)
 * were moved to the new DeepSeek default; any later switch back to flash-lite is
 * a deliberate post-flip choice and must never be migrated again.
 */
export const LOCAL_STORAGE_ANALYSIS_MODEL_MIGRATION_KEY =
    'siglens_analysis_model_deepseek_migrated';

/**
 * Member "깊은 생각"(reasoning) toggle — member-reasoning-toggle spec Part A.
 * Persists the user's opt-in intent across sessions. Default OFF. The
 * *effective* value sent to the server is still gated by tier (free/anon
 * always forced off server-side) — this key only remembers the member's
 * preference so it survives a page reload.
 */
export const LOCAL_STORAGE_REASONING_KEY = 'siglens_reasoning_on';

/**
 * Anonymous distinct-symbol analysis counter — member-reasoning-toggle spec
 * Part B. Stores `{ dateUtc, symbols }`; resets on UTC date change. See
 * `shared/lib/anonAnalysisCount.ts`.
 */
export const LOCAL_STORAGE_ANON_ANALYZED_SYMBOLS_KEY =
    'siglens_anon_analyzed_symbols';

/**
 * "이미 오늘 넛지를 보여줬다" 플래그 — 같은 날 여러 종목을 분석해 문턱을 다시 넘어도
 * 모달을 반복 노출하지 않기 위한 nag-prevention 플래그. anonAnalysisCount와
 * 동일하게 UTC 날짜 기준으로 리셋된다.
 */
export const LOCAL_STORAGE_ANON_NUDGE_SHOWN_KEY = 'siglens_anon_nudge_shown';

/**
 * 비회원 가입 넛지 모달이 마지막으로 보여 준 문구 종류(`SignupNudgeVariant`). 순서상 이 문구까지는
 * 이미 보여 줬다는 뜻이기도 해서, 같은 문구를 다시 띄우지 않고 다음 문구로 넘어가는 데 쓴다.
 */
export const LOCAL_STORAGE_ANON_NUDGE_VARIANT_KEY =
    'siglens_anon_nudge_variant';

/**
 * 회원 메일 리포트 넛지 기록 — 회원 id별 `{ setupShown, symbolCounts, symbolsNudged,
 * lastSymbolNudgeAt }`. `features/email-report-nudge/lib/memberNudgeStorage.ts` 참조.
 */
export const LOCAL_STORAGE_MEMBER_EMAIL_REPORT_NUDGE_KEY =
    'siglens_member_email_report_nudge';

/**
 * "이 탭에서 넛지 모달을 이미 띄웠다" 플래그(sessionStorage). 한 세션에 넛지 모달은
 * 종류와 관계없이 하나만 띄운다.
 */
export const SESSION_STORAGE_NUDGE_SHOWN_KEY = 'siglens_nudge_shown_session';

/**
 * "이 탭에서 '고른 모델이 일시 중단돼 기본 모델로 분석한다' 안내를 이미 띄웠다" 플래그
 * (sessionStorage). 종목을 옮길 때마다 같은 토스트가 뜨지 않게 한다.
 */
export const SESSION_STORAGE_MODEL_FALLBACK_NOTICE_KEY =
    'siglens:model-fallback-notice:v1';

/**
 * 비회원이 마지막으로 누른 게이트·넛지 종류(`FunnelLastGate`). 가입 완료 퍼널 이벤트에
 * `lastGate`로 붙인 뒤 지운다(`shared/lib/funnel/lastGate.ts`). 소프트 측정이라 조작
 * 가능성은 받아들인다 — 넛지 카운터(`anonAnalysisCount`)와 같은 입장.
 */
export const LOCAL_STORAGE_FUNNEL_LAST_GATE_KEY = 'siglens:funnel:last-gate';

/**
 * 하루 무료 공개 미터 노출(`meter_shown`)과 분석 결과 노출(`analysis_seen`)을 이미 보냈는지 —
 * `{ date(KST), keys: ["SYMBOL:tag"] }`(tag는 `revealed`·`exhausted`·`seen`). 같은 종목·같은 KST 날짜·같은 태그는
 * 한 번만 보낸다(`shared/lib/funnel/meterShownDedupe.ts`의 `claimShownToday`). 키 문자열은 옛 저장값을 그대로 읽도록
 * 바꾸지 않는다. 개인정보처리방침 v19 §7이 이 키를 고지한다.
 */
export const LOCAL_STORAGE_FUNNEL_METER_SHOWN_KEY =
    'siglens:funnel:meter-shown';

/**
 * 이 브라우저가 만든 공유 링크 id(`created`, 최대 20개)와 오늘 연 공유 링크 id(`opened`) —
 * `{ created: string[], opened: { date(KST), ids: string[] } }`. 자기 링크 열람과 같은 날 재열람을
 * `share_opened`에서 빼는 데만 쓰며 서버로 보내지 않는다(`shared/lib/funnel/shareMarks.ts`).
 * 개인정보처리방침 v15 §7이 이 키를 고지한다(가드 `visitHistoryPrivacy`).
 */
export const LOCAL_STORAGE_SHARE_MARKS_KEY = 'siglens:share-marks:v1';

/**
 * 비회원 관심종목 — `Array<{ symbol, label, addedAt }>`. 키에 버전을 붙이는 이유는
 * `entities/ticker/lib/recentSearches.ts`의 `RECENT_SEARCHES_STORAGE_KEY` JSDoc(배포 직후
 * 24시간 옛 번들 공존)과 같다. 파서는 `features/watchlist/lib/localWatchlist.ts`.
 */
export const LOCAL_STORAGE_WATCHLIST_KEY = 'siglens:watchlist:v1';

/**
 * 최근 본 종목 — `Array<{ symbol, label, viewedAt }>`(최근 것부터). 종목 페이지에 들어갈 때마다
 * 기록하고, 회원도 서버에 올리지 않는다(기기 로컬 전용). 파서는 `features/watchlist/lib/recentSymbols.ts`.
 */
export const LOCAL_STORAGE_RECENT_SYMBOLS_KEY = 'siglens:recent-symbols:v1';

/** 종목 헤더 ☆ 코치 마크를 한 번 보여 줬다(닫기 또는 첫 토글). 다시 뜨지 않는다. */
export const LOCAL_STORAGE_WATCHLIST_COACH_SEEN_KEY =
    'siglens:watchlist:coach-seen';

/** 이 탭 세션에서 로컬 관심종목을 계정으로 병합했다(sessionStorage). 실패 시엔 적지 않는다. */
export const SESSION_STORAGE_WATCHLIST_MERGED_KEY = 'siglens:watchlist:merged';

/**
 * VOC 별점 모달을 언제 물을지 정하는 이용 기록(localStorage) — 마지막으로 물은 뒤의 이용 횟수,
 * 그때 본 종목 코드(최대 3개), 이용한 날(최대 2개), 물은 횟수와 마지막 시각, 별점 전송 여부.
 * 두 오리진(siglens.io, ai.siglens.io)의 저장소는 따로라 사이트마다 따로 센다. 모양과 규칙은
 * `shared/lib/vocPromptStorage.ts`.
 */
export const LOCAL_STORAGE_VOC_PROMPT_STATE_KEY = 'siglens:voc-prompt:v1';

/**
 * 예전 정책("첫 이용 직후 한 번")의 기록. 값은 `'1'`. 더는 쓰지 않고, 새 기록이 없을 때 "한 번
 * 물었다"로 이어받는 데만 읽는다(`shared/lib/vocPromptStorage.ts`).
 */
export const LOCAL_STORAGE_VOC_PROMPTED_KEY = 'siglens_voc_prompted';
