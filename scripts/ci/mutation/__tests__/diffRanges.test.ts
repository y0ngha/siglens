import { describe, expect, it } from 'vitest';
import {
    mergeRanges,
    parseDiffRanges,
    toMutateEntries,
} from '../diffRanges.mjs';

const diff = (file: string, ...hunks: string[]): string =>
    [
        `diff --git a/${file} b/${file}`,
        'index 1111111..2222222 100644',
        `--- a/${file}`,
        `+++ b/${file}`,
        ...hunks,
    ].join('\n');

describe('parseDiffRanges', () => {
    it('hunk의 head 쪽 시작 줄과 줄 수를 닫힌 구간으로 바꾼다', () => {
        const ranges = parseDiffRanges(diff('src/a.ts', '@@ -3,2 +5,4 @@'));
        expect(ranges.get('src/a.ts')).toEqual([[5, 8]]);
    });

    it('줄 수가 생략되면 한 줄이다', () => {
        const ranges = parseDiffRanges(diff('src/a.ts', '@@ -3 +7 @@'));
        expect(ranges.get('src/a.ts')).toEqual([[7, 7]]);
    });

    it('삭제만 있는 hunk는 버리고 그 파일에 구간이 없으면 항목도 만들지 않는다', () => {
        const ranges = parseDiffRanges(diff('src/a.ts', '@@ -3,2 +2,0 @@'));
        expect(ranges.has('src/a.ts')).toBe(false);
    });

    it('삭제된 파일(+++ /dev/null)은 건너뛴다', () => {
        const text = [
            'diff --git a/src/gone.ts b/src/gone.ts',
            '--- a/src/gone.ts',
            '+++ /dev/null',
            '@@ -1,3 +0,0 @@',
        ].join('\n');
        expect(parseDiffRanges(text).size).toBe(0);
    });

    it('한 파일의 맞닿은 hunk는 하나로 합친다', () => {
        const ranges = parseDiffRanges(
            diff('src/a.ts', '@@ -1 +2,3 @@', '@@ -9 +5,2 @@', '@@ -20 +30 @@')
        );
        expect(ranges.get('src/a.ts')).toEqual([
            [2, 6],
            [30, 30],
        ]);
    });

    it('여러 파일을 따로 모은다', () => {
        const text = [
            diff('src/a.ts', '@@ -1 +1 @@'),
            diff('src/b.tsx', '@@ -1 +4,2 @@'),
        ].join('\n');
        expect([...parseDiffRanges(text)]).toEqual([
            ['src/a.ts', [[1, 1]]],
            ['src/b.tsx', [[4, 5]]],
        ]);
    });

    it('git이 따옴표와 8진수로 감싼 한글 경로를 복원한다', () => {
        // "src/가.ts"의 '가'는 UTF-8 바이트 ea b0 80
        const text = [
            'diff --git "a/src/\\352\\260\\200.ts" "b/src/\\352\\260\\200.ts"',
            '+++ "b/src/\\352\\260\\200.ts"',
            '@@ -1 +1 @@',
        ].join('\n');
        expect([...parseDiffRanges(text).keys()]).toEqual(['src/가.ts']);
    });

    it('본문에 +++ 로 시작하는 줄이 있어도 파일 이름으로 읽지 않는다', () => {
        const text = diff(
            'src/a.ts',
            '@@ -1 +1,2 @@',
            '+++ not-a-header',
            '@@ -5 +9 @@'
        );
        expect([...parseDiffRanges(text).keys()]).toEqual(['src/a.ts']);
    });
});

describe('mergeRanges', () => {
    it('겹치거나 바로 이어지는 구간만 합친다', () => {
        expect(
            mergeRanges([
                [10, 12],
                [1, 3],
                [4, 5],
                [2, 2],
                [7, 8],
            ])
        ).toEqual([
            [1, 5],
            [7, 8],
            [10, 12],
        ]);
    });

    it('입력 배열을 바꾸지 않는다', () => {
        const input: [number, number][] = [
            [5, 6],
            [1, 2],
        ];
        mergeRanges(input);
        expect(input).toEqual([
            [5, 6],
            [1, 2],
        ]);
    });
});

describe('toMutateEntries', () => {
    it('파일마다 구간별 `경로:시작-끝` 항목을 만들고 경로에 이스케이프를 건다', () => {
        const entries = toMutateEntries(
            new Map([
                [
                    'src/a.ts',
                    [
                        [1, 3],
                        [8, 8],
                    ],
                ],
                ['src/b.ts', [[2, 4]]],
            ]),
            (value: string) => value.toUpperCase()
        );
        expect(entries).toEqual([
            'SRC/A.TS:1-3',
            'SRC/A.TS:8-8',
            'SRC/B.TS:2-4',
        ]);
    });
});
