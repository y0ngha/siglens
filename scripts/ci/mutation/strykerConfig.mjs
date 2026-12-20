/**
 * Stryker 설정 빌더. 값 하나하나에 이유가 있다.
 *
 * - `vitest.related: false` + 명시 `testFiles`: 러너 기본값(related: true)은 `vitest related`로 스위트 전체의
 *   import 폐포를 훑는다. 대신 relatedTests.mjs가 고른 테스트만 넘긴다. `testFiles`가 비면 Stryker가 테스트
 *   기본 glob으로 돌아가 스위트 전체를 돌리므로 비어 있으면 던진다.
 * - `tsconfigFile`을 없는 파일로 돌린다: TypeScript 7은 JS API를 배포하지 않아 Stryker의 tsconfig 전처리기
 *   (`ts.parseConfigFileTextToJson`)가 죽는다. 파일이 sandbox에 없으면 전처리를 건너뛴다. vitest는 esbuild로
 *   변환하므로 tsconfig 재작성이 필요 없다.
 * - `ignoreStatic: true`: 모듈 로드 시점에만 실행되는 변형(최상위 상수)은 이 구성에서 죽일 수 없다. testFiles를
 *   명시하면 러너가 활성화를 beforeAll에서 하는데 대상 모듈은 테스트 import 때 이미 평가된 뒤다. 돌려 봐야
 *   시간만 들고 전부 생존으로 보인다.
 * - `checkers: []`: 타입체크는 하지 않는다. 컴파일 오류가 나는 변형은 테스트가 실패하므로 Killed로 센다.
 * - `ignorePatterns`: Stryker는 .gitignore를 읽지 않는다. 이번에 고르지 않은 테스트 파일은 sandbox로 복사하지
 *   않는다(테스트 glob으로 빼고 testFiles만 `!`로 되살린다. 규칙은 차례로 적용되므로 되살리는 규칙이 뒤에 온다).
 *   vitest.config.ts는 `dom-forks` 목록의 파일이 없으면 설정 로딩에서 던지므로 그 파일들은 실행하지 않아도
 *   남겨 둔다(`keepFiles`).
 * - `testFiles`와 `mutate`는 glob이라 `[locale]` 같은 Next 동적 경로가 문자 클래스로 읽히지 않게 이스케이프한다.
 * - `inPlace`를 쓰지 않는다: 작업 트리를 직접 고치면 실행이 중단될 때 변형이 남는다.
 * - `cleanTempDir: 'always'`: 실패해도 sandbox 사본이 쌓이지 않게 한다.
 */
import { EXCLUDED_MUTATORS } from './mutators.mjs';
import { escapeGlob } from './targets.mjs';

/** sandbox에서 빼는 테스트 파일. 이번에 고른 testFiles만 되살린다. */
export const TEST_FILE_GLOBS = [
    '**/*.test.ts',
    '**/*.test.tsx',
    '**/*.spec.ts',
    '**/*.spec.tsx',
];

/** 테스트 실행에 필요 없고 복사하면 느려지거나(`.claude`의 소켓은 복사가 실패한다) 비밀이 섞일 수 있는 것. */
export const SANDBOX_IGNORED = [
    '/.git',
    '/.claude',
    '/.codex',
    '/.agents',
    '/.gemini',
    '/.superpowers',
    '/.github',
    '/.husky',
    '/.next',
    '/.vite',
    '/.stryker-tmp*',
    '/coverage',
    // e2e는 빼되 fixtures는 남긴다. src의 E2E 스텁(`e2eAnalysisStub.ts`, `FakeMarketProvider.ts`)이 `@e2e/fixtures/*`를
    // import해서, 그 스텁을 거치는 테스트가 고르면 sandbox에서 모듈을 못 찾아 초기 실행이 통째로 실패한다(#1664).
    '/e2e/*',
    '!/e2e/fixtures',
    '/playwright-report',
    '/reports',
];

/**
 * @param {{
 *   mutate: string[],
 *   testFiles: string[],
 *   keepFiles?: string[],
 *   ignorerModulePath: string,
 *   ignorerName: string,
 *   reportFile: string,
 *   tempDirName: string,
 *   concurrency?: number,
 * }} options
 */
export function buildStrykerConfig({
    mutate,
    testFiles,
    keepFiles = [],
    ignorerModulePath,
    ignorerName,
    reportFile,
    tempDirName,
    concurrency,
}) {
    if (mutate.length === 0 || testFiles.length === 0) {
        throw new Error(
            'mutate와 testFiles는 비어 있을 수 없다(testFiles가 비면 Stryker가 스위트 전체를 돈다).'
        );
    }
    return {
        testRunner: 'vitest',
        plugins: ['@stryker-mutator/vitest-runner', ignorerModulePath],
        ignorers: [ignorerName],
        mutator: { excludedMutations: EXCLUDED_MUTATORS },
        vitest: { configFile: 'vitest.config.ts', related: false },
        mutate,
        testFiles: testFiles.map(escapeGlob),
        tsconfigFile: 'tsconfig.stryker-unused.json',
        coverageAnalysis: 'perTest',
        ignoreStatic: true,
        checkers: [],
        disableTypeChecks: false,
        tempDirName,
        cleanTempDir: 'always',
        ignorePatterns: [
            ...SANDBOX_IGNORED,
            ...TEST_FILE_GLOBS,
            ...[...testFiles, ...keepFiles].map(f => `!/${escapeGlob(f)}`),
        ],
        reporters: ['clear-text', 'json'],
        clearTextReporter: { allowColor: false, reportTests: false },
        jsonReporter: { fileName: reportFile },
        ...(concurrency ? { concurrency } : {}),
    };
}
