import { describe, expect, it } from 'vitest';
import {
    collectChangedRanges,
    DEFAULT_MAX_FILES,
    domForksFiles,
    parseArgs,
    renderDryRun,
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
