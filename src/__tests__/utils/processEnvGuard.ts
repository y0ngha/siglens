/**
 * `process.env`의 지금 상태를 기록하고, 그 상태로 되돌리는 함수를 돌려준다.
 *
 * 워커(자식 프로세스) 하나가 여러 테스트 파일을 차례로 돌린다. `unstubEnvs: true`는 `vi.stubEnv`로 바꾼
 * 값만 되돌리므로, 테스트나 테스트가 부른 코드가 `process.env.X = …`로 직접 쓴 값은 같은 워커의 다음
 * 파일로 샌다(예: E2E_TEST가 새면 factory들의 `require('./Fake*')` 분기가 켜져 "Cannot find module"
 * flake가 난다). 공통 셋업이 파일 시작에 기록하고 파일 끝에 되돌린다.
 */
export function snapshotProcessEnv(
    env: Record<string, string | undefined> = process.env
): () => void {
    const original = { ...env };
    return () => {
        for (const key of Object.keys(env)) {
            if (!(key in original)) delete env[key];
        }
        for (const [key, value] of Object.entries(original)) {
            if (env[key] !== value) env[key] = value;
        }
    };
}
