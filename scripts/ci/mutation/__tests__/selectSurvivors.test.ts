import { describe, expect, it } from 'vitest';
import {
    COMMENTS_HARD_CAP,
    fingerprintOf,
    selectSurvivors,
    sliceSource,
} from '../selectSurvivors.mjs';
import { IGNORE_REASON_PREFIX } from '../strykerIgnorer.mjs';

interface MutantInit {
    status: string;
    mutatorName?: string;
    replacement?: string;
    line?: number;
    column?: number;
    endColumn?: number;
    statusReason?: string;
    killedBy?: string[];
}

const mutant = ({
    status,
    mutatorName = 'EqualityOperator',
    replacement = '<=',
    line = 1,
    column = 1,
    endColumn = 5,
    statusReason,
    killedBy,
}: MutantInit) => ({
    id: `${line}-${column}-${replacement}`,
    mutatorName,
    replacement,
    status,
    statusReason,
    killedBy,
    location: {
        start: { line, column },
        end: { line, column: endColumn },
    },
});

const fileOf = (source: string, mutants: ReturnType<typeof mutant>[]) => ({
    source,
    mutants,
});

describe('sliceSource', () => {
    const source = 'abcdef\nghijkl\nmnopqr';

    it('한 줄 안에서는 시작 열부터 끝 열 직전까지 자른다', () => {
        expect(
            sliceSource(source, { line: 1, column: 2 }, { line: 1, column: 5 })
        ).toBe('bcd');
    });

    it('여러 줄에 걸치면 첫 줄 뒷부분, 가운데 줄 전체, 끝 줄 앞부분을 이어 붙인다', () => {
        expect(
            sliceSource(source, { line: 1, column: 5 }, { line: 3, column: 3 })
        ).toBe('ef\nghijkl\nmn');
    });

    it('범위를 벗어난 줄은 빈 문자열로 본다', () => {
        expect(
            sliceSource(source, { line: 9, column: 1 }, { line: 9, column: 4 })
        ).toBe('');
    });
});

describe('fingerprintOf', () => {
    const base = {
        file: 'src/a.ts',
        mutatorName: 'EqualityOperator',
        replacement: '<=',
        original: 'a < b',
    };

    it('같은 입력이면 같은 12자리 16진수다', () => {
        expect(fingerprintOf(base)).toMatch(/^[0-9a-f]{12}$/);
        expect(fingerprintOf(base)).toBe(fingerprintOf({ ...base }));
    });

    it.each([
        ['file', { file: 'src/b.ts' }],
        ['mutatorName', { mutatorName: 'LogicalOperator' }],
        ['replacement', { replacement: '>=' }],
        ['original', { original: 'a < c' }],
        ['occurrence', { occurrence: 1 }],
    ])('%s가 다르면 지문이 달라진다', (_name, override) => {
        expect(fingerprintOf({ ...base, ...override })).not.toBe(
            fingerprintOf(base)
        );
    });
});

