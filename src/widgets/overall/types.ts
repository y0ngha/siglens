import type {
    OverallAnalysisResponse,
    OverallAxis,
} from '@y0ngha/siglens-core';

/**
 * 결과를 지킨 채 덧붙이는 안내. 재분석이 쿨다운으로 거절됐거나 실패했을 때
 * 직전 분석 아래에 보여 준다. `message`는 이미 로케일에 맞는 문구다.
 */
export interface OverallAnalysisNotice {
    kind: 'cooldown' | 'failed';
    message: string;
}

/**
 * 결과 없이 끝난 실패의 종류. 화면이 다음 행동을 다르게 권한다.
 * - `failed`: 분석이 실패했다. 다시 시도를 권한다.
 * - `rateLimited`: 새 분석 한도에 걸렸다. 지금 다시 눌러도 같으므로 다시 시도를 내지 않는다.
 *   비회원이 하루 몫을 쓴 경우(`offerSignup`)에만 가입을 권한다. 한도 저장소 장애는
 *   사용자가 몫을 쓴 게 아니라 가입을 권하지 않는다.
 */
export type OverallErrorKind =
    | { kind: 'failed' }
    | { kind: 'rateLimited'; offerSignup: boolean };

export type OverallAnalysisState =
    | { status: 'idle' }
    /** 저장된 분석이 있는지 캐시만 보는 중. 아직 아무것도 만들지 않는다. */
    | { status: 'checking' }
    | { status: 'submitting' }
    | {
          status: 'done';
          result: OverallAnalysisResponse;
          /** 평이화 산문. `null`이면 쉽게보기 토글을 렌더하지 않는다. */
          plain: string | null;
          /** 재분석 요청이 진행 중인지. 결과는 그대로 두고 진행만 알린다. */
          reanalyzing: boolean;
          notice: OverallAnalysisNotice | null;
      }
    | {
          status: 'error';
          error: string;
          axis?: OverallAxis;
          reason: OverallErrorKind;
      };
