import { describe, expect, it } from 'vitest';
import { initialRunFailures } from '../strykerOutput.mjs';

const FAILED_RUN = [
    '19:40:32 (87845) ERROR DryRunExecutor One or more tests failed in the initial test run:',
    '\tcode rules: live repository > the engine scans the repository without parse errors or broken predicates',
    "\t\texpected '[\"only 0 files were scanned (expected…' to be '[]' // Object.is equality",
    '19:40:32 (87845) ERROR Stryker There were failed tests in the initial test run.',
    '',
];
const NAME =
    'code rules: live repository > the engine scans the repository without parse errors or broken predicates';

describe('initialRunFailures', () => {
    it('실패한 테스트 이름만 읽고 메시지와 다음 로그 줄은 뺀다', () => {
        expect(initialRunFailures(FAILED_RUN.join('\n'))).toEqual([NAME]);
    });

    it('시각과 레벨에 ANSI 색 코드가 붙어 있어도 읽는다', () => {
        const colored = FAILED_RUN.map(line =>
            line.replace(/^(\S+ \(\d+\) ERROR \w+)/u, '\u001b[91m$1\u001b[39m')
        );
        expect(colored[0]).toContain('\u001b[91m');
        expect(
            initialRunFailures([...colored, '\t로그 뒤의 줄'].join('\n'))
        ).toEqual([NAME]);
    });

    it('여러 테스트를 순서대로 읽고 여러 줄 메시지는 건너뛴다', () => {
        const output = [
            '앞선 출력',
            '\t머리말 앞의 탭 줄',
            FAILED_RUN[0],
            '\tfirst > a',
            '\t\tline 1',
            'line 2',
            '  line 3',
            '\tsecond > b',
            '\t\tboom',
        ].join('\r\n');
        expect(initialRunFailures(output)).toEqual(['first > a', 'second > b']);
    });

    it('탭 하나로 들여 쓴 메시지 줄은 이름으로 보지 않는다', () => {
        const output = [
            FAILED_RUN[0],
            '\ta',
            '\t\tm',
            '\tat thing (x.ts:1)',
            '\td',
            '\t\tboom',
        ].join('\n');
        expect(initialRunFailures(output)).toEqual(['a', 'd']);
    });

    it('머리 문구로 끝나는 다른 줄에서는 목록을 시작하지 않는다', () => {
        const text = 'One or more tests failed in the initial test run:';
        const output = [
            text,
            '\tnot a test',
            '\t\tnot a message',
            `19:40:31 (87845) INFO Other ${text}`,
            '\tnot a test either',
            '\t\tnot a message',
            ...FAILED_RUN,
        ].join('\n');
        expect(initialRunFailures(output)).toEqual([NAME]);
    });

    it.each([
        ['빈 출력', ''],
        [
            '다른 오류',
            '19:40:32 (1) ERROR Stryker Something went wrong in the initial test run\n\tat foo',
        ],
    ])('%s에는 실패한 테스트가 없다', (_label, output) => {
        expect(initialRunFailures(output)).toEqual([]);
    });
});
