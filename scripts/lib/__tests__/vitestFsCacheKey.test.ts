import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
    CACHE_KEY_BAILOUT,
    createFsModuleCacheKeyPlugin,
    toRepoModulePath,
} from '../vitestFsCacheKey.mjs';

type KeyGenerator = (context: {
    id: string;
    sourceCode: string;
}) => string | false | undefined;

let root: string;

const write = (rel: string, content: string): void => {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    writeFileSync(path.join(root, rel), content);
};

/** 플러그인이 vitest에 등록하는 키 생성기를 꺼낸다. */
const keyGenerator = (): KeyGenerator => {
    let captured: KeyGenerator | undefined;
    createFsModuleCacheKeyPlugin({ root }).configureVitest({
        defineCacheKeyGenerator: (callback: KeyGenerator) => {
            captured = callback;
        },
    });
    if (!captured) throw new Error('key generator not registered');
    return captured;
};

beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'fs-cache-key-'));
    write('node_modules/.yarn-state.yml', 'install-1');
});

afterEach(() => {
    rmSync(root, { recursive: true, force: true });
});

describe('createFsModuleCacheKeyPlugin', () => {
    it('import하는 쪽 소스가 같아도 import되는 파일이 옮겨지면 키가 바뀐다', () => {
        const importer = path.join(root, 'src/a.ts');
        const source = "import { x } from './x';";
        write('src/x.ts', '');
        const before = keyGenerator()({ id: importer, sourceCode: source });
        rmSync(path.join(root, 'src/x.ts'));
        write('src/x/index.ts', '');
        const after = keyGenerator()({ id: importer, sourceCode: source });
        expect(before).not.toBe(after);
    });

    it('설치 상태가 바뀌면 node_modules 모듈의 키도 바뀐다', () => {
        const id = path.join(root, 'node_modules/react/index.js');
        const before = keyGenerator()({ id, sourceCode: '' });
        write('node_modules/.yarn-state.yml', 'install-2');
        expect(keyGenerator()({ id, sourceCode: '' })).not.toBe(before);
    });

    it('경로를 정할 수 없는 동적 import가 있는 저장소 모듈은 캐시하지 않는다', () => {
        expect(
            keyGenerator()({
                id: path.join(root, 'src/a.ts'),
                sourceCode: 'const m = await import(name);',
            })
        ).toBe(CACHE_KEY_BAILOUT);
    });

    it('설치 지문을 읽지 못하면 캐시하지 않는다', () => {
        rmSync(path.join(root, 'node_modules/.yarn-state.yml'));
        expect(
            keyGenerator()({ id: path.join(root, 'src/a.ts'), sourceCode: '' })
        ).toBe(CACHE_KEY_BAILOUT);
    });
});

describe('toRepoModulePath', () => {
    it('저장소 소스만 경로로 바꾸고 가상 모듈·node_modules·저장소 밖은 null이다', () => {
        expect(toRepoModulePath('/repo/src/a.ts?v=1', '/repo')).toBe(
            'src/a.ts'
        );
        expect(toRepoModulePath('\0virtual', '/repo')).toBeNull();
        expect(
            toRepoModulePath('/repo/node_modules/x/i.js', '/repo')
        ).toBeNull();
        expect(toRepoModulePath('/elsewhere/a.ts', '/repo')).toBeNull();
    });
});