describe('selectSurvivors', () => {
    it('상태별로 개수를 세고 생존 변형만 후보로 올린다', () => {
        const report = {
            files: {
                'src/a.ts': fileOf('a < b;\nc && d;', [
                    mutant({ status: 'Killed', line: 1 }),
                    mutant({ status: 'Timeout', line: 1, column: 2 }),
                    mutant({ status: 'Survived', line: 2, replacement: '||' }),
                    mutant({ status: 'NoCoverage', line: 2, column: 3 }),
                    mutant({ status: 'CompileError', line: 2, column: 4 }),
                ]),
            },
        };
        const result = selectSurvivors(report);
        expect(result.counts).toMatchObject({
            files: 1,
            total: 5,
            killed: 1,
            timeout: 1,
            survived: 1,
            noCoverage: 1,
            errors: 1,
        });
        expect(result.selected.map(s => [s.file, s.line])).toEqual([
            ['src/a.ts', 2],
        ]);
        expect(result.killedFingerprints).toHaveLength(2);
        expect(result.survivedFingerprints).toEqual([
            result.selected[0].fingerprint,
        ]);
        expect(result.noCoverageLines).toEqual([
            { file: 'src/a.ts', lines: [2] },
        ]);
        expect(result.errorFiles).toEqual(['src/a.ts']);
        expect(result.survivedFiles).toEqual(['src/a.ts']);
    });

    it('제외된 변형은 이유별로 센다', () => {
        const report = {
            files: {
                'src/a.ts': fileOf('x', [
                    mutant({
                        status: 'Ignored',
                        statusReason: `${IGNORE_REASON_PREFIX}console`,
                    }),
                    mutant({
                        status: 'Ignored',
                        statusReason:
                            'Ignored because of excluded mutation "StringLiteral"',
                        column: 2,
                    }),
                    mutant({
                        status: 'Ignored',
                        statusReason: 'Static mutant, ignored',
                        column: 3,
                    }),
                    mutant({
                        status: 'Ignored',
                        statusReason: '다른 이유',
                        column: 4,
                    }),
                ]),
            },
        };
        expect(selectSurvivors(report).counts).toMatchObject({
            ignoredByRule: 1,
            ignoredByExcluded: 1,
            ignoredStatic: 1,
            ignoredOther: 1,
        });
    });

    it('변형이 없는 파일은 검사한 파일 수에 넣지 않는다', () => {
        const report = {
            files: {
                'src/a.ts': fileOf('x', []),
                'src/b.ts': fileOf('y', [mutant({ status: 'Killed' })]),
            },
        };
        expect(selectSurvivors(report).counts.files).toBe(1);
    });

    it('한 줄에는 하나만 고르고 나머지는 같은 줄 시도로 붙인다', () => {
        const report = {
            files: {
                'src/a.ts': fileOf('a < b', [
                    mutant({
                        status: 'Survived',
                        replacement: '<=',
                        column: 3,
                    }),
                    mutant({
                        status: 'Killed',
                        replacement: 'true',
                        mutatorName: 'ConditionalExpression',
                        column: 1,
                        killedBy: ['t1'],
                    }),
                ]),
            },
        };
        const result = selectSurvivors({
            ...report,
            testFiles: {
                'x.test.ts': { tests: [{ id: 't1', name: '왼쪽을 본다' }] },
            },
        });
        expect(result.selected).toHaveLength(1);
        expect(result.selected[0].sameLine).toEqual([
            {
                replacement: 'true',
                mutatorName: 'ConditionalExpression',
                result: 'killed',
                caughtBy: ['왼쪽을 본다'],
            },
        ]);
        expect(result.counts).toMatchObject({ survived: 1, survivedLines: 1 });
    });

    it('줄이 밀려도 지문은 그대로이고 같은 변형은 위에서부터 순서로 구분한다', () => {
        const at = (line: number) =>
            selectSurvivors({
                files: {
                    'src/a.ts': fileOf('\n'.repeat(line - 1) + 'a < b', [
                        mutant({ status: 'Survived', line, endColumn: 6 }),
                    ]),
                },
            }).survivedFingerprints;
        expect(at(1)).toEqual(at(40));

        const twice = selectSurvivors({
            files: {
                'src/a.ts': fileOf('a < b;\na < b;', [
                    mutant({ status: 'Survived', line: 1, endColumn: 6 }),
                    mutant({ status: 'Survived', line: 2, endColumn: 6 }),
                ]),
            },
        });
        const [first, second] = twice.survivedFingerprints;
        expect(first).not.toBe(second);
    });

    it('파일 수에 비례하되 PR 전체 상한을 넘지 않게 코멘트를 자른다', () => {
        const lines = Array.from({ length: 12 }, (_, i) => i + 1);
        const makeFile = () =>
            fileOf(
                lines.map(() => 'a < b').join('\n'),
                lines.map(line =>
                    mutant({ status: 'Survived', line, endColumn: 6 })
                )
            );
        const oneFile = selectSurvivors({ files: { 'src/a.ts': makeFile() } });
        expect(oneFile.selected).toHaveLength(7);
        expect(oneFile.counts).toMatchObject({
            survivedLines: 12,
            commentCap: 7,
        });
        expect(oneFile.survivedFingerprints).toHaveLength(12);

        const files = Object.fromEntries(
            Array.from({ length: 6 }, (_, i) => [`src/f${i}.ts`, makeFile()])
        );
        const many = selectSurvivors({ files });
        expect(many.selected).toHaveLength(COMMENTS_HARD_CAP);
        expect(many.counts.commentCap).toBe(COMMENTS_HARD_CAP);
    });

    it('후보는 파일, 줄, 변형 종류, 열 순으로 정렬한다', () => {
        const report = {
            files: {
                'src/b.ts': fileOf('a\nb', [
                    mutant({ status: 'Survived', line: 1, replacement: 'x' }),
                ]),
                'src/a.ts': fileOf('a\nb', [
                    mutant({ status: 'Survived', line: 2, replacement: 'y' }),
                    mutant({ status: 'Survived', line: 1, replacement: 'z' }),
                ]),
            },
        };
        expect(
            selectSurvivors(report).selected.map(s => `${s.file}:${s.line}`)
        ).toEqual(['src/a.ts:1', 'src/a.ts:2', 'src/b.ts:1']);
    });

    it('리포트가 비어 있어도 던지지 않는다', () => {
        const result = selectSurvivors({});
        expect(result.selected).toEqual([]);
        expect(result.counts.total).toBe(0);
    });
});
