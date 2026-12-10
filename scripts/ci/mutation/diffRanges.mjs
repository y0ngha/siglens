/**
 * `git diff -U0` 출력을 파일별 head 쪽 변경 줄 구간으로 바꾸는 순수 함수.
 *
 * 변형은 PR이 바꾼 줄에만 심는다. 줄 번호는 diff의 오른쪽(head) 기준이라 base는 비교의 왼쪽 끝일 뿐이다.
 */

const HUNK = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/;

/** git은 특수·비ASCII 바이트가 든 경로를 "..."로 감싸고 C 이스케이프(8진 바이트)로 쓴다. */
function unquote(raw) {
    if (!raw.startsWith('"')) return raw.replace(/\t.*$/, '');
    const body = raw.slice(1, raw.lastIndexOf('"'));
    const simple = { n: 10, t: 9, '"': 34, '\\': 92 };
    const bytes = [];
    for (let i = 0; i < body.length; i++) {
        if (body[i] !== '\\') {
            bytes.push(...Buffer.from(body[i]));
            continue;
        }
        const oct = /^[0-7]{3}/.exec(body.slice(i + 1));
        if (oct) {
            bytes.push(parseInt(oct[0], 8));
            i += 3;
        } else {
            bytes.push(simple[body[i + 1]] ?? body.charCodeAt(i + 1));
            i += 1;
        }
    }
    return Buffer.from(bytes).toString('utf8');
}

/** 겹치거나 맞닿은 구간을 합친다. */
export function mergeRanges(ranges) {
    return [...ranges]
        .sort((a, b) => a[0] - b[0] || a[1] - b[1])
        .reduce((merged, [start, end]) => {
            const last = merged.at(-1);
            if (last && start <= last[1] + 1) {
                return [
                    ...merged.slice(0, -1),
                    [last[0], Math.max(last[1], end)],
                ];
            }
            return [...merged, [start, end]];
        }, []);
}

/** 삭제만 있는 hunk(`+N,0`)는 버린다. 변형을 심을 줄이 없다. */
export function parseDiffRanges(diffText) {
    const byFile = new Map();
    let current = null;
    let inHunk = false;
    for (const line of diffText.split('\n')) {
        if (line.startsWith('diff --git ')) {
            current = null;
            inHunk = false;
        } else if (!inHunk && line.startsWith('+++ ')) {
            const raw = line.slice(4);
            current =
                raw === '/dev/null' ? null : unquote(raw).replace(/^b\//, '');
        } else if (current !== null) {
            const match = HUNK.exec(line);
            if (!match) continue;
            inHunk = true;
            const start = Number(match[1]);
            const count = match[2] === undefined ? 1 : Number(match[2]);
            if (count === 0) continue;
            byFile.set(current, [
                ...(byFile.get(current) ?? []),
                [start, start + count - 1],
            ]);
        }
    }
    return new Map(
        [...byFile].map(([file, ranges]) => [file, mergeRanges(ranges)])
    );
}

/** Stryker `mutate` 항목(`경로:시작-끝`). */
export const toMutateEntries = (rangesByFile, escape) =>
    [...rangesByFile].flatMap(([file, ranges]) =>
        ranges.map(([start, end]) => `${escape(file)}:${start}-${end}`)
    );
