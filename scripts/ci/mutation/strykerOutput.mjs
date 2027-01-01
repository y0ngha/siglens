/**
 * Stryker의 콘솔 출력을 읽는 순수 함수. 초기 테스트 실행이 실패하면 JSON 리포트가 나오지 않아 출력이 유일한 단서다.
 */
import { stripVTControlCharacters } from 'node:util';

/** 실패 목록의 머리 줄 전체. 모양을 통째로 맞춰 같은 문구로 끝나는 다른 출력에서 목록이 시작되지 않게 한다. */
const FAILURE_HEADER =
    /^\d{2}:\d{2}:\d{2} \(\d+\) ERROR DryRunExecutor One or more tests failed in the initial test run:$/u;

/** 다음 로그 항목의 머리(`19:40:32 (87845) ERROR Stryker …`). 여기서 실패 목록이 끝난다. */
const LOG_PREFIX = /^\d{2}:\d{2}:\d{2} \(\d+\) [A-Z]+ /u;

/**
 * 초기 테스트 실행에서 실패한 테스트 이름. 실패가 아니면 빈 배열이다.
 *
 * Stryker는 머리 줄 아래에 이름을 탭 하나로, 바로 다음 줄에 실패 메시지를 탭 둘로 들여 적는다. 여러 줄 메시지의
 * 이어지는 줄도 탭 하나로 시작할 수 있어, 다음 줄이 탭 둘로 시작하는 탭 하나짜리 줄만 이름으로 본다.
 *
 * 출력만으로는 가를 수 없어 목록이 실제보다 짧을 수 있다. 줄바꿈이 든 이름은 빠지고, 실패 메시지의 이어지는 줄이
 * 로그 줄처럼 생겼으면 거기서 목록이 끝나 뒤의 이름이 빠진다. 그래서 요약 코멘트는 전부라고 말하지 않는다.
 *
 * Stryker 버전을 올리면 실제로 실패한 실행의 출력으로 이 파서를 다시 확인한다. 로그 형식이 바뀌면 이름을 하나도
 * 읽지 못하고 요약 코멘트는 일반 오류 문장으로 돌아간다.
 */
export function initialRunFailures(output) {
    const lines = stripVTControlCharacters(output).split(/\r?\n/u);
    const header = lines.findIndex(line => FAILURE_HEADER.test(line));
    if (header === -1) return [];
    const rest = lines.slice(header + 1);
    const end = rest.findIndex(line => LOG_PREFIX.test(line));
    return (end === -1 ? rest : rest.slice(0, end))
        .filter(
            (line, i, block) =>
                /^\t[^\t]/u.test(line) && block[i + 1]?.startsWith('\t\t')
        )
        .map(line => line.trim());
}
