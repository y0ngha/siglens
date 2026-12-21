import type { MeterState } from '@/shared/lib/funnel/funnelEvents';

/** `countByKeyAndEvent` 한 행 — key는 context의 gate·kind·lastGate 중 있는 것. */
export interface FunnelKeyEventCount {
    readonly key: string | null;
    readonly event: string;
    readonly count: number;
}

/** 가입 방식 × lastGate 분포 한 행. */
export interface SignupBreakdownRow {
    readonly method: string;
    readonly lastGate: string | null;
    readonly count: number;
}

/** 가입 주(KST 월요일 `YYYY-MM-DD`)별 코호트와 D7·D30 재방문 회원 수. */
export interface SignupCohortRow {
    readonly week: string;
    readonly signups: number;
    readonly d7: number;
    readonly d30: number;
}

/**
 * `meter_shown`을 본 방문자와, 그중 이후 `METER_CONVERSION_WINDOW_DAYS`일 안에 `signup_completed`를 남긴 방문자 —
 * 공개(`revealed`)·소진(`exhausted`) 상태별. 방문자 단위는 `visitor_hash`다.
 */
export interface MeterCohortRow {
    readonly state: MeterState;
    readonly visitors: number;
    readonly signups: number;
}

/**
 * 공유 이벤트(`share_created`·`share_opened`) 한 칸 — 공유한 분석의 종류별 건수와 방문자 수.
 * 방문자 단위는 `visitor_hash`다.
 */
export interface ShareEventCount {
    readonly event: string;
    readonly shareKind: string | null;
    readonly count: number;
    readonly visitors: number;
}

/**
 * 분석 결과 노출(`analysis_seen`) 요약 — 리포트 "7. 분석 결과 노출" 한 줄. 방문자 단위는 `visitor_hash`다.
 *
 * `symbolViews`는 같은 기간 `symbol_views_daily`의 합계(아하 도달률의 분모)다. 두 값 모두 (종목, KST 날짜, 브라우저)당
 * 한 번이고 첫 신뢰 입력 뒤에만 보낸다. 기기는 같은 날 `visitor_days.user_agent`로 가른다 — `Mobi`가 든 UA는 휴대폰,
 * 그 밖은 데스크톱(태블릿 포함), 그날 방문 행이나 UA가 없으면 `unknownVisitors`다.
 */
export interface AnalysisSeenSummary {
    readonly seen: number;
    readonly visitors: number;
    readonly symbolViews: number;
    readonly mobileVisitors: number;
    readonly desktopVisitors: number;
    readonly unknownVisitors: number;
}

/** 화면 이동 클릭(`path_clicked`) 한 칸 — 이동 종류별 건수와 방문자 수. 방문자 단위는 `visitor_hash`다. */
export interface PathClickCount {
    readonly path: string | null;
    readonly count: number;
    readonly visitors: number;
}
