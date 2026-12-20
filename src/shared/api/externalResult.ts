/**
 * 시장 기대 어댑터(Kalshi·Polymarket·FRED·CFTC·Yahoo 연방기금 선물, 그리고 `CRYPTO_DERIVS_ENABLED`가 켜졌을 때만 쓰는 Deribit·펀딩비)가 공유하는 결과 형태.
 *
 * 어댑터는 던지지 않는다. 호출부(`market-pulse` 단계)가 소스마다 try/catch를 두지 않고도 한 소스의
 * 실패가 다음 소스를 막지 않게 하기 위해서다. 사유는 호출부가 알림·재시도·대체 소스를 고르는 데 쓴다.
 *
 * - `http`: 상태 코드가 2xx가 아님, 네트워크 오류, offline 빌드·E2E 가짜 모드로 요청을 막음.
 * - `timeout`: 시도당 제한(8초)을 넘김.
 * - `parse`: 200이지만 모양이 약속과 다름(HTML 점검 페이지, 필드 누락, 본문 상한 초과).
 * - `empty`: 모양은 맞지만 쓸 행이 없음(SERVER.md#SA-18 — "자료 없음"이 아니라 실패로 다룬다).
 *   Kalshi 시리즈에 열린 이벤트가 없는 것은 정상이라 호출부가 그 경우만 따로 삼킨다.
 */
export type ExternalFailureReason = 'http' | 'timeout' | 'parse' | 'empty';

export type ExternalResult<T> =
    | { readonly ok: true; readonly data: T }
    | {
          readonly ok: false;
          readonly reason: ExternalFailureReason;
          /**
           * 응답은 왔지만 2xx가 아니었을 때의 상태 코드. 네트워크 오류·시간 초과·차단에는 없다. 로그에서 429(요청 제한)와
           * 403(차단)과 5xx(공급자 장애)를 가려 보려고 싣는다 — 호출부의 분기 기준은 여전히 `reason`이다.
           */
          readonly status?: number;
      };

export function externalOk<T>(data: T): ExternalResult<T> {
    return { ok: true, data };
}

export function externalFail(
    reason: ExternalFailureReason,
    status?: number
): ExternalResult<never> {
    return status === undefined
        ? { ok: false, reason }
        : { ok: false, reason, status };
}

/** 실패를 로그 한 조각으로: `http:429`, 상태 코드가 없으면 `timeout`처럼 사유만. */
export function describeExternalFailure(failure: {
    readonly reason: ExternalFailureReason;
    readonly status?: number;
}): string {
    return failure.status === undefined
        ? failure.reason
        : `${failure.reason}:${failure.status}`;
}
