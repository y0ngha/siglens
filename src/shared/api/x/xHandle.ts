/**
 * X 핸들의 모양. 서버 전용 모듈이 아니다 — X를 부르지 않는 순수 코드(주소·HTML에서 핸들 찾기)도 같은 모양을 쓴다.
 */

/** 핸들 한 개에 해당하는 정규식 조각: 영숫자·밑줄 1~15자. 더 큰 정규식에 끼워 쓴다. */
export const X_HANDLE_CHARS = '[A-Za-z0-9_]{1,15}';

/** X 핸들 전체와 맞는 정규식. 이 모양이 아닌 값은 URL·SPARQL 결과에서 쓰지 않는다. */
export const X_HANDLE_PATTERN = new RegExp(`^${X_HANDLE_CHARS}$`);
