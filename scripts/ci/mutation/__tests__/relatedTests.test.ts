import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createClosureIndex } from '../../../lib/moduleClosure.mjs';
import {
    createRelatedTestFinder,
    parseVitestList,
    siblingOf,
} from '../relatedTests.mjs';

let root: string;

const write = (rel: string, content: string): void => {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    writeFileSync(path.join(root, rel), content);
};

beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'related-tests-'));
});

afterEach(() => {
    rmSync(root, { recursive: true, force: true });
});

describe('parseVitestList', () => {
    it('절대 경로를 저장소 루트 기준으로 바꾸고 프로젝트 이름을 함께 돌려준다', () => {
        const json = JSON.stringify([
            { file: '/repo/src/a/__tests__/a.test.ts', projectName: 'node' },
            { file: '/repo/src/b/__tests__/b.test.tsx', projectName: 'dom' },
        ]);
        expect(parseVitestList(json, '/repo')).toEqual([
            { file: 'src/a/__tests__/a.test.ts', project: 'node' },
            { file: 'src/b/__tests__/b.test.tsx', project: 'dom' },
        ]);
    });

    it('같은 파일이 여러 프로젝트에 나오면 첫 항목만 남긴다', () => {
        const json = JSON.stringify([
            { file: '/repo/src/x.test.ts', projectName: 'node' },
            { file: '/repo/src/x.test.ts', projectName: 'dom' },
        ]);
        expect(parseVitestList(json, '/repo')).toEqual([
            { file: 'src/x.test.ts', project: 'node' },
        ]);
    });
});

describe('createRelatedTestFinder', () => {
    beforeEach(() => {
        write('src/lib/a.ts', 'export const a = 1;\n');
        write(
            'src/lib/b.ts',
            "import { a } from './a';\nexport const b = a;\n"
        );
        write(
            'src/lib/__tests__/a.test.ts',
            "import { a } from '../a';\nvoid a;\n"
        );
        write(
            'src/lib/__tests__/b.test.ts',
            "import { b } from '../b';\nvoid b;\n"
        );
        write(
            'src/lib/__tests__/other.test.ts',
            "import path from 'node:path';\nvoid path;\n"
        );
    });

    const testFiles = [
        'src/lib/__tests__/a.test.ts',
        'src/lib/__tests__/b.test.ts',
        'src/lib/__tests__/other.test.ts',
    ];

    it('import closure에 대상이 든 테스트를 직접·간접 import 모두 고른다', () => {
        const find = createRelatedTestFinder({ root, testFiles });
        expect(find('src/lib/a.ts')).toEqual({
            tests: [
                'src/lib/__tests__/a.test.ts',
                'src/lib/__tests__/b.test.ts',
            ],
            total: 2,
        });
    });

    it('대상을 불러오지 않는 테스트는 고르지 않는다', () => {
        const find = createRelatedTestFinder({ root, testFiles });
        expect(find('src/lib/b.ts').tests).toEqual([
            'src/lib/__tests__/b.test.ts',
        ]);
    });

    it('어떤 테스트도 불러오지 않는 파일은 빈 목록이다', () => {
        write('src/lib/lonely.ts', 'export const x = 0;\n');
        const find = createRelatedTestFinder({ root, testFiles });
        expect(find('src/lib/lonely.ts')).toEqual({ tests: [], total: 0 });
    });

    it('상한을 넘으면 import 거리가 가까운 테스트부터 남기고 전체 개수를 알린다', () => {
        const find = createRelatedTestFinder({ root, testFiles, limit: 1 });
        expect(find('src/lib/a.ts')).toEqual({
            tests: ['src/lib/__tests__/a.test.ts'],
            total: 2,
        });
    });

    it('상한을 넘으면 거리가 같아도 대상의 짝 테스트를 먼저 남긴다', () => {
        write('src/lib/z.ts', 'export const z = 1;\n');
        write('src/lib/__tests__/aa.test.ts', "import { z } from '../z';\n");
        write('src/lib/__tests__/ab.test.ts', "import { z } from '../z';\n");
        write('src/lib/__tests__/z.test.ts', "import { z } from '../z';\n");
        const find = createRelatedTestFinder({
            root,
            testFiles: [
                'src/lib/__tests__/aa.test.ts',
                'src/lib/__tests__/ab.test.ts',
                'src/lib/__tests__/z.test.ts',
            ],
            limit: 1,
        });
        expect(find('src/lib/z.ts').tests).toEqual([
            'src/lib/__tests__/z.test.ts',
        ]);
    });

    it('상한 안에서는 입력 순서와 상관없이 같은 정렬된 결과를 준다', () => {
        const find = createRelatedTestFinder({
            root,
            testFiles: [...testFiles].reverse(),
        });
        expect(find('src/lib/a.ts').tests).toEqual([
            'src/lib/__tests__/a.test.ts',
            'src/lib/__tests__/b.test.ts',
        ]);
    });

    it('넘겨 준 closure index를 재사용한다', () => {
        const index = createClosureIndex(root);
        const find = createRelatedTestFinder({ root, testFiles, index });
        expect(find('src/lib/a.ts').total).toBe(2);
    });
});

describe('siblingOf', () => {
    it('확장자·.test·레인 접미사를 빼고 이름이 같으면 짝이다', () => {
        expect(siblingOf('src/a/foo.ts', 'src/a/__tests__/foo.test.ts')).toBe(
            true
        );
        expect(
            siblingOf('src/a/Foo.tsx', 'src/a/__tests__/Foo.dom-fast.test.tsx')
        ).toBe(true);
        expect(
            siblingOf('src/a/foo.ts', 'src/a/__tests__/fooBar.test.ts')
        ).toBe(false);
    });
});
