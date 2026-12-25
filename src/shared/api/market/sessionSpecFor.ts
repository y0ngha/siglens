import {
    US_EQUITY_SESSION,
    CRYPTO_SESSION,
    type MarketSessionSpec,
} from '@y0ngha/siglens-core';
import type { DashboardScopeId } from '@/shared/config/dashboardScope';
import { getDescriptor } from '@/shared/config/marketProfile/registry';
import {
    type MarketProfileId,
    type SessionModel,
} from '@/shared/config/marketProfile/types';

const KR_MARKET_OPEN_MINUTE = 9 * 60; // 09:00 KST
const KR_MARKET_CLOSE_MINUTE = 15 * 60 + 30; // 15:30 KST
const KR_LATE_OPEN_MINUTE = 10 * 60; // 10:00 KST — 연초 첫 거래일·수능일
const KR_CSAT_CLOSE_MINUTE = 16 * 60 + 30; // 16:30 KST — 수능일(개장·마감 1시간씩 늦춤)

/**
 * `KR_MARKET_HOLIDAYS`가 커버를 마친 마지막 날짜(포함, `YYYY-MM-DD`). 이 날짜를
 * 넘어서는 `closeMinuteFor`가 그 날을 알 수 없으므로 정상 개장으로 폴백하고
 * `console.warn`으로 남긴다 — 관측도 고시도 없는 구간을 추측하느니, 아는 구간만
 * 정확히 알고 모르는 구간은 눈에 띄게 근사치를 내는 편이 낫다(core
 * `UNSCHEDULED_CLOSURES`와 같은 이유). KRX는 다음 해 휴장일을 12월에 내므로 해마다
 * 그때 한 해씩 늘린다 — 늦으면 새해 첫날을 거래일로 본다.
 */
export const KR_CALENDAR_HORIZON = '2027-12-31';

/**
 * KRX 정규장이 폐장한 평일 — 규칙이 아니라 리터럴 목록이다.
 *
 * 설·추석은 음력이라 계산식이 없고, 대체공휴일·임시공휴일(선거일 등)은 그때그때
 * 지정돼 미리 규칙으로 도출할 수 없다. 두 출처가 섞여 있고 provenance가 다르므로
 * 구분해 둔다:
 * - **observed** — yahoo `005930.KS` 일봉과 평일 달력을 대조해 실제로 봉이 없는
 *   평일만 뽑았다(관측 당시 지평선까지). 2026-07-17(제헌절)이 다른 관측일과 달리
 *   눈에 띄는 이유는 관측 오류가 아니라 2026년에 제헌절이 공휴일로 부활했기
 *   때문이다.
 * - **gazetted** — 아직 관측 지평선을 지나지 않은 미래 날짜로, 실측 대신 KRX
 *   휴장일 조회(open.krx.co.kr, 2026-12-25 조회)에서 가져왔다. 고시 자체가
 *   근거이므로 "코드에 규칙이 없다"가 "알 수 없다"를 뜻하지는 않는다. 지평선이 그
 *   날짜를 지나면 yahoo 봉으로 재검증해 observed로 옮긴다. 대체공휴일은 휴일마다
 *   규칙이 달라(설·추석은 일요일과 겹칠 때만 생겨, 토요일과 겹친 2026년 추석 뒤의
 *   9월 28일은 거래일이다) 짐작으로 넣지 않는다.
 *
 * 다음 관측/고시 구간이 생기면 이 목록과 `KR_CALENDAR_HORIZON`을 함께 늘린다.
 */
const KR_MARKET_HOLIDAYS = new Set<string>([
    // --- observed: yahoo 005930.KS 일봉 대조 ---
    '2026-01-01',
    '2026-02-16',
    '2026-02-17',
    '2026-02-18',
    '2026-03-02',
    '2026-05-01',
    '2026-05-05',
    '2026-05-25',
    '2026-06-03',
    '2026-07-17', // 제헌절 — 2026년 공휴일로 부활(관측치, 오기 아님)
    '2026-08-17',
    '2026-09-24',
    '2026-09-25',
    '2026-10-05',
    '2026-10-09',
    '2026-12-25',
    // --- gazetted: KRX 휴장일 조회 ---
    '2026-12-31', // KRX 연말 폐장일
    '2027-01-01', // 신정
    '2027-02-08', // 설날 연휴(2/7 일)
    '2027-02-09', // 설날 대체공휴일
    '2027-03-01', // 삼일절
    '2027-05-03', // 노동절(5/1 토) 대체공휴일
    '2027-05-05', // 어린이날
    '2027-05-13', // 부처님오신날
    '2027-07-19', // 제헌절(7/17 토) 대체공휴일
    '2027-08-16', // 광복절(8/15 일) 대체공휴일
    '2027-09-14', // 추석 연휴
    '2027-09-15', // 추석(음력 8/15)
    '2027-09-16', // 추석 연휴
    '2027-10-04', // 개천절(10/3 일) 대체공휴일
    '2027-10-11', // 한글날(10/9 토) 대체공휴일
    '2027-12-27', // 성탄절(12/25 토) 대체공휴일
    '2027-12-31', // KRX 연말 폐장일
]);

