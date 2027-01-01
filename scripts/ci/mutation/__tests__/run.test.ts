import { EventEmitter } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    collectChangedRanges,
    DEFAULT_MAX_FILES,
    domForksFiles,
    FLUSH_MS,
    flushOutput,
    OUTPUT_DRAIN_MS,
    parseArgs,
    renderDryRun,
    runNode,
    runReview,
    strykerFailure,
} from '../run.mjs';

describe('parseArgs', () => {
    it('--base만 있으면 작업 트리와 비교하고 기본값을 채운다', () => {
        expect(parseArgs(['--base', 'origin/master'])).toEqual({
            base: 'origin/master',
            head: 'WORKTREE',
            stateFile: undefined,
            outDir: 'reports/mutation',
            maxFiles: DEFAULT_MAX_FILES,
            concurrency: undefined,
            dryRun: false,
        });
        expect(DEFAULT_MAX_FILES).toBe(30);
    });

    it('모든 옵션을 읽는다', () => {
        expect(
            parseArgs([
                '--base',
                'b',
                '--head',
                'h',
                '--state-file',
                's.json',
                '--out-dir',
                'out',
                '--max-files',
                '10',
                '--concurrency',
                '2',
                '--dry-run',
            ])
        ).toEqual({
            base: 'b',
            head: 'h',
            stateFile: 's.json',
            outDir: 'out',
            maxFiles: 10,
            concurrency: 2,
            dryRun: true,
        });
    });

    it('--base가 없으면 던진다', () => {
        expect(() => parseArgs(['--head', 'h'])).toThrow('--base가 필요하다');
    });

    it('값이 빠졌거나 옵션처럼 보이는 값이면 던진다', () => {
        expect(() => parseArgs(['--base'])).toThrow('--base에 값이 필요하다');
        expect(() => parseArgs(['--base', '--dry-run'])).toThrow(
            '--base에 값이 필요하다'
        );
    });

    it.each(['0', '-1', '1.5', 'x'])(
        '--max-files %s는 1 이상의 정수가 아니라 던진다',
        value => {
            expect(() =>
                parseArgs(['--base', 'b', '--max-files', value])
            ).toThrow('1 이상의 정수');
        }
    );

    it('알 수 없는 인자는 던진다', () => {
        expect(() => parseArgs(['--base', 'b', '--nope'])).toThrow(
            '알 수 없는 인자'
        );
    });
});

describe('collectChangedRanges', () => {
    const diffOf = (...files: string[]): string =>
        files
            .map(f => `diff --git a/${f} b/${f}\n+++ b/${f}\n@@ -1 +2,2 @@`)
            .join('\n');

    it('head가 커밋이면 base와 head 두 refs를 비교한다', () => {
        let received: string[] = [];
        collectChangedRanges({ base: 'B', head: 'H' }, args => {
            received = args;
            return '';
        });
        expect(received).toEqual([
            'diff',
            '-U0',
            '--no-renames',
            '--diff-filter=ACMR',
            'B',
            'H',
            '--',
            'src',
        ]);
    });

    it('WORKTREE이면 base와 작업 트리만 비교한다', () => {
        let received: string[] = [];
        collectChangedRanges({ base: 'B', head: 'WORKTREE' }, args => {
            received = args;
            return '';
        });
        expect(received).toEqual([
            'diff',
            '-U0',
            '--no-renames',
            '--diff-filter=ACMR',
            'B',
            '--',
            'src',
        ]);
    });

    it('테스트와 타입 선언 같은 대상이 아닌 파일은 거른다', () => {
        const ranges = collectChangedRanges({ base: 'B', head: 'H' }, () =>
            diffOf(
                'src/shared/lib/a.ts',
                'src/shared/lib/__tests__/a.test.ts',
                'src/types.d.ts',
                'src/widgets/W.tsx'
            )
        );
        expect([...ranges.keys()]).toEqual([
            'src/shared/lib/a.ts',
            'src/widgets/W.tsx',
        ]);
    });
});

describe('renderDryRun', () => {
    it('올라갈 줄 코멘트와 요약 본문을 payload와 함께 돌려준다', () => {
        const payload = {
            survivors: [
                {
                    file: 'src/a.ts',
                    line: 5,
                    mutatorName: 'EqualityOperator',
                    replacement: 'a <= b',
                    original: 'a < b',
                    fingerprint: 'fp1',
                    sameLine: [],
                },
            ],
            counts: null,
            extras: { durationSec: 1, skippedReason: 'no-targets' },
        };
        const rendered = renderDryRun(payload);
        expect(rendered.comments).toHaveLength(1);
        expect(rendered.comments[0]).toMatchObject({
            path: 'src/a.ts',
            line: 5,
        });
        expect(rendered.comments[0].body).toContain('a <= b');
        expect(rendered.summary).toContain('mutation-review-summary');
        expect(rendered.payload).toBe(payload);
    });
});

