/** `scripts/explainer/checkDrafts.ts`의 순수 부분: 파일 내용(문자열)을 받아 주제별 점검 결과 줄과 요약을 만든다. */
import {
    checkClaudeDraft,
    describeIssue,
    parseDraftJson,
    type DumpedInput,
} from './claudeBatch';

export interface CheckDraftFilesDeps {
    readDraft(key: string): string | null;
    readInput(key: string): DumpedInput | null;
}

export interface CheckDraftFilesReport {
    readonly lines: readonly string[];
    readonly summary: string;
    /** 막는 이슈가 없고 읽지 못한 파일도 없다. */
    readonly ok: boolean;
}

/** 덤프 JSON을 읽어 모양을 확인한다. 파일이 없으면 `null`, 깨졌으면 던진다. */
export function readDumpedInput(text: string | null): DumpedInput | null {
    if (text === null) return null;
    const value = JSON.parse(text) as Partial<DumpedInput>;
    if (
        typeof value.key !== 'string' ||
        value.input === undefined ||
        value.input.kind !== 'term' ||
        !Array.isArray(value.input.sources)
    )
        throw new Error('dumped input has an unexpected shape');
    return value as DumpedInput;
}

/** 덤프를 읽는다. 읽다 깨졌으면 이유 문자열을 돌려준다. */
function loadInput(
    key: string,
    deps: CheckDraftFilesDeps
): DumpedInput | null | string {
    try {
        return deps.readInput(key);
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

export function checkDraftFiles(
    keys: readonly string[],
    deps: CheckDraftFilesDeps
): CheckDraftFilesReport {
    const lines: string[] = [];
    let passed = 0;
    let blocked = 0;
    let skipped = 0;
    let broken = 0;
    for (const key of keys) {
        const draftText = deps.readDraft(key);
        if (draftText === null) {
            skipped += 1;
            lines.push(`SKIP    ${key} (no draft)`);
            continue;
        }
        const loaded = loadInput(key, deps);
        if (typeof loaded === 'string') {
            broken += 1;
            lines.push(`BROKEN  ${key} (input: ${loaded})`);
            continue;
        }
        const dumped = loaded;
        if (dumped === null) {
            broken += 1;
            lines.push(`BROKEN  ${key} (no dumped input; run dumpSources)`);
            continue;
        }
        try {
            const checked = checkClaudeDraft(
                parseDraftJson(draftText),
                dumped.input
            );
            lines.push(
                `${checked.ok ? 'PASS   ' : 'BLOCKED'} ${key} (${checked.blocking.length} blocking, ${checked.soft.length} soft)`,
                ...checked.blocking.map(
                    issue => `    BLOCK ${describeIssue(issue)}`
                ),
                ...checked.soft.map(
                    issue => `    soft  ${describeIssue(issue)}`
                )
            );
            if (checked.ok) passed += 1;
            else blocked += 1;
        } catch (error) {
            broken += 1;
            lines.push(
                `BROKEN  ${key} (${error instanceof Error ? error.message : String(error)})`
            );
        }
    }
    return {
        lines,
        summary: `pass ${passed}, blocked ${blocked}, broken ${broken}, no draft ${skipped}`,
        ok: blocked === 0 && broken === 0,
    };
}
