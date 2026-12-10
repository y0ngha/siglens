/**
 * Stryker JSON 리포트에서 결과를 세고, 줄 코멘트로 남길 생존 변형을 고른다.
 *
 * 지문(fingerprint)은 줄 번호에 기대지 않는다. 위쪽 코드가 바뀌어 줄이 밀려도 같은 변형이 같은 지문을
 * 가져야 나중 실행이 자기 코멘트를 찾아 "잡힘"으로 고칠 수 있다. 대신 같은 파일에서 나머지 필드가 같은
 * 변형끼리는 위에서부터 몇 번째인지(`occurrence`)로 구분한다.
 */
import { createHash } from 'node:crypto';
import { IGNORE_REASON_PREFIX } from './strykerIgnorer.mjs';

/** 파일 하나에 코멘트를 남기는 최대 개수와, PR 전체 상한. */
export const COMMENTS_PER_FILE = 7;
export const COMMENTS_HARD_CAP = 30;

export const fingerprintOf = ({
    file,
    mutatorName,
    replacement,
    original,
    occurrence = 0,
}) =>
    createHash('sha256')
        .update(
            [file, mutatorName, replacement, original, occurrence].join(
                '\u0000'
            )
        )
        .digest('hex')
        .slice(0, 12);

/** location은 1-기반이고 끝 열은 포함하지 않는다. */
export function sliceSource(source, start, end) {
    const lines = source.split('\n');
    const line = n => lines[n - 1] ?? '';
    if (start.line === end.line)
        return line(start.line).slice(start.column - 1, end.column - 1);
    return [
        line(start.line).slice(start.column - 1),
        ...Array.from({ length: end.line - start.line - 1 }, (_, i) =>
            line(start.line + 1 + i)
        ),
        line(end.line).slice(0, end.column - 1),
    ].join('\n');
}

function ignoredBucket(reason = '') {
    if (reason.startsWith(IGNORE_REASON_PREFIX)) return 'ignoredByRule';
    if (reason.startsWith('Ignored because of excluded mutation'))
        return 'ignoredByExcluded';
    if (reason.startsWith('Static mutant')) return 'ignoredStatic';
    return 'ignoredOther';
}

const RESULT_BY_STATUS = {
    Killed: 'killed',
    Timeout: 'timeout',
    Survived: 'survived',
    NoCoverage: 'noCoverage',
    CompileError: 'error',
    RuntimeError: 'error',
};

const testNamesById = report =>
    new Map(
        Object.values(report.testFiles ?? {}).flatMap(({ tests = [] }) =>
            tests.map(test => [test.id, test.name])
        )
    );

/** 코멘트를 단 변형과 같은 줄에서 시도한 나머지 변형. 검사에서 제외한 변형은 넣지 않는다. */
const sameLineAttempts = (lineMutants, chosen, testNames) =>
    lineMutants
        .filter(m => m !== chosen && RESULT_BY_STATUS[m.status])
        .map(m => ({
            replacement: m.replacement ?? '',
            mutatorName: m.mutatorName,
            result: RESULT_BY_STATUS[m.status],
            caughtBy: (m.killedBy ?? [])
                .map(id => testNames.get(id))
                .filter(Boolean),
        }));

const byText = (a, b) => Number(a > b) - Number(a < b);

export function selectSurvivors(report) {
    const files = Object.entries(report.files ?? {}).filter(
        ([, { mutants = [] }]) => mutants.length > 0
    );
    const testNames = testNamesById(report);
    const counts = {
        files: files.length,
        total: 0,
        killed: 0,
        survived: 0,
        timeout: 0,
        noCoverage: 0,
        ignoredByRule: 0,
        ignoredByExcluded: 0,
        ignoredStatic: 0,
        ignoredOther: 0,
        errors: 0,
    };
    const killedFingerprints = [];
    const survivedFingerprints = [];
    const noCoverageByFile = new Map();
    const errorFiles = new Set();
    const candidates = [];

    for (const [file, { source = '', mutants: unordered = [] }] of files) {
        const mutants = [...unordered].sort(
            (a, b) =>
                a.location.start.line - b.location.start.line ||
                a.location.start.column - b.location.start.column
        );
        const byLine = Map.groupBy(mutants, m => m.location.start.line);
        const occurrences = new Map();
        const describe = m => {
            const { start, end } = m.location;
            const base = {
                file,
                mutatorName: m.mutatorName,
                replacement: m.replacement ?? '',
                original: sliceSource(source, start, end),
            };
            const id = fingerprintOf(base);
            const occurrence = occurrences.get(id) ?? 0;
            occurrences.set(id, occurrence + 1);
            return {
                base,
                fingerprint: fingerprintOf({ ...base, occurrence }),
            };
        };
        for (const m of mutants) {
            counts.total++;
            const { start, end } = m.location;
            switch (m.status) {
                case 'Survived': {
                    counts.survived++;
                    const { base, fingerprint } = describe(m);
                    survivedFingerprints.push(fingerprint);
                    candidates.push({
                        ...base,
                        line: start.line,
                        column: start.column,
                        endLine: end.line,
                        endColumn: end.column,
                        fingerprint,
                        sameLine: sameLineAttempts(
                            byLine.get(start.line),
                            m,
                            testNames
                        ),
                    });
                    break;
                }
                case 'Killed':
                case 'Timeout':
                    counts[m.status === 'Killed' ? 'killed' : 'timeout']++;
                    killedFingerprints.push(describe(m).fingerprint);
                    break;
                case 'NoCoverage':
                    counts.noCoverage++;
                    noCoverageByFile.set(
                        file,
                        new Set([
                            ...(noCoverageByFile.get(file) ?? []),
                            start.line,
                        ])
                    );
                    break;
                case 'Ignored':
                    counts[ignoredBucket(m.statusReason)]++;
                    break;
                case 'CompileError':
                case 'RuntimeError':
                    counts.errors++;
                    errorFiles.add(file);
                    break;
            }
        }
    }

    const sorted = [...candidates].sort(
        (a, b) =>
            byText(a.file, b.file) ||
            a.line - b.line ||
            byText(a.mutatorName, b.mutatorName) ||
            a.column - b.column
    );
    const onePerLine = sorted.filter(
        (c, i) =>
            i === 0 ||
            c.file !== sorted[i - 1].file ||
            c.line !== sorted[i - 1].line
    );
    const cap = Math.min(files.length * COMMENTS_PER_FILE, COMMENTS_HARD_CAP);
    return {
        selected: onePerLine.slice(0, cap),
        killedFingerprints,
        survivedFingerprints,
        survivedFiles: [...new Set(sorted.map(c => c.file))],
        counts: {
            ...counts,
            survivedLines: onePerLine.length,
            commentCap: cap,
        },
        noCoverageLines: [...noCoverageByFile]
            .map(([file, lines]) => ({
                file,
                lines: [...lines].sort((a, b) => a - b),
            }))
            .sort((a, b) => byText(a.file, b.file)),
        errorFiles: [...errorFiles],
    };
}
