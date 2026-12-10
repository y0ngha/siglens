import { describe, expect, it } from 'vitest';
import {
    importsChanged,
    resolveScope,
    selectReviewScope,
} from '../reviewScope.mjs';

describe('importsChanged', () => {
    it('import 지정자 집합이 같으면 본문이 달라도 false다', () => {
        const before = "import { a } from './a';\nexpect(a).toBe(1);";
        const after = "import { a } from './a';\nexpect(a).toBe(2);";
        expect(importsChanged(before, after)).toBe(false);
    });

    it('지정자가 늘거나 바뀌면 true다', () => {
        const before = "import { a } from './a';";
        expect(
            importsChanged(before, `${before}\nimport { b } from './b';`)
        ).toBe(true);
        expect(importsChanged(before, "import { a } from './c';")).toBe(true);
    });

    it('지정자가 사라져도 true다', () => {
        expect(importsChanged("import './a';", 'const x = 1;')).toBe(true);
    });
});

describe('selectReviewScope', () => {
    const targets = ['src/a.ts', 'src/b.ts', 'src/c.ts'];
    const related = new Map([
        ['src/a.ts', ['src/__tests__/a.test.ts']],
        ['src/b.ts', ['src/__tests__/b.test.ts']],
        ['src/c.ts', ['src/__tests__/c.test.ts']],
    ]);
    const incrementalInput = {
        targets,
        relatedTestsByTarget: related,
        survivorFiles: [] as string[],
        incremental: true,
    };

    it('증분이 아니면 PR 전체 변경 줄을 본다', () => {
        expect(
            selectReviewScope({
                ...incrementalInput,
                changedFiles: [],
                incremental: false,
            })
        ).toEqual({ mode: 'full', files: targets, obsoleteFiles: [] });
    });

    it('이전에 생존 변형이 있던 파일이 더는 대상이 아니면 obsolete로 알린다', () => {
        const scope = selectReviewScope({
            ...incrementalInput,
            changedFiles: [],
            survivorFiles: ['src/gone.ts', 'src/a.ts'],
            incremental: false,
        });
        expect(scope.obsoleteFiles).toEqual(['src/gone.ts']);
    });

    it('증분이면 바뀐 대상, 이전 생존 파일, 관련 테스트가 바뀐 대상만 다시 본다', () => {
        const scope = selectReviewScope({
            ...incrementalInput,
            changedFiles: ['src/a.ts', 'src/__tests__/c.test.ts'],
            survivorFiles: ['src/b.ts'],
        });
        expect(scope.mode).toBe('incremental');
        expect(scope.files).toEqual(['src/a.ts', 'src/b.ts', 'src/c.ts']);
    });

    it('아무 관련도 없는 대상은 증분에서 뺀다', () => {
        const scope = selectReviewScope({
            ...incrementalInput,
            changedFiles: ['src/a.ts'],
        });
        expect(scope.files).toEqual(['src/a.ts']);
    });

    it('affectedTests를 주면 그 테스트에 닿는 대상을 고른다', () => {
        const scope = selectReviewScope({
            ...incrementalInput,
            changedFiles: ['src/a.ts'],
            affectedTests: ['src/__tests__/b.test.ts'],
        });
        expect(scope.files).toEqual(['src/a.ts', 'src/b.ts']);
    });

    it.each([
        ['src 밖 파일(설정·의존성)', 'package.json'],
        ['src 안의 코드가 아닌 파일', 'src/messages/ko.json'],
        ['이번 대상 목록에 없는 제품 코드', 'src/new-prod.ts'],
    ])('%s이 바뀌었으면 전체로 돌아간다', (_name, file) => {
        const scope = selectReviewScope({
            ...incrementalInput,
            changedFiles: [file],
        });
        expect(scope.mode).toBe('full');
        expect(scope.files).toEqual(targets);
    });

    it('증분에서 대상에서 빠졌고 이번에 바뀐 이전 생존 파일만 obsolete다', () => {
        const scope = selectReviewScope({
            ...incrementalInput,
            changedFiles: ['src/__tests__/a.test.ts'],
            survivorFiles: ['src/old.ts'],
        });
        expect(scope.obsoleteFiles).toEqual([]);
    });
});