/** 정규 시간과 다른 KRX 거래일 하루의 개장·마감 분(KST 자정 기준). */
interface KrSpecialSession {
    readonly openMinute: number;
    readonly closeMinute: number;
}

/** 연초 첫 거래일: 개장식 때문에 10:00 개장, 마감은 평소대로 15:30. */
const KR_FIRST_TRADING_DAY: KrSpecialSession = {
    openMinute: KR_LATE_OPEN_MINUTE,
    closeMinute: KR_MARKET_CLOSE_MINUTE,
};

/** 대학수학능력시험일: 수험생 교통을 위해 개장·마감을 1시간씩 늦춘다(10:00~16:30). */
const KR_CSAT_DAY: KrSpecialSession = {
    openMinute: KR_LATE_OPEN_MINUTE,
    closeMinute: KR_CSAT_CLOSE_MINUTE,
};

/**
 * KRX가 정규 시간(09:00~15:30)과 다르게 연 거래일 — `KR_MARKET_HOLIDAYS`처럼 리터럴
 * 목록이다. 수능일은 교육부가 해마다 고시하고 첫 거래일은 1/1 휴장 뒤 첫 평일이라,
 * 둘 다 규칙으로 미리 정하지 않고 공표된 날짜만 넣는다. 수능일의 거래시간은 KRX가 시험
 * 2주 전쯤 공지하므로, 그 전에는 해마다 같던 10:00~16:30으로 두고 주석에 적는다.
 *
 * 휴장일과 같은 `KR_CALENDAR_HORIZON` 안에서만 의미가 있다 — 지평선 밖 날짜는 이 표에
 * 없을 뿐 아니라 조회 전에 정상 시간으로 폴백하고 경고한다. 다음 해 수능일·첫 거래일이
 * 공지되면 휴장일 목록·지평선과 함께 늘린다.
 *
 * 이 표가 없으면 그날 09:00~10:00을 에이전트 시계 노트가 "개장"으로 적고, 수능일
 * 15:30~16:30에 낸 분석이 아직 열린 세션의 봉을 "마감된 봉"으로 취급한다.
 */
const KR_SPECIAL_SESSIONS: ReadonlyMap<string, KrSpecialSession> = new Map([
    ['2023-01-02', KR_FIRST_TRADING_DAY],
    ['2023-11-16', KR_CSAT_DAY],
    ['2024-01-02', KR_FIRST_TRADING_DAY],
    ['2024-11-14', KR_CSAT_DAY],
    ['2025-01-02', KR_FIRST_TRADING_DAY],
    ['2025-11-13', KR_CSAT_DAY],
    ['2026-01-02', KR_FIRST_TRADING_DAY],
    ['2026-11-19', KR_CSAT_DAY],
    ['2027-01-04', KR_FIRST_TRADING_DAY],
    // 날짜는 교육부 발표(2025-06-02). 거래시간은 아직 KRX 공지 전이다.
    ['2027-11-18', KR_CSAT_DAY],
]);

const krDateFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
});

/** `now`가 속한 KST 달력 날짜(`YYYY-MM-DD`). KST는 DST가 없어 오프셋 보정이 불필요하다. */
function krCalendarDate(now: Date): string {
    return krDateFormatter.format(now);
}

/**
 * 이미 경고한 지평선 밖 날짜. **dedup이 없으면 로그가 폭주한다** — prewarm은 심볼마다
 * `snapshotCloseBoundaryFor`를 부르고 그 안에서 최대 `MAX_REWIND_DAYS`만큼 되감으므로,
 * KR 심볼 100개 × 되감기 ~11회 × 5분 tick이면 하루 10⁴건 규모가 된다. 그렇게 되면
 * 이 줄은 신호가 아니라 소음이 되고, 정작 캘린더를 갱신해야 한다는 사실이 묻힌다.
 */
