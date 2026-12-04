import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SCAN_TIMEOUT_MS, sourceFiles } from './support/controlUsage';
import { blankComments } from './support/sourceScan';

/**
 * **버튼은 공용 모양을 쓴다** (DESIGN.md#DS-20).
 *
 * `<button>`을 그리는 파일이 공용 버튼 상수(`BUTTON_*`, `LINK_ACTION`, 에이전트 컴포저의 `AI_RAISED_CONTROL`)도
 * `Switch`도 쓰지 않으면 클래스를 손으로 적은 것이다. 그렇게 적은 버튼은 테두리·채움 없이 글자만 남아
 * 버튼처럼 보이지 않는 일이 많았다(2026-12 감사: `<button>` 파일 153개 중 117개).
 *
 * 지금 그런 파일은 `sharedButtonStyles.baseline.json`에 얼려 둔다. 목록 밖의 새 파일이 생기면 실패하고,
 * 목록의 파일을 옮기면(또는 지우면) 목록에서도 빼야 통과한다 — 목록이 줄어드는 것이 화면 정리의 진행
 * 지표다. 목록에 다시 넣는 경로는 없다.
 *
 * 파일 단위로 본다. 한 파일에 공용 상수를 쓰는 버튼과 손으로 적은 버튼이 섞여 있으면 통과한다 — 메뉴 행처럼
 * 칩·아이콘이 아닌 버튼이 같은 파일에 있는 자리가 흔해서, 버튼 단위로 세면 오탐이 규칙을 덮는다.
 */

const ROOT = path.resolve(__dirname, '../../..');
const SRC_DIR = path.join(ROOT, 'src');
const BASELINE_PATH = path.join(__dirname, 'sharedButtonStyles.baseline.json');

/** 공용 모양을 썼다는 표지. 정의 파일(`buttonStyles.ts`)은 `.ts`라 스캔 대상이 아니다. */
const SHARED_STYLE =
    /\b(?:BUTTON_[A-Z0-9_]+|LINK_ACTION|AI_RAISED_CONTROL)\b|<Switch\b/;
const BUTTON_ELEMENT = /<button\b/;
const TEST_PATH =
    /(?:\/__tests__\/|\/__integration__\/|\/test-utils\/|\.test\.tsx$)/;

/** 저장소 루트 기준 경로(슬래시). */
const toRepoPath = (file: string): string =>
    path.relative(ROOT, file).split(path.sep).join('/');

/** 주석을 지운 소스가 `<button`을 그리면서 공용 모양을 하나도 쓰지 않는가. */
export function rendersHandStyledButton(source: string): boolean {
    const code = blankComments(source);
    return BUTTON_ELEMENT.test(code) && !SHARED_STYLE.test(code);
}

function scan(): { buttonFiles: number; offenders: string[] } {
    const files = sourceFiles(SRC_DIR, ['.tsx']).filter(
        file => !TEST_PATH.test(toRepoPath(file))
    );
    const sources = files.map(file => ({
        file: toRepoPath(file),
        code: readFileSync(file, 'utf8'),
    }));
    return {
        buttonFiles: sources.filter(({ code }) =>
            BUTTON_ELEMENT.test(blankComments(code))
        ).length,
        offenders: sources
            .filter(({ code }) => rendersHandStyledButton(code))
            .map(({ file }) => file)
            .sort(),
    };
}

function readBaseline(): string[] {
    const parsed: unknown = JSON.parse(readFileSync(BASELINE_PATH, 'utf8'));
    if (
        !Array.isArray(parsed) ||
        !parsed.every(item => typeof item === 'string')
    ) {
        throw new Error(
            'sharedButtonStyles.baseline.json must be an array of paths'
        );
    }
    return parsed;
}

describe('shared button styles: live repository', () => {
    it(
        'no file outside the baseline renders a hand-styled <button>',
        () => {
            const baseline = new Set(readBaseline());
            const added = scan().offenders.filter(file => !baseline.has(file));
            expect(
                added.map(
                    file =>
                        `${file}: style its <button> with a BUTTON_* / LINK_ACTION constant from src/shared/lib/buttonStyles.ts or the shared Switch (DESIGN.md#DS-20)`
                )
            ).toEqual([]);
        },
        SCAN_TIMEOUT_MS
    );

    it(
        'every baseline entry is still a hand-styled file (remove migrated or deleted files)',
        () => {
            const offenders = new Set(scan().offenders);
            expect(readBaseline().filter(file => !offenders.has(file))).toEqual(
                []
            );
        },
        SCAN_TIMEOUT_MS
    );

    it(
        'scans the real tree (a broken walker would pass with an empty list)',
        () => {
            const { buttonFiles, offenders } = scan();
            expect(buttonFiles).toBeGreaterThan(100);
            expect(offenders.length).toBeGreaterThan(0);
        },
        SCAN_TIMEOUT_MS
    );

    it('baseline is sorted and has no duplicates', () => {
        const baseline = readBaseline();
        expect(baseline).toEqual([...new Set(baseline)].sort());
    });
});

describe('shared button styles: planted sources', () => {
    it.each([
        [
            'hand-written classes',
            'export const A = () => <button className="px-2 text-xs">x</button>;',
            true,
        ],
        [
            'a shared tone constant',
            'export const A = () => <button className={BUTTON_OUTLINE}>x</button>;',
            false,
        ],
        [
            'an icon constant combined with cn()',
            'export const A = () => <button className={cn(BUTTON_ICON_GHOST, "size-7")} />;',
            false,
        ],
        [
            'the shared Switch next to a plain button',
            'export const A = () => <><Switch checked ariaLabel="a" onCheckedChange={f} /><button>x</button></>;',
            false,
        ],
        [
            'a link-styled action',
            'export const A = () => <button className={LINK_ACTION}>x</button>;',
            false,
        ],
        [
            'no button at all',
            'export const A = () => <a className="px-2">x</a>;',
            false,
        ],
        [
            'a button mentioned only in a comment',
            '// renders <button> elsewhere\nexport const A = () => <span />;',
            false,
        ],
        [
            'a constant name mentioned only in a comment',
            '// see BUTTON_ICON_GHOST\nexport const A = () => <button className="px-2">x</button>;',
            true,
        ],
        [
            'a look-alike component name (PlainAnalysisSwitch is not Switch)',
            'export const A = () => <><PlainAnalysisSwitch /><button>x</button></>;',
            true,
        ],
    ])('%s → hand-styled: %s', (_name, source, expected) => {
        expect(rendersHandStyledButton(source)).toBe(expected);
    });
});
