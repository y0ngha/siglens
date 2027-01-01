/**
 * 변형을 심을 파일(target)을 고르고, 파일마다 돌릴 테스트를 정하는 순수 함수.
 */
import path from 'node:path';

/** 안에 든 파일은 제품 코드가 아니다(테스트 보조, 목, 픽스처). */
const EXCLUDED_PATH_SEGMENTS = new Set([
    '__tests__',
    '__integration__',
    '__mocks__',
    '__fixtures__',
    'test-utils',
]);

export const TEST_FILE = /\.(?:test|spec)\.tsx?$/u;

/**
 * 변형 대상인가(저장소 루트 기준 경로). 제품 코드 `src/**\/*.ts(x)`만 받는다.
 * 테스트(`*.db.test.ts` 포함), 타입 선언, 스토리, 위 디렉터리 아래 파일은 뺀다.
 */
export function isMutationTarget(rel) {
    if (!/^src\/.+\.tsx?$/u.test(rel)) return false;
    if (/\.(?:test|spec|d|stories)\.tsx?$/u.test(rel)) return false;
    return !rel.split('/').some(segment => EXCLUDED_PATH_SEGMENTS.has(segment));
}

/**
 * 경로를 minimatch 패턴에 글자 그대로 넣는다. `[`·`(`·`{`·`*`·`?`가 glob 문법으로 읽히지 않게 문자 클래스(`[[]`)로 감싼다.
 * 백슬래시 이스케이프는 쓰지 않는다. Stryker가 `testFiles`·`mutate` 패턴을 `path.resolve` 뒤 윈도 경로 정규화로
 * 넘기면서 백슬래시를 슬래시로 바꾸어, `\[locale\]`이 `/[locale/]`이 되어 Next 동적 경로를 못 찾는다.
 */
export const escapeGlob = value => value.replace(/[?*()[{}]/gu, '[$&]');

/**
 * 테스트가 대상 파일 자체를 문자열로 읽는가.
 *
 * Stryker는 대상 파일에 모든 변형을 한꺼번에 계측해 넣고 머리에 헬퍼를 붙인다. 그 파일의 텍스트를
 * 검사하는 테스트는 변형과 무관하게 깨져 초기 실행부터 실패한다. `readFileSync`만 보고 빼면 data.json을
 * 읽는 정상 테스트까지 잃으므로, 대상 파일 이름(확장자 포함)이 테스트 소스에 경로 경계로 함께 나올 때만
 * 뺀다. 경로를 템플릿으로 조립하면 놓치지만 그때는 Stryker 초기 실행이 실패로 멈추므로 조용히 틀리지는
 * 않는다.
 */
export function readsTargetSource(testSource, targetRel) {
    if (!/\b(?:readFileSync|readFile|readdirSync)\s*\(/u.test(testSource))
        return false;
    const basename = path.posix
        .basename(targetRel)
        .replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
    return new RegExp(`(?:^|[/\\\\'"\`])${basename}(?!\\w)`, 'u').test(
        testSource
    );
}

/**
 * 저장소 가드 테스트인가. 가드는 뮤테이션 테스트 후보로 쓰지 않는다.
 *
 * `src/__tests__/guards/`의 테스트는 실제 작업 트리 전체를 검사한다(일부는 `git ls-files`로 파일을 나열한다).
 * Stryker sandbox는 git 밖에 있는 일부 파일만의 계측된 사본이라, 가드가 파일을 하나도 못 찾거나 계측 코드를
 * 읽어 변형과 무관하게 초기 실행부터 실패할 수 있다.
 */
export const isRepositoryGuard = test =>
    test.startsWith('src/__tests__/guards/');

/**
 * 대상별 관련 테스트에서 실행 계획을 만든다. 대상 소스를 문자열로 읽는 테스트를 빼고, 테스트가 남지 않은
 * 대상은 `untested`로 돌린다.
 *
 * 한 대상의 텍스트를 읽는 테스트가 다른 대상의 테스트로 다시 들어가면 그 대상도 계측돼 있어 똑같이
 * 깨진다. testFiles는 대상 전체가 공유하므로 대상별로 거른 뒤 합집합에서 한 번 더 뺀다.
 */
export function planMutationRun(relatedTestsByTarget, readTest) {
    const sourceReading = new Set(
        [...relatedTestsByTarget].flatMap(([target, tests]) =>
            tests.filter(test => readsTargetSource(readTest(test), target))
        )
    );
    const testsByTarget = new Map(
        [...relatedTestsByTarget].map(([target, tests]) => [
            target,
            tests.filter(test => !sourceReading.has(test)),
        ])
    );
    const targets = [...testsByTarget.keys()];
    const mutate = targets.filter(t => testsByTarget.get(t).length > 0);
    return {
        testsByTarget,
        mutate,
        untested: targets.filter(t => testsByTarget.get(t).length === 0),
        testFiles: [
            ...new Set(mutate.flatMap(t => testsByTarget.get(t))),
        ].sort(),
        sourceReadingTests: [...sourceReading].sort(),
    };
}