const warnedBeyondHorizon = new Set<string>();

/**
 * `date`가 관측 지평선(`KR_CALENDAR_HORIZON`) 밖이면 날짜당 한 번 경고하고 `true`.
 * 개장·마감 조회가 같은 dedup을 써서, 한 날짜에 둘 다 불려도 경고는 한 줄이다.
 */
function isBeyondKrHorizon(date: string): boolean {
    if (date <= KR_CALENDAR_HORIZON) return false;
    if (!warnedBeyondHorizon.has(date)) {
        warnedBeyondHorizon.add(date);
        console.warn(
            `[KR_EQUITY_SESSION] ${date}는 KR_MARKET_HOLIDAYS 관측 지평선(${KR_CALENDAR_HORIZON}) 밖입니다 — sessionSpecFor.ts의 KR_MARKET_HOLIDAYS/KR_SPECIAL_SESSIONS/KR_CALENDAR_HORIZON을 갱신하세요. 정상 개장으로 폴백합니다.`
        );
    }
    return true;
}

/**
 * `now`가 속한 KST 달력일의 마감 분. `MarketSessionSpec.closeMinuteFor`와 core
 * `usMarketCloseMinute`가 쓰는 것과 같은 신호(0 = 휴장)를 낸다. 수능일은 16:30이다.
 *
 * 관측 지평선(`KR_CALENDAR_HORIZON`) 밖 날짜는 휴장 여부를 알 수 없으므로 정상
 * 개장으로 폴백하되, `console.warn`으로 CloudWatch에 남겨 조용히 틀리지 않게 한다.
 */
function krMarketCloseMinuteFor(now: Date): number {
    const date = krCalendarDate(now);
    if (isBeyondKrHorizon(date)) return KR_MARKET_CLOSE_MINUTE;
    if (KR_MARKET_HOLIDAYS.has(date)) return 0;
    return KR_SPECIAL_SESSIONS.get(date)?.closeMinute ?? KR_MARKET_CLOSE_MINUTE;
}

/**
 * `now`가 속한 KST 달력일의 개장 분(`MarketSessionSpec.openMinuteFor`). 연초 첫
 * 거래일과 수능일은 10:00, 나머지는 09:00. 지평선 밖은 마감과 같이 정상 개장으로 폴백한다.
 */
function krMarketOpenMinuteFor(now: Date): number {
    const date = krCalendarDate(now);
    if (isBeyondKrHorizon(date)) return KR_MARKET_OPEN_MINUTE;
    return KR_SPECIAL_SESSIONS.get(date)?.openMinute ?? KR_MARKET_OPEN_MINUTE;
}

/** 테스트 전용 — 모듈 레벨 dedup 상태를 비운다. */
export function __resetKrHorizonWarnings(): void {
    warnedBeyondHorizon.clear();
}

/**
 * KRX 정규장 세션 — 09:00~15:30 KST, 주말 휴장, `closeMinuteFor`로 휴장일과 수능일
 * 16:30 마감을, `openMinuteFor`로 첫 거래일·수능일 10:00 개장을 반영.
 *
 * core에 상수를 추가하지 않고 siglens에 두는 이유: `MarketSessionSpec`은 순수
 * 데이터 유니온(`kind`/`timeZone`/`openMinute`/`closeMinute`/`weekendDays`/
 * `closeMinuteFor`/`openMinuteFor`)이고, 이 값은 계산식이 아니라 시장 메타데이터다. core로 보내야 하는
 * 작업(지표 계산식·신호 임계값·프롬프트·캐시 정책)에 해당하지 않는다.
 *
 * `getCachedMarketDataProvider`가 `US_EQUITY_SESSION`/`CRYPTO_SESSION`과 마찬가지로
 * **참조 동일성**으로 이 값을 분기하므로 반드시 모듈 레벨 상수여야 한다 — 호출마다
 * 새 객체를 만들면 provider 싱글톤 분기가 조용히 깨진다.
 *
 * 예전에는 한국 공휴일을 표현하지 않아 KRX 휴장일도 정상 개장으로 취급했다. 그
 * 결과는 데이터 오답 없음이 아니라 `lastClosedSessionCloseUtc`(EOD 캐시 키, sitemap
 * lastmod, SEO freshness 경계가 공유하는 함수)가 실제 마감보다 며칠 앞선 날짜를
 * "마지막 마감"으로 잘못 주장하는 것이었다 — 2026-08-17 대체공휴일(광복절 대체) 실측
 * 사례에서 +3일 과잉 신선도 주장으로 확인됨. `closeMinuteFor`가 그 격차를 없앤다.
 * KST는 DST가 없어 오프셋 계산은 여전히 불필요하다.
 */
