import { execFileSync } from 'node:child_process';
import {
    mkdirSync,
    mkdtempSync,
    readFileSync,
    realpathSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
    computeKeys,
    emptyManifest,
    fileVerdicts,
    parseArgs,
    plan,
    prune,
    readManifest,
    record,
    shardCount,
    testFilesFromList,
} from '../test-verdicts.mjs';

const SCRIPT = path.resolve(__dirname, '../test-verdicts.mjs');
/** 하위 프로세스로 CLI를 돌린다(Node 기동 비용이 있어 기본 5초보다 여유를 둔다). */
const SPAWN_TEST_TIMEOUT_MS = 30_000;

let root: string;

const write = (rel: string, content: string): void => {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    writeFileSync(path.join(root, rel), content);
};

const keysOf = (tests: string[]) =>
    computeKeys(root, tests, { nodeVersion: 'v24.0.0', tool: 'tool-v1' });

const keyOf = (test: string): string | null => {
    const verdict = keysOf([test]).get(test);
    return verdict && 'key' in verdict ? verdict.key : null;
};

beforeEach(() => {
    // macOS의 tmpdir은 심볼릭 링크(/var → /private/var)라 CLI의 cwd와 맞추려면 실제 경로를 쓴다.
    root = realpathSync(mkdtempSync(path.join(tmpdir(), 'test-verdicts-')));
    write('package.json', '{}');
    write('yarn.lock', 'lock-1');
    write('vitest.config.ts', 'config');
    write('vitest.setup.base.ts', "import './src/setupHelper';");
    write('src/setupHelper.ts', 'export {};');
    write('src/shared/test-utils/nextIntlTestConfig.ts', '');
    write('src/__tests__/server-only-stub.ts', '');
    write('src/lib/a.ts', "import { b } from './b';");
    write('src/lib/b.ts', 'export const b = 1;');
    write('src/lib/other.ts', 'export const other = 1;');
    write('src/lib/__tests__/a.test.ts', "import { a } from '../a';");
});

afterEach(() => {
    rmSync(root, { recursive: true, force: true });
});

describe('computeKeys', () => {
    it('closure 안의 파일이 바뀌면 키가 바뀌고, 밖의 파일은 키를 바꾸지 않는다', () => {
        const before = keyOf('src/lib/__tests__/a.test.ts');
        write('src/lib/other.ts', 'export const other = 2;');
        expect(keyOf('src/lib/__tests__/a.test.ts')).toBe(before);
        write('src/lib/b.ts', 'export const b = 2;');
        expect(keyOf('src/lib/__tests__/a.test.ts')).not.toBe(before);
    });

    it('전역 입력(lockfile, 셋업 closure, Node 버전)이 바뀌면 키가 바뀐다', () => {
        const before = keyOf('src/lib/__tests__/a.test.ts');
        write('src/setupHelper.ts', 'export const changed = 1;');
        const afterSetup = keyOf('src/lib/__tests__/a.test.ts');
        expect(afterSetup).not.toBe(before);
        write('yarn.lock', 'lock-2');
        expect(keyOf('src/lib/__tests__/a.test.ts')).not.toBe(afterSetup);
        const test = 'src/lib/__tests__/a.test.ts';
        const v25 = computeKeys(root, [test], {
            nodeVersion: 'v25.0.0',
            tool: 'tool-v1',
        }).get(test);
        expect(v25 && 'key' in v25 ? v25.key : null).not.toBe(
            keyOf('src/lib/__tests__/a.test.ts')
        );
    });

    it('해석되지 않던 지정자가 파일로 생기면 키가 바뀐다', () => {
        write('src/lib/b.ts', "export const b = 1;\n// require('./maybe')");
        const before = keyOf('src/lib/__tests__/a.test.ts');
        write('src/lib/maybe.ts', '');
        expect(keyOf('src/lib/__tests__/a.test.ts')).not.toBe(before);
    });

    it('스냅샷 파일도 키에 들어간다', () => {
        const before = keyOf('src/lib/__tests__/a.test.ts');
        write('src/lib/__tests__/__snapshots__/a.test.ts.snap', 'snap');
        expect(keyOf('src/lib/__tests__/a.test.ts')).not.toBe(before);
    });

    it('파일시스템을 읽는 closure, 가드 경로, DB 테스트는 키가 없다', () => {
        write('src/lib/b.ts', "import { readFileSync } from 'node:fs';");
        write('src/__tests__/guards/x.test.ts', '');
        write('src/lib/__tests__/y.db.test.ts', '');
        const keys = keysOf([
            'src/lib/__tests__/a.test.ts',
            'src/__tests__/guards/x.test.ts',
            'src/lib/__tests__/y.db.test.ts',
        ]);
        for (const verdict of keys.values())
            expect('key' in verdict).toBe(false);
    });

    it('셋업 closure가 파일시스템을 읽으면 모든 테스트를 캐시하지 않는다', () => {
        write('src/setupHelper.ts', "import fs from 'fs';");
        expect(keyOf('src/lib/__tests__/a.test.ts')).toBeNull();
    });
});