describe('runNode', () => {
    const collect = () => {
        const written: string[] = [];
        return {
            sink: Object.assign(new EventEmitter(), {
                write: (chunk: string) => written.push(chunk),
            }),
            text: () => written.join(''),
        };
    };

    it('종료 코드와 stdout, stderr를 돌려주고 콘솔에도 그대로 흘린다', async () => {
        const out = collect();
        const err = collect();
        const result = await runNode(
            [
                '-e',
                "process.stdout.write('표준 ' + process.env.MUTATION_TEST); process.stderr.write('오류'); process.exitCode = 3;",
            ],
            { MUTATION_TEST: '값' },
            { sinks: { stdout: out.sink, stderr: err.sink } }
        );
        expect(result).toEqual({ code: 3, output: '표준 값\n오류' });
        expect(out.text()).toBe('표준 값');
        expect(err.text()).toBe('오류');
    });

    it('신호로 끝나면 128에 신호 번호를 더한 코드다', async () => {
        const { sink } = collect();
        const { code } = await runNode(
            [
                '-e',
                "process.kill(process.pid, 'SIGKILL'); setInterval(() => {}, 1000);",
            ],
            {},
            { sinks: { stdout: sink, stderr: sink } }
        );
        expect(code).toBe(137);
    });

    const fakeChild = () =>
        Object.assign(new EventEmitter(), {
            stdout: new PassThrough(),
            stderr: new PassThrough(),
            kill: vi.fn(),
        });

    it('청크 경계에서 갈린 여러 바이트 글자를 온전히 모으고 흘린다', async () => {
        const out = collect();
        const child = fakeChild();
        const running = runNode(
            [],
            {},
            {
                sinks: { stdout: out.sink, stderr: collect().sink },
                spawnChild: () => child,
            }
        );
        const bytes = Buffer.from('가나');
        child.stdout.write(bytes.subarray(0, 4));
        child.stdout.end(bytes.subarray(4));
        child.stdout.once('end', () => {
            child.emit('exit', 0, null);
            child.emit('close', 0, null);
        });
        expect(await running).toEqual({ code: 0, output: '가나\n' });
        expect(out.text()).toBe('가나');
    });

    it('콘솔이 닫혀도(EPIPE) 그만 쓰기만 하고 종료 코드와 전체 출력을 돌려준다', async () => {
        const write = vi.fn(() => {
            sink.emit('error', new Error('write EPIPE'));
        });
        const sink = Object.assign(new EventEmitter(), { write });
        const child = fakeChild();
        const running = runNode(
            [],
            {},
            {
                sinks: { stdout: sink, stderr: collect().sink },
                spawnChild: () => child,
            }
        );
        child.stdout.write('첫 줄,');
        child.stdout.end('끝 줄');
        child.stdout.once('end', () => {
            child.emit('exit', 1, null);
            child.emit('close', 1, null);
        });
        expect(await running).toEqual({ code: 1, output: '첫 줄,끝 줄\n' });
        expect(write).toHaveBeenCalledTimes(1);
    });

    it('spawn 실패는 스트림이 없어도 원래 오류로 거부한다', async () => {
        const child = new EventEmitter();
        const { sink } = collect();
        const running = runNode(
            [],
            {},
            {
                sinks: { stdout: sink, stderr: sink },
                spawnChild: () => child,
            }
        );
        child.emit('error', new Error('spawn EMFILE'));
        await expect(running).rejects.toThrow('spawn EMFILE');
    });

    describe('자식이 끝났는데 파이프가 닫히지 않을 때', () => {
        beforeEach(() => {
            vi.useFakeTimers();
        });

        afterEach(() => {
            vi.useRealTimers();
        });

        it('상한까지만 기다리고 그때까지의 출력을 돌려준다', async () => {
            const child = fakeChild();
            const { sink } = collect();
            const settled = vi.fn();
            const running = runNode(
                [],
                {},
                {
                    sinks: { stdout: sink, stderr: sink },
                    spawnChild: () => child,
                }
            ).then(result => {
                settled();
                return result;
            });
            child.stdout.write('마지막 줄');
            child.emit('exit', 1, null);
            await vi.advanceTimersByTimeAsync(OUTPUT_DRAIN_MS - 1);
            expect(settled).not.toHaveBeenCalled();
            await vi.advanceTimersByTimeAsync(1);
            expect(settled).toHaveBeenCalledTimes(1);
            expect(await running).toEqual({ code: 1, output: '마지막 줄\n' });
        });
    });
});

