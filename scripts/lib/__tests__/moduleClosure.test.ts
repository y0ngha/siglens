import {
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
    createClosureIndex,
    createResolver,
    extractSpecifiers,
    hasOpaqueLoad,
    scanSource,
    TEST_ALIASES,
} from '../moduleClosure.mjs';

let root: string;

const write = (rel: string, content: string): void => {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    writeFileSync(path.join(root, rel), content);
};

beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'module-closure-'));
});

afterEach(() => {
    rmSync(root, { recursive: true, force: true });
});

describe('extractSpecifiers', () => {
    it('여러 줄 import, 재노출, 부수효과·동적 import, require, vi.mock을 모두 뽑는다', () => {
        const source = [
            "import {\n    a,\n    type B,\n} from './a';",
            "import type { C } from '@/c';",
            "export * from './d';",
            "import './side';",
            "const e = await import('./e');",
            "const f = require('./f');",
            "vi.mock('@/g', async importOriginal => ({}));",
            "const url = new URL('./font.ttf', import.meta.url);",
            'const h = import(`./h`);',
        ].join('\n');
        expect(extractSpecifiers(source)).toEqual([
            './a',
            './d',
            './e',
            './f',
            './font.ttf',
            './h',
            './side',
            '@/c',
            '@/g',
        ]);
    });
});

describe('extractSpecifiers — 놓치기 쉬운 형태', () => {
    it('import 목록 안 주석의 따옴표에 끊기지 않는다', () => {
        expect(
            extractSpecifiers(
                "import {\n    a, // it's fine\n    b,\n} from './ab';"
            )
        ).toEqual(['./ab']);
    });

    it('타입 인자가 붙은 vi.importActual도 뽑는다', () => {
        expect(
            extractSpecifiers(
                "const m = await vi.importActual<Record<string, unknown>>('@/x/y');"
            )
        ).toEqual(['@/x/y']);
    });

    it('import() 인자 앞 주석을 건너뛴다', () => {
        expect(
            extractSpecifiers(
                'const m = import(/* webpackChunkName: "x" */ \'./x\');'
            )
        ).toEqual(['./x']);
    });
});

describe('hasOpaqueLoad', () => {
    it('리터럴이 아닌 인자만 경로를 정할 수 없는 로드로 본다', () => {
        expect(hasOpaqueLoad("import('./x')")).toBe(false);
        expect(hasOpaqueLoad("import(/* c */ './x')")).toBe(false);
        expect(hasOpaqueLoad('import(name)')).toBe(true);
        expect(hasOpaqueLoad('import(/* @vite-ignore */ name)')).toBe(true);
        expect(hasOpaqueLoad('require(path)')).toBe(true);
    });
});

describe('createResolver', () => {
    it('@/·@e2e/·상대경로를 확장자와 index까지 찾아 해석하고, 외부 패키지는 undefined다', () => {
        write('src/shared/x.ts', '');
        write('src/shared/dir/index.tsx', '');
        write('e2e/fixtures/bars.json', '{}');
        const resolve = createResolver(root);
        expect(resolve('@/shared/x', 'src/a.ts')).toBe('src/shared/x.ts');
        expect(resolve('./dir', 'src/shared/y.ts')).toBe(
            'src/shared/dir/index.tsx'
        );
        expect(resolve('@e2e/fixtures/bars.json', 'src/a.ts')).toBe(
            'e2e/fixtures/bars.json'
        );
        expect(resolve('react', 'src/a.ts')).toBeUndefined();
        expect(resolve('./missing', 'src/a.ts')).toBeNull();
    });

    it('테스트 alias는 저장소 파일로 바꾼다', () => {
        const resolve = createResolver(root);
        expect(resolve('server-only', 'src/a.ts')).toBe(
            TEST_ALIASES['server-only']
        );
    });
});

describe('scanSource', () => {
    it('해석 실패는 사유가 아니라 표식이다', () => {
        const result = scanSource(
            'src/a.ts',
            "// require('./Fake*')\nimport { b } from './b';",
            createResolver(root),
            root
        );
        expect(result.reasons).toEqual([]);
        expect(result.unresolved).toEqual(['./Fake*', './b']);
    });

    it('템플릿 import는 고정 접두사 디렉터리의 맞는 파일로 펼친다', () => {
        write('messages/ko.json', '{}');
        write('messages/en.json', '{}');
        write('messages/README.md', '');
        const result = scanSource(
            'src/i18n/request.ts',
            'const m = await import(`../../messages/${locale}.json`);',
            createResolver(root),
            root
        );
        expect(result.deps).toEqual(['messages/en.json', 'messages/ko.json']);
        expect(result.reasons).toEqual([]);
    });

    it('확장자 없는 템플릿 import는 정할 수 없는 것으로 본다', () => {
        write('src/locales/ko/index.ts', '');
        const result = scanSource(
            'src/i18n.ts',
            'const m = await import(`./locales/${locale}`);',
            createResolver(root),
            root
        );
        expect(result.reasons).toHaveLength(1);
    });

    it('경로를 정할 수 없는 동적 import와 파일시스템 사용은 사유로 남긴다', () => {
        const result = scanSource(
            'src/a.ts',
            "import { readFileSync } from 'node:fs';\nconst m = await import(name);",
            createResolver(root),
            root
        );
        expect(result.reasons).toHaveLength(2);
    });
});

describe('createClosureIndex', () => {
    it('순환이 있어도 닿는 파일을 한 번씩 모은다', () => {
        write('src/a.ts', "import './b';");
        write('src/b.ts', "import './a'; import './c.json';");
        write('src/c.json', '{}');
        write('src/unrelated.ts', '');
        const { closure } = createClosureIndex(root);
        expect(closure('src/a.ts').files).toEqual([
            'src/a.ts',
            'src/b.ts',
            'src/c.json',
        ]);
    });

    it('closure 안 어느 파일의 사유든 시작 파일의 사유가 된다', () => {
        write('src/a.ts', "import './b';");
        write('src/b.ts', "import { readFileSync } from 'fs';");
        expect(
            createClosureIndex(root).closure('src/a.ts').reasons
        ).toHaveLength(1);
    });
});

describe('TEST_ALIASES', () => {
    it('vitest.config.ts의 저장소 파일 alias와 같다', () => {
        const config = readFileSync(
            path.resolve(__dirname, '../../../vitest.config.ts'),
            'utf8'
        );
        for (const [specifier, target] of Object.entries(TEST_ALIASES)) {
            expect(config).toContain(`'${specifier}': path.resolve(`);
            expect(config).toContain(`'${target}'`);
        }
    });
});
