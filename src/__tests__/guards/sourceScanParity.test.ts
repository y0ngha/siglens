import { parse } from '@babel/parser';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { SCAN_TIMEOUT_MS, sourceFiles } from './support/controlUsage';
import { blankComments } from './support/sourceScan';

/**
 * 공통 스캐너가 **실제 파서와 같은 곳을 주석으로 보는지** 대조한다.
 *
 * 왜 필요한가: 가드 다섯이 전부 이 스캐너를 통과한다. 여기서 주석 판정이
 * 틀리면 그 아래 모든 판정이 조용히 무의미해진다 — 실제로 그런 일이 있었다.
 * 정규식 리터럴 안의 따옴표 하나가 가짜 문자열을 열어 파일 뒷부분의 주석
 * 제거가 통째로 꺼졌고, 감사가 babel과 대조하기 전까지 아무도 몰랐다
 * (제품 파일 8개, 주석 139개). 반대 방향도 있었다 — heading 본문의 `//`를
 * 주석으로 보고 닫는 태그를 지워 다음 heading을 삼켰다.
 *
 * 그래서 스캐너를 **자기 규칙으로 검사하지 않는다.** 파서가 내놓은 주석 목록을
 * 정답지로 두고, 스캐너가 비운 좌표와 대조한다.
 *
 * **보증 범위를 정확히 적어 둔다**: 정답지도 스캐너와 같은 `@babel/parser`를
 * 쓴다. 따라서 이 테스트가 잡는 것은 "스캐너의 손수 만든 문자열 순회가 파서의
 * 주석 판정에서 이탈하는 것"이고, babel 자신이 오파싱하는 경우는 원리적으로 못
 * 잡는다. 한때 이 주석이 "독립적으로 구현된 파서"라고 적혀 있었는데 사실이
 * 아니었다 — 문서가 실제보다 강한 보증을 약속하면 다음 사람이 그만큼 덜 본다.
 * 진짜 독립성이 필요해지면 정답지를 다른 파서로 바꿔야 한다.
 */

const SRC_DIR = path.resolve(__dirname, '../..');

interface Span {
    start: number;
    end: number;
}

function babelCommentSpans(source: string, file: string): Span[] {
    const ast = parse(source, {
        sourceType: 'module',
        errorRecovery: true,
        plugins: [
            'typescript',
            file.endsWith('.tsx') ? 'jsx' : 'typescript',
            'decorators-legacy',
        ],
    });
    return (ast.comments ?? [])
        .filter(c => c.start != null && c.end != null)
        .map(c => ({ start: c.start as number, end: c.end as number }));
}

/** 정규식 `/\s/`와 같은 판정. 대부분의 글자는 코드 비교만으로 끝낸다. */
function isWhitespace(ch: string): boolean {
    const code = ch.charCodeAt(0);
    if (code === 32 || (code >= 9 && code <= 13)) return true;
    return code > 127 && /\s/.test(ch);
}

/** 실패 경로에서만 부른다 — 정상 경로에선 줄번호가 필요 없다. */
function lineOf(source: string, index: number): number {
    return source.slice(0, index).split('\n').length;
}

interface FileScan {
    file: string;
    source: string;
    /** babel 주석 구간. 파서가 내놓은 순서(= 시작 오프셋 오름차순)를 그대로 쓴다. */
    spans: Span[];
    /** 스캐너 출력 원문. */
    blankedSource: string;
}

let scans: FileScan[] = [];

/**
 * 파일마다 babel 파스(정답지) + 스캐너 실행(대조 대상)을 **한 번만** 한다.
 *
 * 아래 두 케이스는 같은 쌍을 서로 반대 방향으로 대조할 뿐이다. 예전엔 각자
 * 트리 전체를 다시 파스했고(2,300개가 넘는 파일을 두 번씩), 공유한 뒤에도
 * 이 비용(파스 2회/파일)이 `beforeAll` 없이 첫 케이스에 통째로 청구돼, 병렬 CI
 * 부하에서 그 케이스만 30초를 넘겼다(2026-12, 연속 두 PR 30.7초·32.2초).
 * 그래서 비용을 `beforeAll`로 빼 한 번만 치르고, 케이스는 대조만 한다.
 * 파싱 불가 파일은 이 테스트의 대상이 아니므로 여기서 걸러 낸다.
 */
function scanTree(): FileScan[] {
    const out: FileScan[] = [];
    for (const file of sourceFiles(SRC_DIR)) {
        const source = readFileSync(file, 'utf8');
        let spans: Span[];
        try {
            spans = babelCommentSpans(source, file);
        } catch {
            continue; // 파싱 불가 파일은 이 테스트의 대상이 아니다
        }
        out.push({
            file,
            source,
            spans,
            blankedSource: blankComments(source),
        });
    }
    return out;
}

describe('source scanner parity', { timeout: SCAN_TIMEOUT_MS }, () => {
    // 공유 스캔(파스 + 스캐너)은 케이스 시간이 아니라 이 훅의 예산으로 센다.
    // 케이스 타임아웃과 같은 상한을 쓰되, 어느 케이스가 첫 번째로 도는지에
    // 비용이 달라붙지 않게 한다.
    beforeAll(() => {
        scans = scanTree();
    }, SCAN_TIMEOUT_MS);

    it('babel이 주석이라고 본 구간을 빠짐없이 비운다', () => {
        const missed: string[] = [];
        for (const { file, source, spans, blankedSource } of scans) {
            for (const span of spans) {
                // 공백이 아닌 글자가 스캐너 출력에서 그대로면 비우지 못한 것이다.
                // 집합을 만들지 않고 같은 좌표를 직접 비교한다.
                for (let i = span.start; i < span.end; i += 1) {
                    const ch = source[i];
                    if (isWhitespace(ch)) continue;
                    if (blankedSource[i] === ch) {
                        missed.push(
                            `${path.relative(SRC_DIR, file)}:${lineOf(source, span.start)}`
                        );
                        break;
                    }
                }
            }
        }
        expect([...new Set(missed)].sort()).toEqual([]);
    });

    it('주석이 아닌 코드는 비우지 않는다', () => {
        const overreach: string[] = [];
        for (const { file, source, spans, blankedSource } of scans) {
            // 주석이 하나도 안 지워진 파일이 대부분이다. 같으면 순회할 것이 없다.
            if (source === blankedSource) continue;
            // 구간은 겹치지 않고 오름차순이라 한 번 훑으면 된다.
            let next = 0;
            for (let i = 0; i < source.length; i += 1) {
                while (next < spans.length && spans[next].end <= i) next += 1;
                if (source[i] === blankedSource[i]) continue;
                const inComment = next < spans.length && spans[next].start <= i;
                if (!inComment) {
                    overreach.push(
                        `${path.relative(SRC_DIR, file)}:${lineOf(source, i)}`
                    );
                    break;
                }
            }
        }
        expect([...new Set(overreach)].sort()).toEqual([]);
    });

    it('길이와 줄 수를 보존한다', () => {
        const sample = "const a = 1; // 메모\n/* 블록 */\nconst b = '//';\n";
        const blanked = blankComments(sample);
        expect(blanked).toHaveLength(sample.length);
        expect(blanked.split('\n')).toHaveLength(sample.split('\n').length);
        expect(blanked).toContain("const b = '//';");
    });
});
