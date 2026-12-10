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
import { parse } from 'yaml';
import {
    buildLedger,
    decide,
    e2eTestInputs,
    findLedger,
    fingerprint,
    fingerprintFiles,
    globToRegExp,
    isIrrelevant,
    parsePathFilters,
    SCHEMA,
} from '../ledger.mjs';

const REPO_ROOT = path.resolve(__dirname, '../../..');
const SCRIPT = path.resolve(__dirname, '../ledger.mjs');
/** git·node 하위 프로세스를 여러 번 띄운다. */
const SPAWN_TEST_TIMEOUT_MS = 30_000;

const realFilters = parsePathFilters(
    readFileSync(path.join(REPO_ROOT, '.github/path-filters.yml'), 'utf8')
);

/** 커밋을 만들 수 있는 임시 git 저장소. */
function tempRepo() {
    // macOS의 tmpdir은 심볼릭 링크라 git·CLI의 경로와 맞추려면 실제 경로를 쓴다.
    const root = realpathSync(mkdtempSync(path.join(tmpdir(), 'ledger-')));
    const git = (...args: string[]): string =>
        execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
    git('init', '-q');
    git('config', 'user.email', 't@t');
    git('config', 'user.name', 't');
    const write = (file: string, content: string): void => {
        mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
        writeFileSync(path.join(root, file), content);
    };
    const commit = (file: string, content: string): string => {
        write(file, content);
        git('add', '-A');
        git('commit', '-q', '-m', file);
        return git('rev-parse', 'HEAD');
    };
    return { root, git, write, commit };
}