describe('plan', () => {
    const keys = new Map<string, { key: string } | { reasons: string[] }>([
        ['a.test.ts', { key: 'ka' }],
        ['b.test.ts', { key: 'kb' }],
        ['c.test.ts', { reasons: ['fs'] }],
    ]);
    const testFiles = ['a.test.ts', 'b.test.ts', 'c.test.ts'];

    it('통과 기록이 있는 키만 빼고, 키 없는 테스트는 항상 돌린다', () => {
        const manifest = {
            ...emptyManifest(),
            entries: { ka: { file: 'a.test.ts', at: '2026-12-10T00:00:00Z' } },
        };
        const result = plan({ testFiles, keys, manifest, disabled: false });
        expect(result.run).toEqual(['b.test.ts', 'c.test.ts']);
        expect(result.summary).toMatchObject({
            cached: 1,
            uncacheable: 1,
            run: 2,
            shards: 1,
        });
    });

    it('끄면 전부 돌린다', () => {
        const manifest = {
            ...emptyManifest(),
            entries: { ka: { file: 'a.test.ts', at: '2026-12-10T00:00:00Z' } },
        };
        expect(
            plan({ testFiles, keys, manifest, disabled: true }).run
        ).toHaveLength(3);
    });
});

describe('shardCount', () => {
    it('돌릴 파일이 없으면 0, 400개마다 하나, 최대 4', () => {
        expect(shardCount(0)).toBe(0);
        expect(shardCount(1)).toBe(1);
        expect(shardCount(401)).toBe(2);
        expect(shardCount(5000)).toBe(4);
    });
});

describe('fileVerdicts / record', () => {
    const report = {
        testResults: [
            {
                name: '/r/p.test.ts',
                status: 'passed',
                assertionResults: [{ status: 'passed' }, { status: 'skipped' }],
            },
            {
                name: '/r/f.test.ts',
                status: 'failed',
                assertionResults: [{ status: 'passed' }, { status: 'failed' }],
            },
            {
                name: '/r/s.test.ts',
                status: 'passed',
                assertionResults: [{ status: 'skipped' }],
            },
            { name: '/r/e.test.ts', status: 'failed', assertionResults: [] },
        ],
    };

    it('전부 건너뛴 파일은 통과로 치지 않고, 테스트 없이 실패한 파일은 실패다', () => {
        expect(Object.fromEntries(fileVerdicts('/r', report))).toEqual({
            'p.test.ts': 'pass',
            'f.test.ts': 'fail',
            's.test.ts': 'skip',
            'e.test.ts': 'fail',
        });
    });

    it('통과는 기록하고 실패는 기존 통과 기록을 지운다', () => {
        const manifest = {
            ...emptyManifest(),
            entries: { kf: { file: 'f.test.ts', at: '2026-12-01T00:00:00Z' } },
        };
        const next = record({
            manifest,
            keys: { 'p.test.ts': 'kp', 'f.test.ts': 'kf', 's.test.ts': 'ks' },
            verdicts: fileVerdicts('/r', report),
            now: '2026-12-10T00:00:00Z',
        });
        expect(Object.keys(next.entries)).toEqual(['kp']);
    });

    it('기한이 지난 항목을 버린다', () => {
        const manifest = {
            ...emptyManifest(),
            entries: {
                old: { file: 'o.test.ts', at: '2026-11-01T00:00:00Z' },
                recent: { file: 'r.test.ts', at: '2026-12-09T00:00:00Z' },
            },
        };
        expect(
            Object.keys(prune(manifest, '2026-12-10T00:00:00Z').entries)
        ).toEqual(['recent']);
    });
});

