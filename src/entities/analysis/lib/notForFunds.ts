/**
 * ETF와 ETN에는 없는 분석을 요청받았을 때의 결과. 입력(재무, 밸류에이션, 컨센서스)이 영영 없어 다시 불러도 같은 답이므로,
 * 소비자는 끝난 상태로 다룬다. 입력을 기다리는 `miss_no_trigger`와 섞으면 클라이언트가 자동 실행을 허용받은 동안 끝없이
 * 다시 요청한다.
 */
export interface NotForFundsResult {
    readonly status: 'not_for_funds';
}

export const NOT_FOR_FUNDS: NotForFundsResult = { status: 'not_for_funds' };