describe('ledger', () => {
    describe('parsePathFilters', () => {
        it('실제 path-filters.yml을 YAML 라이브러리와 같게 읽는다(별칭 목록은 펼친다)', () => {
            const text = readFileSync(
                path.join(REPO_ROOT, '.github/path-filters.yml'),
                'utf8'
            );
            const reference = Object.fromEntries(
                Object.entries(parse(text) as Record<string, unknown[]>).map(
                    ([key, value]) => [key, value.flat(Infinity)]
                )
            );
            expect(parsePathFilters(text)).toEqual(reference);
        });

        it('다루지 못하는 형태는 던진다', () => {
            expect(() => parsePathFilters('a:\n    - { b: 1 }\n')).toThrow();
        });
    });

    describe('globToRegExp', () => {
        it.each([
            ['**/*.md', 'README.md', true],
            ['**/*.md', 'docs/a/b.md', true],
            ['docs/**', 'docs/x/y.ts', true],
            ['docs/**', 'src/docs.ts', false],
            ['vitest.setup.*.ts', 'vitest.setup.dom.ts', true],
            ['vitest.setup.*.ts', 'src/vitest.setup.dom.ts', false],
            ['**', '.github/workflows/ci.yml', true],
        ])('%s ~ %s → %s', (glob, file, expected) => {
            expect(globToRegExp(glob).test(file)).toBe(expected);
        });
    });

    describe('isIrrelevant', () => {
        const e2eInputs = {
            files: new Set(['src/__tests__/utils/drizzleSqlCapture.ts']),
            opaque: false,
        };
        const context = { filters: realFilters, e2eInputs };

        describe('static', () => {
            it('문서만 무관하고 skills 문서와 테스트 코드는 관련 있다', () => {
                expect(isIrrelevant('static', 'docs/a.md', context)).toBe(true);
                expect(
                    isIrrelevant('static', 'skills/x/SKILL.md', context)
                ).toBe(false);
                expect(
                    isIrrelevant('static', 'src/a/__tests__/a.test.ts', context)
                ).toBe(false);
            });
        });

        describe('e2e', () => {
            it('단위 테스트 코드는 무관하다', () => {
                expect(
                    isIrrelevant('e2e', 'src/a/__tests__/a.test.ts', context)
                ).toBe(true);
            });

            it('DB 테스트 closure의 파일, 테스트 픽스처(코드 아님), vitest 설정은 관련 있다', () => {
                for (const file of [
                    'src/__tests__/utils/drizzleSqlCapture.ts',
                    'src/a/__tests__/fixtures/rows.json',
                    'vitest.config.ts',
                    'vitest.setup.base.ts',
                    'src/a/b.ts',
                ])
                    expect(isIrrelevant('e2e', file, context)).toBe(false);
            });

            it('closure에 정할 수 없는 입력이 있으면 __tests__ 아래 전부 관련 있다', () => {
                expect(
                    isIrrelevant('e2e', 'src/a/__tests__/a.test.ts', {
                        filters: realFilters,
                        e2eInputs: { files: new Set(), opaque: true },
                    })
                ).toBe(false);
            });
        });
    });

    describe('e2eTestInputs', () => {
        let repo: ReturnType<typeof tempRepo>;
        beforeEach(() => {
            repo = tempRepo();
        });
        afterEach(() => {
            rmSync(repo.root, { recursive: true, force: true });
        });

        it('DB 테스트와 e2e 코드의 closure를 모으고 정할 수 없는 입력을 알린다', () => {
            repo.commit('src/db/__tests__/helper.ts', 'export const h = 1;');
            repo.commit(
                'src/db/__tests__/x.db.test.ts',
                "import { h } from './helper';"
            );
            repo.commit('src/a/__tests__/a.test.ts', '');
            const clean = e2eTestInputs(repo.root);
            expect([...clean.files].sort()).toEqual([
                'src/db/__tests__/helper.ts',
                'src/db/__tests__/x.db.test.ts',
            ]);
            expect(clean.opaque).toBe(false);
            repo.commit(
                'src/db/__tests__/helper.ts',
                "import { readFileSync } from 'node:fs';"
            );
            expect(e2eTestInputs(repo.root).opaque).toBe(true);
        });
    });

    describe('decide', () => {
        let repo: ReturnType<typeof tempRepo>;
        const filters = {
            ci_irrelevant: ['docs/**', '**/*.md'],
            e2e_irrelevant: ['docs/**'],
            skills: ['skills/**'],
        };
        beforeEach(() => {
            repo = tempRepo();
        });
        afterEach(() => {
            rmSync(repo.root, { recursive: true, force: true });
        });

        const run = (
            ledger: object | null,
            head: string,
            base: string,
            gates = ['static'],
            fp = 'fp'
        ) =>
            decide({
                root: repo.root,
                ledger,
                gates,
                head,
                base,
                fingerprint: fp,
                filters,
            });

        describe('바뀐 파일로 정할 때', () => {
            it('통과 뒤 문서만 바뀌었으면 재사용하고, 소스가 바뀌었으면 다시 돈다', () => {
                const base = repo.commit('src/a.ts', '1');
                const verified = repo.commit('src/b.ts', '1');
                const ledger = {
                    schema: SCHEMA,
                    fingerprint: 'fp',
                    gates: { static: { head: verified, base } },
                };
                const docsOnly = repo.commit('docs/x.md', 'x');
                expect(run(ledger, docsOnly, base).static.carry).toBe(true);
                const source = repo.commit('src/c.ts', '1');
                expect(run(ledger, source, base).static.carry).toBe(false);
            });

            it('base만 움직여도 그 변경을 판정한다', () => {
                const base = repo.commit('src/a.ts', '1');
                const ledger = {
                    schema: SCHEMA,
                    fingerprint: 'fp',
                    gates: { static: { head: base, base } },
                };
                const movedBase = repo.commit('src/a.ts', '2');
                expect(run(ledger, base, movedBase).static.carry).toBe(false);
            });

            it('게이트마다 따로 정한다(한쪽은 재사용, 한쪽은 다시)', () => {
                const base = repo.commit('src/a.ts', '1');
                const ledger = {
                    schema: SCHEMA,
                    fingerprint: 'fp',
                    gates: { static: { head: base, base } },
                };
                const docs = repo.commit('docs/x.md', 'x');
                const result = run(ledger, docs, base, ['static', 'e2e']);
                expect(result.static.carry).toBe(true);
                expect(result.e2e.carry).toBe(false);
            });
        });

        describe('기록을 믿을 수 없을 때', () => {
            it('지문이 다르거나 기록이 없거나 커밋을 찾을 수 없으면 재사용하지 않는다', () => {
                const base = repo.commit('src/a.ts', '1');
                const ledger = {
                    schema: SCHEMA,
                    fingerprint: 'fp',
                    gates: { static: { head: base, base } },
                };
                expect(
                    run(ledger, base, base, ['static'], 'other').static.carry
                ).toBe(false);
                expect(run(null, base, base).static.carry).toBe(false);
                const missing = {
                    ...ledger,
                    gates: { static: { head: '0'.repeat(40), base } },
                };
                expect(run(missing, base, base).static.carry).toBe(false);
            });
        });
    });

    describe('buildLedger', () => {
        it('통과는 이번 커밋으로, 재사용은 원래 기록으로 남기고 실패는 남기지 않는다', () => {
            const ledger = buildLedger({
                head: 'h2',
                base: 'b2',
                fingerprint: 'fp',
                outcomes: {
                    static: 'success',
                    e2e: 'skipped',
                    test: 'failure',
                },
                carried: { e2e: { head: 'h1', base: 'b1' } },
            });
            expect(ledger.gates).toEqual({
                static: { head: 'h2', base: 'b2' },
                e2e: { head: 'h1', base: 'b1' },
            });
        });

        it('재사용 기록이 없는데 건너뛴 게이트(경로 필터로 생략)는 남기지 않는다', () => {
            const ledger = buildLedger({
                head: 'h',
                base: 'b',
                fingerprint: 'fp',
                outcomes: { static: 'skipped' },
                carried: {},
            });
            expect(ledger.gates).toEqual({});
        });
    });

    describe('fingerprint', () => {
        let repo: ReturnType<typeof tempRepo>;
        beforeEach(() => {
            repo = tempRepo();
        });
        afterEach(() => {
            rmSync(repo.root, { recursive: true, force: true });
        });

        it('판정 규칙 파일(gate-ledger action 포함)이 바뀌면 바뀐다', () => {
            const files = fingerprintFiles(
                'tool/scripts',
                '.github/workflows/ci.yml'
            );
            expect(files).toContain('.github/actions/gate-ledger/action.yml');
            repo.write('.github/actions/gate-ledger/action.yml', 'v1');
            const before = fingerprint(repo.root, files);
            repo.write('.github/actions/gate-ledger/action.yml', 'v2');
            expect(fingerprint(repo.root, files)).not.toBe(before);
        });
    });

    describe('findLedger', () => {
        let out: string;
        beforeEach(() => {
            out = mkdtempSync(path.join(tmpdir(), 'ledger-find-'));
        });
        afterEach(() => {
            rmSync(out, { recursive: true, force: true });
        });

        const runOf = (id: number, sha: string, pr = 7, repo = 'o/r') => ({
            id,
            head_sha: sha,
            head_repository: { full_name: repo },
            pull_requests: [{ number: pr }],
        });

        /** 가짜 gh: runs 목록을 돌려주고, download는 runId → ledger 내용을 쓴다(없으면 실패). */
        const fakeGh =
            (runs: object[], artifacts: Record<string, string>) =>
            (args: string[]): string => {
                if (args[0] === 'api')
                    return JSON.stringify({ workflow_runs: runs });
                const runId = args[2] ?? '';
                const content = artifacts[runId];
                if (content === undefined) throw new Error('no artifact');
                writeFileSync(path.join(out, 'ledger.json'), content);
                return '';
            };

        const find = (gh: (args: string[]) => string) =>
            findLedger({
                gh,
                repo: 'o/r',
                workflow: 'ci.yml',
                branch: 'b',
                pr: '7',
                artifact: 'static-ledger',
                out,
                currentRun: '99',
            });

        it('이 PR의 가장 최근 실행 ledger를 쓰고, 다른 PR·다른 저장소·지금 실행은 건너뛴다', () => {
            const gh = fakeGh(
                [
                    runOf(99, 'now'),
                    runOf(5, 'other-pr', 8),
                    runOf(4, 'fork', 7, 'x/r'),
                    runOf(3, 'h3'),
                ],
                {
                    '5': JSON.stringify({ head: 'other-pr' }),
                    '4': JSON.stringify({ head: 'fork' }),
                    '3': JSON.stringify({ head: 'h3' }),
                }
            );
            expect(find(gh)).toBe('using run 3 (h3)');
            expect(
                JSON.parse(readFileSync(path.join(out, 'ledger.json'), 'utf8'))
            ).toEqual({ head: 'h3' });
        });

        it('head가 다르거나 깨진 ledger는 비우고 던지지 않는다', () => {
            for (const content of [JSON.stringify({ head: 'other' }), '{']) {
                const gh = fakeGh([runOf(3, 'h3')], { '3': content });
                expect(find(gh)).toContain('ignored');
                expect(
                    readFileSync(path.join(out, 'ledger.json'), 'utf8')
                ).toBe('{}');
            }
        });

        it('실행 목록을 못 읽으면 아무것도 쓰지 않는다', () => {
            const gh = (): string => {
                throw new Error('api down');
            };
            expect(find(gh)).toBe('could not list runs');
        });
    });

    describe('CLI', () => {
        let repo: ReturnType<typeof tempRepo>;
        beforeEach(() => {
            repo = tempRepo();
        });
        afterEach(() => {
            rmSync(repo.root, { recursive: true, force: true });
        });

        const cli = (...args: string[]): string =>
            execFileSync(process.execPath, [SCRIPT, ...args], {
                cwd: repo.root,
                encoding: 'utf8',
                env: { ...process.env, GITHUB_OUTPUT: '' },
            });

        it(
            'record → decide: 문서만 바뀐 push는 앞선 통과를 재사용하고 그 기록을 이어 쓴다',
            { timeout: SPAWN_TEST_TIMEOUT_MS },
            () => {
                repo.write(
                    '.github/path-filters.yml',
                    readFileSync(
                        path.join(REPO_ROOT, '.github/path-filters.yml'),
                        'utf8'
                    )
                );
                repo.write('.github/workflows/ci.yml', 'name: CI');
                const base = repo.commit('src/a.ts', '1');
                const head1 = repo.commit('src/b.ts', '1');
                const tool = path.resolve(REPO_ROOT, 'scripts');
                // ledger 파일은 저장소 밖에 둔다(안에 두면 다음 커밋에 섞여 바뀐 파일로 잡힌다).
                const work = mkdtempSync(path.join(tmpdir(), 'ledger-cli-'));
                const at = (name: string): string => path.join(work, name);
                const common = [
                    '--tool',
                    tool,
                    '--workflow-file',
                    '.github/workflows/ci.yml',
                ];
                cli(
                    'record',
                    '--outcome',
                    'static=success',
                    '--head',
                    head1,
                    '--base',
                    base,
                    ...common,
                    '--carried',
                    'none',
                    '--out',
                    at('l1.json')
                );
                const head2 = repo.commit('docs/x.md', 'x');
                const log = cli(
                    'decide',
                    '--gate',
                    'static',
                    '--ledger',
                    at('l1.json'),
                    '--head',
                    head2,
                    '--base',
                    base,
                    ...common,
                    '--carried-out',
                    at('carried.json')
                );
                expect(log).toContain('ledger static: carry');
                cli(
                    'record',
                    '--outcome',
                    'static=skipped',
                    '--head',
                    head2,
                    '--base',
                    base,
                    ...common,
                    '--carried',
                    at('carried.json'),
                    '--out',
                    at('l2.json')
                );
                const l2 = JSON.parse(readFileSync(at('l2.json'), 'utf8'));
                expect(l2.gates.static.head).toBe(head1);
                rmSync(work, { recursive: true, force: true });
            }
        );

        it('알 수 없는 명령은 사용법을 알리고 실패한다', () => {
            expect(() => cli('nope')).toThrow();
        });
    });
});
