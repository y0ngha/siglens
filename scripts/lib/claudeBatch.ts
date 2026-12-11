/**
 * 일회성 용어 해설 43편을 Claude가 쓰는 작업(2026-12-11 결정)의 공용 순수 로직. DeepSeek 쓰기·검증·감사 대신 Claude 에이전트가
 * 초안을 JSON 파일로 쓰고, 저장소는 같은 결정적 점검(`checkMacroExplainerDraft`)과 같은 저장 경로(`storeExplainerArticle`)를 지난
 * 글만 받는다. 스크립트 셋(`dumpSources.ts`·`checkDrafts.ts`·`storeDrafts.ts`)이 이 파일을 쓴다.
 */
import {
    checkMacroExplainerDraft,
    truncateExplainerSources,
    type MacroExplainerDraft,
    type MacroExplainerInput,
    type MacroExplainerIssue,
    type MacroExplainerSection,
} from '@y0ngha/siglens-core';
import type { ExplainerArticle } from '@/app/api/cron/explainer/writeTopicExplainer';
import type { GenerationRecord } from '@/entities/macro-explainer/model';

const CLAUDE_BATCH_DIR = '.explainer-review/claude';

/** 쓴 모델 이름에 해당하는 값. 글의 `generation.model`·`audit.model`에 남는다. */
export const CLAUDE_MODEL = 'claude';
/** 쓰기·검증 프롬프트 버전 자리에 남기는 값(이 일회성 작업의 표지). */
export const CLAUDE_BATCH_VERSION = 'claude-batch-2026-12-11';

/** 덤프 파일(`sources/<key>.json`)의 모양. `input`은 크론·일괄 생성이 코어에 넘기는 값과 같다. */
export interface DumpedInput {
    readonly key: string;
    readonly input: MacroExplainerInput;
    /** 코어가 쓰기·검증 전에 자르는 문서의 id(2만 자 초과). 이 문서의 잘린 뒷부분에 기댄 문장은 근거 없음이다. */
    readonly truncatedSourceIds: readonly string[];
}

export interface ClaudeBatchArgs {
    readonly only: ReadonlySet<string> | undefined;
    readonly dryRun: boolean;
    readonly dir: string;
}

/** 세 스크립트 공통 인자. 모르는 인자·키는 던진다(오타로 일부만 도는 일을 막는다). */
export function parseClaudeBatchArgs(
    argv: readonly string[],
    knownKeys: readonly string[]
): ClaudeBatchArgs {
    let only: Set<string> | undefined;
    let dryRun = false;
    let dir = CLAUDE_BATCH_DIR;
    for (let index = 0; index < argv.length; index += 1) {
        const flag = argv[index];
        if (flag === '--dry-run') {
            dryRun = true;
            continue;
        }
        if (flag === '--only' || flag === '--dir') {
            const value = argv[index + 1];
            if (value === undefined || value.startsWith('--'))
                throw new Error(`${flag} needs a value`);
            index += 1;
            if (flag === '--dir') {
                dir = value;
                continue;
            }
            const keys = value.split(',').filter(key => key !== '');
            const unknown = keys.filter(key => !knownKeys.includes(key));
            if (unknown.length > 0)
                throw new Error(`unknown topic key: ${unknown.join(', ')}`);
            only = new Set(keys);
            continue;
        }
        throw new Error(`unknown argument: ${flag}`);
    }
    return { only, dryRun, dir };
}

function isStringArray(value: unknown): value is string[] {
    return (
        Array.isArray(value) && value.every(item => typeof item === 'string')
    );
}

function isSection(value: unknown): value is MacroExplainerSection {
    if (typeof value !== 'object' || value === null) return false;
    const section = value as Record<string, unknown>;
    return (
        typeof section.heading === 'string' &&
        typeof section.body === 'string' &&
        isStringArray(section.sourceIds)
    );
}

function parseJsonOrThrow(text: string): unknown {
    try {
        return JSON.parse(text);
    } catch {
        throw new Error('draft is not valid JSON');
    }
}

/** JSON 본문을 `MacroExplainerDraft`로 좁힌다. 모양이 틀리면 이유와 함께 던진다. */
export function parseDraftJson(text: string): MacroExplainerDraft {
    const value = parseJsonOrThrow(text);
    if (typeof value !== 'object' || value === null)
        throw new Error('draft must be a JSON object');
    const draft = value as Record<string, unknown>;
    if (typeof draft.titleKo !== 'string')
        throw new Error('draft.titleKo must be a string');
    if (typeof draft.summaryKo !== 'string')
        throw new Error('draft.summaryKo must be a string');
    if (!Array.isArray(draft.sections) || !draft.sections.every(isSection))
        throw new Error(
            'draft.sections must be a list of { heading, body, sourceIds[] }'
        );
    if (!isStringArray(draft.sourcesUsed))
        throw new Error('draft.sourcesUsed must be a list of strings');
    return {
        titleKo: draft.titleKo,
        summaryKo: draft.summaryKo,
        sections: draft.sections,
        sourcesUsed: draft.sourcesUsed,
    };
}

/**
 * 코어와 같은 규칙으로 `sourcesUsed`를 코드가 정한다: 섹션의 `sourceIds`에 나온 문서를 입력 순서로, 중복 없이. 작성자가
 * 적은 목록은 쓰지 않는다(코어도 알 수 없는 id 검사에만 쓴다).
 */
function deriveSourcesUsed(
    draft: MacroExplainerDraft,
    input: MacroExplainerInput
): string[] {
    const cited = new Set(draft.sections.flatMap(section => section.sourceIds));
    return input.sources.map(source => source.id).filter(id => cited.has(id));
}