describe('resolveScope', () => {
    const targets = ['src/a.ts', 'src/b.ts'];

    const makeDeps = (overrides: Record<string, unknown> = {}) => ({
        runGit: (args: string[]): string => {
            if (args[0] === 'show') return "import './a';";
            return args.includes('--diff-filter=A') ? '' : 'src/a.ts\n';
        },
        readFile: () => "import './a';",
        exists: () => true,
        relatedTests: (target: string) => [`${target}.test`],
        ...overrides,
    });

    it('이전 head가 없으면 전체다', () => {
        const scope = resolveScope({
            targets,
            head: 'H',
            state: { previous: null, survivorFiles: ['src/old.ts'] },
            deps: makeDeps(),
        });
        expect(scope).toEqual({
            mode: 'full',
            files: targets,
            obsoleteFiles: ['src/old.ts'],
        });
    });

    it('이전 head가 있으면 그 뒤 바뀐 대상만 증분으로 본다', () => {
        const scope = resolveScope({
            targets,
            head: 'H',
            state: { previous: 'P', survivorFiles: [] },
            deps: makeDeps(),
        });
        expect(scope).toMatchObject({
            mode: 'incremental',
            files: ['src/a.ts'],
        });
    });

    it('문서만 바뀐 푸시는 바뀐 파일로 세지 않는다', () => {
        const scope = resolveScope({
            targets,
            head: 'H',
            state: { previous: 'P', survivorFiles: [] },
            deps: makeDeps({
                runGit: () => 'docs/a.txt\nREADME.md\n',
            }),
        });
        expect(scope).toMatchObject({ mode: 'incremental', files: [] });
    });

    it('테스트 파일이 삭제됐으면 전체로 돌아간다', () => {
        const scope = resolveScope({
            targets,
            head: 'H',
            state: { previous: 'P', survivorFiles: [] },
            deps: makeDeps({
                runGit: () => 'src/__tests__/a.test.ts\n',
                exists: () => false,
            }),
        });
        expect(scope.mode).toBe('full');
    });

    it('기존 테스트의 import가 바뀌었으면 전체로 돌아간다', () => {
        const scope = resolveScope({
            targets,
            head: 'H',
            state: { previous: 'P', survivorFiles: [] },
            deps: makeDeps({
                runGit: (args: string[]) => {
                    if (args[0] === 'show') return "import './a';";
                    return args.includes('--diff-filter=A')
                        ? ''
                        : 'src/__tests__/a.test.ts\n';
                },
                readFile: () => "import './a';\nimport './z';",
            }),
        });
        expect(scope.mode).toBe('full');
    });

    it('이번 푸시에서 새로 만든 테스트는 import 비교 없이 증분으로 센다', () => {
        const scope = resolveScope({
            targets,
            head: 'H',
            state: { previous: 'P', survivorFiles: [] },
            deps: makeDeps({
                runGit: (args: string[]) => {
                    if (args[0] === 'show') throw new Error('이전에 없던 파일');
                    return 'src/__tests__/a.test.ts\n';
                },
                relatedTests: (target: string) =>
                    target === 'src/a.ts' ? ['src/__tests__/a.test.ts'] : [],
            }),
        });
        expect(scope).toMatchObject({
            mode: 'incremental',
            files: ['src/a.ts'],
        });
    });

    it('git이 실패하면 전체로 돌아간다', () => {
        const scope = resolveScope({
            targets,
            head: 'H',
            state: { previous: 'P', survivorFiles: [] },
            deps: makeDeps({
                runGit: () => {
                    throw new Error('bad object');
                },
            }),
        });
        expect(scope.mode).toBe('full');
    });
});