describe('flushOutput', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('두 출력이 모두 비워진 뒤에 끝난다', async () => {
        const callbacks: (() => void)[] = [];
        const sink = Object.assign(new EventEmitter(), {
            write: (_chunk: string, done: () => void) => callbacks.push(done),
        });
        const settled = vi.fn();
        const flushing = flushOutput([sink, sink]).then(settled);
        expect(callbacks).toHaveLength(2);
        callbacks[0]();
        await vi.advanceTimersByTimeAsync(0);
        expect(settled).not.toHaveBeenCalled();
        callbacks[1]();
        await flushing;
        expect(settled).toHaveBeenCalledTimes(1);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('이미 닫힌 출력의 쓰기 오류로 죽지 않는다', async () => {
        const sink = Object.assign(new EventEmitter(), {
            write: (_chunk: string, done: () => void) => {
                sink.emit('error', new Error('write EPIPE'));
                done();
            },
        });
        await expect(flushOutput([sink])).resolves.toBeUndefined();
    });

    it('비워지지 않는 출력은 상한까지만 기다린다', async () => {
        const settled = vi.fn();
        const sink = Object.assign(new EventEmitter(), { write: () => true });
        void flushOutput([sink]).then(settled);
        await vi.advanceTimersByTimeAsync(FLUSH_MS - 1);
        expect(settled).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);
        expect(settled).toHaveBeenCalledTimes(1);
    });
});

describe('runReview', () => {
    let outDir: string;

    beforeEach(() => {
        outDir = mkdtempSync(path.join(tmpdir(), 'mutation-run-'));
    });

    afterEach(() => {
        rmSync(outDir, { recursive: true, force: true });
        vi.restoreAllMocks();
    });

    /** 대상 2개, 가드 2개로 돌리고 Stryker는 초기 실행 실패로 끝난 것으로 둔다. */
    const runWithFailedInitialRun = async () => {
        const log = vi.spyOn(console, 'log').mockImplementation(() => {});
        const targets = ['src/shared/config/time.ts', 'src/shared/lib/cn.ts'];
        const payload = await runReview(
            parseArgs(['--base', 'B', '--head', 'H', '--out-dir', outDir]),
            {
                runGit: () =>
                    targets
                        .map(
                            f =>
                                `diff --git a/${f} b/${f}\n+++ b/${f}\n@@ -1 +1,2 @@`
                        )
                        .join('\n'),
                list: () => [
                    {
                        file: 'src/__tests__/guards/codeRules.test.ts',
                        project: 'node',
                    },
                    {
                        file: 'src/__tests__/guards/importCycles.test.ts',
                        project: 'node',
                    },
                    {
                        file: 'src/shared/config/__tests__/time.test.ts',
                        project: 'node',
                    },
                    {
                        file: 'src/shared/lib/__tests__/cn.test.ts',
                        project: 'dom-forks',
                    },
                ],
                stryker: async () => ({
                    code: 1,
                    output: '19:40:32 (1) ERROR DryRunExecutor One or more tests failed in the initial test run:\n\ta > b\n\t\tboom\n',
                }),
            }
        );
        return {
            payload,
            lines: log.mock.calls.map(([line]) => String(line)),
        };
    };

    it('초기 실행에서 실패한 테스트 이름을 payload에 싣는다', async () => {
        const { payload } = await runWithFailedInitialRun();
        expect(payload.extras).toMatchObject({
            error: 'stryker exit 1',
            failedTests: ['a > b'],
        });
        expect(payload.counts).toBeNull();
    });

    it('대상이 여럿이어도 뺀 가드 수를 한 번만 알린다', async () => {
        const { lines } = await runWithFailedInitialRun();
        expect(lines[0]).toBe(
            'mutation review full: 대상 2개, 테스트 2개, 테스트 없음 0개'
        );
        expect(lines.filter(line => line.includes('가드'))).toEqual([
            '저장소 가드 테스트 2개는 후보에서 뺐다(실제 작업 트리를 검사해 sandbox에서는 맞지 않는다).',
        ]);
    });
});

describe('strykerFailure', () => {
    it('초기 테스트 실행이 실패했으면 테스트 이름을 함께 싣는다', () => {
        expect(
            strykerFailure({
                code: 1,
                output: '19:40:32 (1) ERROR DryRunExecutor One or more tests failed in the initial test run:\n\ta > b\n\t\tboom\n',
            })
        ).toEqual({ error: 'stryker exit 1', failedTests: ['a > b'] });
    });

    it('다른 이유로 끝났으면 종료 코드만 남긴다', () => {
        expect(strykerFailure({ code: 2, output: 'boom' })).toEqual({
            error: 'stryker exit 2',
        });
    });
});

describe('domForksFiles', () => {
    const config = "projects: [{ test: { name: 'dom-forks' } }]";

    it('dom-forks 프로젝트의 파일만 돌려준다', () => {
        expect(
            domForksFiles(
                [
                    { file: 'a.test.tsx', project: 'dom-forks' },
                    { file: 'b.test.tsx', project: 'dom' },
                ],
                config
            )
        ).toEqual(['a.test.tsx']);
    });

    it('설정에 dom-forks가 있는데 파일이 없으면 분명한 오류로 멈춘다', () => {
        expect(() =>
            domForksFiles([{ file: 'b.test.tsx', project: 'dom' }], config)
        ).toThrow(/dom-forks/);
    });

    it('설정에 dom-forks가 없으면 빈 목록이다', () => {
        expect(domForksFiles([], 'projects: []')).toEqual([]);
    });
});