function withDerivedSourcesUsed(
    draft: MacroExplainerDraft,
    input: MacroExplainerInput
): MacroExplainerDraft {
    return { ...draft, sourcesUsed: deriveSourcesUsed(draft, input) };
}

export interface DraftCheck {
    readonly draft: MacroExplainerDraft;
    readonly ok: boolean;
    readonly blocking: readonly MacroExplainerIssue[];
    readonly soft: readonly MacroExplainerIssue[];
}

/** 코어의 결정적 점검을 돌린다(저장 전 검증기·읽기 감사는 Claude 검수가 대신한다). `writing` 종류만 soft다. */
export function checkClaudeDraft(
    draft: MacroExplainerDraft,
    input: MacroExplainerInput
): DraftCheck {
    const normalized = withDerivedSourcesUsed(draft, input);
    const check = checkMacroExplainerDraft(normalized, input);
    return {
        draft: normalized,
        ok: check.ok,
        blocking: check.issues.filter(issue => issue.kind !== 'writing'),
        soft: check.issues.filter(issue => issue.kind === 'writing'),
    };
}

export function describeIssue(issue: MacroExplainerIssue): string {
    const at =
        issue.sectionIndex === null
            ? issue.where
            : `${issue.where}#${issue.sectionIndex}`;
    return `${issue.kind}/${at}: ${issue.excerpt} (${issue.reason})`;
}

/** 코어가 쓰기 전에 자르는 문서의 id. 자르면 글자 수가 줄어든다. */
export function truncatedIds(input: MacroExplainerInput): string[] {
    const cut = truncateExplainerSources(input.sources);
    return input.sources
        .filter((source, index) => cut[index]?.text !== source.text)
        .map(source => source.id);
}

/** Claude가 쓴 글을 저장 경로(`storeExplainerArticle`)에 넘길 꾸러미로 만든다. */
export function buildClaudeArticle(
    checked: DraftCheck,
    input: MacroExplainerInput
): ExplainerArticle {
    const record: GenerationRecord = {
        model: CLAUDE_MODEL,
        promptVersions: {
            write: CLAUDE_BATCH_VERSION,
            verify: CLAUDE_BATCH_VERSION,
        },
        sources: input.sources.map(source => ({
            id: source.id,
            publisher: source.publisher,
            url: source.url,
            title: source.title,
        })),
        truncatedSourceIds: truncatedIds(input),
        audit: {
            model: CLAUDE_MODEL,
            ok: true,
            notes: 'Claude read audit against the official documents (one-time batch, 2026-12-11)',
        },
        softIssues: checked.soft.map(describeIssue),
    };
    return {
        draft: checked.draft,
        sources: input.sources,
        record,
        verified: true,
        auditNotes: '',
    };
}

/** `RULES.md` 본문. 코어 빌드에서 뽑은 쓰기 규칙 원문과 초안 모양·뼈대를 싣는다. */
export function renderRulesMd(parts: {
    readonly promptVersion: string;
    readonly system: string;
    readonly termSectionPlan: string;
}): string {
    const skeleton = {
        titleKo: '<주제 이름, 40자 이하, 마침표 없음>',
        summaryKo: '<한두 문장으로 무엇인지, 해요체>',
        sections: [
            {
                heading: '<24자 이하 소제목, 마침표 없음>',
                body: '<해요체 문장. 줄바꿈 한 번은 주제가 바뀌는 자리>\n<다음 줄>',
                sourceIds: ['s1'],
            },
            {
                heading: '<두 번째 소제목>',
                body: '<해요체 문장>',
                sourceIds: ['s1', 's2'],
            },
        ],
        sourcesUsed: ['s1', 's2'],
    };
    return [
        '# Writer rules for the one-time explainer batch (Claude)',
        '',
        `Copied verbatim from @y0ngha/siglens-core (writer prompt version ${parts.promptVersion}). Follow every rule exactly: the draft is checked by core's deterministic check, then audited against the source texts. Each draft is one JSON file at \`.explainer-review/claude/drafts/<key>.json\`, written from \`.explainer-review/claude/sources/<key>.json\` only (source ids s1.. are printed there).`,
        '',
        '## Draft JSON shape (MacroExplainerDraft)',
        '',
        '- `titleKo` string, `summaryKo` string, `sections` 2 to 5 of `{ heading, body, sourceIds }`, `sourcesUsed` string[] (recomputed from the sections by code, so just list the ids you used).',
        '- `body` is 해요체; a single newline marks a change of subject. `sourceIds` lists input source ids, at least one per section; `computed` is never an id.',
        '- Skeleton (placeholders only, no facts):',
        '',
        '```json',
        JSON.stringify(skeleton, null, 2),
        '```',
        '',
        '## Writer system prompt (verbatim)',
        '',
        '````text',
        parts.system,
        '````',
        '',
        '## Section plan for a term article (verbatim, sent with the topic)',
        '',
        '````text',
        parts.termSectionPlan,
        '````',
        '',
    ].join('\n');
}

/** 근거 문서를 사람이 읽기 좋게 풀어 쓴 `sources/<key>.md`. */
export function renderSourcesMd(dumped: DumpedInput): string {
    const { input } = dumped;
    return [
        `# ${input.topic.titleKo} (\`${dumped.key}\`, kind ${input.kind})`,
        '',
        `truncated source ids (cut at 20000 chars): ${dumped.truncatedSourceIds.join(', ') || 'none'}`,
        '',
        ...input.sources.flatMap(source => [
            `## ${source.id}: ${source.publisher}, ${source.title}`,
            `url: ${source.url}`,
            '',
            source.text,
            '',
        ]),
    ].join('\n');
}
