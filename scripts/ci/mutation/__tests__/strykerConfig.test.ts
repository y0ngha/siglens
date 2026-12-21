import { describe, expect, it } from 'vitest';
import { EXCLUDED_MUTATORS } from '../mutators.mjs';
import {
    buildStrykerConfig,
    SANDBOX_IGNORED,
    TEST_FILE_GLOBS,
} from '../strykerConfig.mjs';

const base = {
    mutate: ['src/a.ts:1-3'],
    testFiles: ['src/__tests__/a.test.ts'],
    ignorerModulePath: '/x/ignorer.mjs',
    ignorerName: 'ign',
    reportFile: '/x/report/mutation.json',
    tempDirName: '.stryker-tmp-abc',
};

describe('buildStrykerConfig', () => {
    it('vitest 러너를 related 없이 명시한 테스트 파일로만 돌린다', () => {
        const config = buildStrykerConfig(base);
        expect(config.testRunner).toBe('vitest');
        expect(config.vitest).toEqual({
            configFile: 'vitest.config.ts',
            related: false,
        });
        expect(config.testFiles).toEqual(['src/__tests__/a.test.ts']);
        expect(config.mutate).toEqual(['src/a.ts:1-3']);
    });

    it('테스트별 커버리지, static 변형 제외, 체커 없음, 항상 정리 설정을 고정한다', () => {
        const config = buildStrykerConfig(base);
        expect(config).toMatchObject({
            coverageAnalysis: 'perTest',
            ignoreStatic: true,
            checkers: [],
            cleanTempDir: 'always',
            tempDirName: '.stryker-tmp-abc',
        });
    });

    it('TypeScript 7에서 죽는 tsconfig 전처리를 sandbox에 없는 파일로 우회한다', () => {
        expect(buildStrykerConfig(base).tsconfigFile).toBe(
            'tsconfig.stryker-unused.json'
        );
    });

    it('끄는 변형 8종을 넘기고 ignorer 플러그인을 등록한다', () => {
        const config = buildStrykerConfig(base);
        expect(config.mutator.excludedMutations).toEqual(EXCLUDED_MUTATORS);
        expect(EXCLUDED_MUTATORS).toHaveLength(8);
        expect(config.plugins).toEqual([
            '@stryker-mutator/vitest-runner',
            '/x/ignorer.mjs',
        ]);
        expect(config.ignorers).toEqual(['ign']);
    });

    it('테스트 파일을 모두 빼고 고른 테스트와 keepFiles만 그 뒤에 되살린다', () => {
        const { ignorePatterns } = buildStrykerConfig({
            ...base,
            keepFiles: ['src/entities/x/__tests__/keep.test.tsx'],
        });
        // sandbox 고정 규칙의 되살리기(`!/e2e/fixtures`)는 테스트 파일과 상관없다. 테스트를 되살리는 첫 줄을 찾는다.
        const firstRestore = ignorePatterns.findIndex(
            (p: string) => p.startsWith('!') && !SANDBOX_IGNORED.includes(p)
        );
        for (const glob of TEST_FILE_GLOBS) {
            expect(ignorePatterns.indexOf(glob)).toBeGreaterThan(-1);
            expect(ignorePatterns.indexOf(glob)).toBeLessThan(firstRestore);
        }
        expect(ignorePatterns.slice(firstRestore)).toEqual([
            '!/src/__tests__/a.test.ts',
            '!/src/entities/x/__tests__/keep.test.tsx',
        ]);
    });

    it('e2e는 빼되 src 스텁이 import하는 e2e/fixtures는 sandbox에 남긴다', () => {
        const { ignorePatterns } = buildStrykerConfig(base);
        const exclude = ignorePatterns.indexOf('/e2e/*');
        const restore = ignorePatterns.indexOf('!/e2e/fixtures');
        expect(exclude).toBeGreaterThan(-1);
        expect(restore).toBeGreaterThan(exclude);
        expect(ignorePatterns).not.toContain('/e2e');
    });

    it('소켓이 든 .claude 같은 도구 디렉터리와 이전 sandbox는 복사하지 않는다', () => {
        const { ignorePatterns } = buildStrykerConfig(base);
        expect(ignorePatterns).toEqual(
            expect.arrayContaining(['/.claude', '/.git', '/.stryker-tmp*'])
        );
    });

    it('Next 동적 경로 `[locale]`을 testFiles와 ignorePatterns에서 글자 그대로 쓴다', () => {
        const file = 'src/app/[locale]/__tests__/page.test.ts';
        const config = buildStrykerConfig({ ...base, testFiles: [file] });
        expect(config.testFiles).toEqual([
            'src/app/[[]locale]/__tests__/page.test.ts',
        ]);
        expect(config.ignorePatterns).toContain(
            '!/src/app/[[]locale]/__tests__/page.test.ts'
        );
    });

    it('리포트는 JSON만 정해 둔 경로에 쓰고 색을 끈다', () => {
        const config = buildStrykerConfig(base);
        expect(config.reporters).toEqual(['clear-text', 'json']);
        expect(config.jsonReporter).toEqual({
            fileName: '/x/report/mutation.json',
        });
        expect(config.clearTextReporter).toEqual({
            allowColor: false,
            reportTests: false,
        });
    });

    it('동시 실행 수는 넘겼을 때만 설정한다', () => {
        expect(buildStrykerConfig(base)).not.toHaveProperty('concurrency');
        expect(
            buildStrykerConfig({ ...base, concurrency: 3 }).concurrency
        ).toBe(3);
    });

    it.each([
        ['mutate', { mutate: [] }],
        ['testFiles', { testFiles: [] }],
    ])('%s가 비면 스위트 전체를 돌리지 않도록 던진다', (_name, override) => {
        expect(() => buildStrykerConfig({ ...base, ...override })).toThrow(
            /비어 있을 수 없다/
        );
    });
});