export const KR_EQUITY_SESSION: MarketSessionSpec = {
    kind: 'scheduled',
    timeZone: 'Asia/Seoul',
    openMinute: KR_MARKET_OPEN_MINUTE,
    closeMinute: KR_MARKET_CLOSE_MINUTE,
    weekendDays: [0, 6],
    closeMinuteFor: krMarketCloseMinuteFor,
    openMinuteFor: krMarketOpenMinuteFor,
};

/**
 * Map a market profile to the core MarketSessionSpec.
 *
 * The mapping is explicit and exhaustive over `SessionModel` values so that
 * adding a new session model (e.g. 'kr-equity-et') forces a compile-time
 * decision here rather than silently falling through to US_EQUITY_SESSION.
 * The previous `=== 'always-open' ? CRYPTO : US_EQUITY` ternary would
 * mis-classify any future non-equity, non-crypto profile (e.g. 'kr-equity')
 * as US equity without a type error.
 */
export function sessionSpecFor(profile: MarketProfileId): MarketSessionSpec {
    const sessionModel: SessionModel = getDescriptor(profile).sessionModel;
    switch (sessionModel) {
        case 'always-open':
            return CRYPTO_SESSION;
        case 'us-equity-et':
            return US_EQUITY_SESSION;
        case 'kr-equity-kst':
            return KR_EQUITY_SESSION;
        default: {
            // Exhaustiveness guard: TypeScript narrows `sessionModel` to `never`
            // here if all SessionModel variants are handled above. If a new
            // variant is added to SessionModel without updating this switch,
            // the assignment below produces a compile error.
            const _exhaustive: never = sessionModel;
            console.error(
                `[sessionSpecFor] Unhandled SessionModel: ${String(_exhaustive)} — defaulting to US_EQUITY_SESSION`
            );
            return US_EQUITY_SESSION;
        }
    }
}

/**
 * 대시보드 scope → 시장 세션.
 *
 * **왜 필요한가**: `computeBarsEffectiveTtl(timeframe, now, session)`의 `session`
 * 기본값이 `US_EQUITY_SESSION`이라, 그대로 두면 `/market/kr`의 갱신 주기가 정확히
 * 뒤집힌다 — KRX 개장 시간(00:00~06:30 UTC)에는 NYSE가 닫혀 있어 TTL이 몇 시간으로
 * 늘어 **한국 장중 내내 한 스냅샷이 얼어붙고**, 반대로 KRX가 닫힌 NYSE 정규장에는
 * TTL이 60초라 거래도 없는 시장을 분당 한 번씩 새로 긁는다(리필당 yahoo 29회 =
 * 하루 1만 회 이상, 무인증 API라 429 위험).
 *
 * `DashboardScope`에 세션을 담지 않는 이유: 그 타입은 `queryConfig`를 통해 클라이언트
 * 번들에도 들어가는데, 이 모듈은 `marketProfile` 레지스트리를 끌고 온다.
 */
export function sessionSpecForDashboardScope(
    scope: DashboardScopeId
): MarketSessionSpec {
    switch (scope) {
        case 'kr':
            return KR_EQUITY_SESSION;
        // 크립토는 24/7이다. 미국 세션으로 두면 NYSE가 닫힌 동안 TTL이 몇 시간으로
        // 늘어 **거래가 한창인 시장의 시세가 밤새 얼어붙는다** — 화면에는 아무 표시도
        // 나지 않고 숫자만 낡는다.
        case 'crypto':
            return CRYPTO_SESSION;
        case 'us':
            return US_EQUITY_SESSION;
        default: {
            const _exhaustive: never = scope;
            console.error(
                `[sessionSpecForDashboardScope] Unhandled scope: ${String(_exhaustive)} — defaulting to US_EQUITY_SESSION`
            );
            return US_EQUITY_SESSION;
        }
    }
}