describe('경계 입력', () => {
    it('dom-fast 레인 테스트는 키가 없다(파일끼리 환경을 나눠 쓴다)', () => {
        write(
            'src/lib/__tests__/c.dom-fast.test.tsx',
            "import { a } from '../a';"
        );
        expect(keyOf('src/lib/__tests__/c.dom-fast.test.tsx')).toBeNull();
    });

    it('셋업 closure의 해석 실패 지정자가 파일로 생기면 모든 키가 바뀐다', () => {
        write('src/setupHelper.ts', "// import './later'");
        const before = keyOf('src/lib/__tests__/a.test.ts');
        write('src/later.ts', '');
        expect(keyOf('src/lib/__tests__/a.test.ts')).not.toBe(before);
    });

    it('.yarn/patches의 패치가 바뀌면 키가 바뀐다', () => {
        write('.yarn/patches/x.patch', 'p1');
        const before = keyOf('src/lib/__tests__/a.test.ts');
        write('.yarn/patches/x.patch', 'p2');
        expect(keyOf('src/lib/__tests__/a.test.ts')).not.toBe(before);
    });

    it('vitest list의 절대 경로를 저장소 기준으로 바꾸고 중복을 없앤다', () => {
        expect(
            testFilesFromList('/r', [
                { file: '/r/src/b.test.ts' },
                { file: '/r/src/a.test.ts' },
                { file: '/r/src/a.test.ts' },
            ])
        ).toEqual(['src/a.test.ts', 'src/b.test.ts']);
    });

    it('manifest가 없거나 깨졌거나 스키마가 다르면 빈 것으로 읽는다', () => {
        write('bad.json', '{');
        write('old.json', JSON.stringify({ schema: 0, entries: { k: {} } }));
        for (const file of ['missing.json', 'bad.json', 'old.json'])
            expect(readManifest(path.join(root, file)).entries).toEqual({});
    });

    it('키가 없는 파일의 실패는 manifest를 바꾸지 않는다', () => {
        const manifest = {
            ...emptyManifest(),
            entries: { k: { file: 'a.test.ts', at: '2026-12-10T00:00:00Z' } },
        };
        const next = record({
            manifest,
            keys: { 'b.test.ts': null },
            verdicts: new Map([['b.test.ts', 'fail']]),
            now: '2026-12-10T00:00:00Z',
        });
        expect(next.entries).toEqual(manifest.entries);
    });

    it('parseArgs는 값 있는 옵션, 값 없는 플래그, 위치 인자를 나눈다', () => {
        expect(
            parseArgs(['plan', '--tests', 'l.json', '--disabled', '--out', 'o'])
        ).toEqual({ _: ['plan'], tests: 'l.json', disabled: true, out: 'o' });
    });
});

describe('CLI', () => {
    const cli = (...args: string[]): string =>
        execFileSync(process.execPath, [SCRIPT, ...args], {
            cwd: root,
            encoding: 'utf8',
        });

    it(
        'plan → record → plan: 통과한 파일은 다음 계획에서 빠지고, --disabled·--fresh는 각자 뜻대로 돈다',
        { timeout: SPAWN_TEST_TIMEOUT_MS },
        () => {
            const testPath = path.join(root, 'src/lib/__tests__/a.test.ts');
            write('list.json', JSON.stringify([{ file: testPath }]));
            cli(
                'plan',
                '--tests',
                'list.json',
                '--manifest',
                'm.json',
                '--out',
                'p0'
            );
            expect(readFileSync(path.join(root, 'p0/run.txt'), 'utf8')).toBe(
                'src/lib/__tests__/a.test.ts'
            );
            write(
                'reports/r.json',
                JSON.stringify({
                    testResults: [
                        {
                            name: testPath,
                            status: 'passed',
                            assertionResults: [{ status: 'passed' }],
                        },
                    ],
                })
            );
            cli(
                'record',
                '--keys',
                'p0/keys.json',
                '--manifest',
                'm.json',
                '--reports',
                'reports',
                '--out',
                'm.json'
            );
            cli(
                'plan',
                '--tests',
                'list.json',
                '--manifest',
                'm.json',
                '--out',
                'p1'
            );
            expect(readFileSync(path.join(root, 'p1/run.txt'), 'utf8')).toBe(
                ''
            );
            cli(
                'plan',
                '--tests',
                'list.json',
                '--manifest',
                'm.json',
                '--out',
                'p2',
                '--disabled'
            );
            expect(readFileSync(path.join(root, 'p2/run.txt'), 'utf8')).toBe(
                'src/lib/__tests__/a.test.ts'
            );
            write('reports/r.json', JSON.stringify({ testResults: [] }));
            cli(
                'record',
                '--keys',
                'p0/keys.json',
                '--manifest',
                'm.json',
                '--reports',
                'reports',
                '--out',
                'fresh.json',
                '--fresh'
            );
            expect(readManifest(path.join(root, 'fresh.json')).entries).toEqual(
                {}
            );
        }
    );
});
