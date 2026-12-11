import type { MacroExplainerInput } from '@y0ngha/siglens-core';
/**
 * 일회성 용어 해설 43편을 Claude가 쓰기 위한 입력을 파일로 푼다(2026-12-11 결정). DB·모델·키가 필요 없다(공식 문서 네트워크
 * 조회만).
 *
 *   NODE_OPTIONS=--conditions=react-server node --import tsx scripts/explainer/dumpSources.ts [--only cpi,fomc] [--dir <경로>]
 *
 * 주제마다 일괄 생성(`writeTopicExplainer`)이 코어에 넘기는 입력과 똑같은 값(kind `term`, 근거 id `s1..`는 주제 주소 순서,
 * 받지 못한 문서는 건너뜀)을 `<dir>/sources/<key>.json`에, 읽기 좋은 본문을 `<dir>/sources/<key>.md`에 쓴다. 근거를 하나도
 * 받지 못한 주제는 파일을 만들지 않고 이유를 찍는다. `<dir>/RULES.md`에는 코어 빌드의 쓰기 규칙 원문과 초안 JSON 모양이 있다.
 * 기본 `<dir>`은 `.explainer-review/claude`(gitignore).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fetchOfficialSource } from '@/entities/macro-explainer/api/fetchOfficialSource';
import { EXPLAINER_TOPICS } from '@/entities/macro-explainer/lib/explainerTopics';
import {
    parseClaudeBatchArgs,
    renderRulesMd,
    renderSourcesMd,
    truncatedIds,
    type DumpedInput,
} from '../lib/claudeBatch';

interface CorePromptModule {
    MACRO_EXPLAINER_PROMPT_VERSION: string;
    buildMacroExplainerPrompt(input: MacroExplainerInput): {
        system: string;
        dynamic: string;
    };
}

/**
 * 코어가 쓰기 모델에 보내는 원문을 빌드 산출물에서 그대로 뽑는다(공개 export에 없다). 쓰기 규칙이 바뀌면 이 파일을 다시
 * 만들면 된다. 코어 deep import는 앱 코드에서 금지이므로 이 스크립트만 파일 경로로 읽는다.
 */
function loadCorePrompt(): { version: string; system: string; plan: string } {
    const require = createRequire(path.join(process.cwd(), 'package.json'));
    const entry = require.resolve('@y0ngha/siglens-core');
    const promptPath = path.join(
        path.dirname(entry),
        'domain/macroExplainer/macroExplainerPrompt.js'
    );
    const core = require(promptPath) as CorePromptModule;
    const probe: MacroExplainerInput = {
        kind: 'term',
        topic: { titleKo: 'x' },
        sources: [
            {
                id: 's1',
                publisher: 'p',
                url: 'https://example.com',
                title: 't',
                text: 'x',
            },
        ],
    };
    const { system, dynamic } = core.buildMacroExplainerPrompt(probe);
    const start = dynamic.indexOf('# Section plan (term)');
    const end = dynamic.indexOf('# Evidence');
    if (start < 0 || end < start)
        throw new Error('term section plan not found in the core prompt');
    return {
        version: core.MACRO_EXPLAINER_PROMPT_VERSION,
        system,
        plan: dynamic.slice(start, end).trimEnd(),
    };
}

async function main(): Promise<void> {
    const args = parseClaudeBatchArgs(
        process.argv.slice(2),
        EXPLAINER_TOPICS.map(topic => topic.key)
    );
    const dir = path.resolve(args.dir);
    const sourcesDir = path.join(dir, 'sources');
    mkdirSync(sourcesDir, { recursive: true });
    mkdirSync(path.join(dir, 'drafts'), { recursive: true });

    const prompt = loadCorePrompt();
    writeFileSync(
        path.join(dir, 'RULES.md'),
        renderRulesMd({
            promptVersion: prompt.version,
            system: prompt.system,
            termSectionPlan: prompt.plan,
        })
    );
    console.log(
        `rules: ${path.join(dir, 'RULES.md')} (core ${prompt.version})`
    );

    let failed = 0;
    for (const topic of EXPLAINER_TOPICS) {
        if (args.only !== undefined && !args.only.has(topic.key)) continue;
        const fetched = await Promise.all(
            topic.sources.map(url => fetchOfficialSource(url))
        );
        // `writeTopicExplainer`와 같은 매핑: id는 주소 목록의 자리(받지 못한 자리는 비운다).
        const sources = fetched.flatMap((result, index) =>
            result.ok
                ? [
                      {
                          id: `s${index + 1}`,
                          publisher: result.document.publisher,
                          url: result.document.url,
                          title: result.document.title,
                          text: result.document.text,
                      },
                  ]
                : []
        );
        const failures = fetched.flatMap((result, index) =>
            result.ok
                ? []
                : [`s${index + 1} ${topic.sources[index]} -> ${result.reason}`]
        );
        if (sources.length === 0) {
            failed += 1;
            console.log(
                `FAILED  ${topic.key.padEnd(28)} ${failures.join(' ; ')}`
            );
            continue;
        }
        const input: MacroExplainerInput = {
            kind: 'term',
            topic: { titleKo: topic.titleKo, slug: topic.slug },
            sources,
        };
        const dumped: DumpedInput = {
            key: topic.key,
            input,
            truncatedSourceIds: truncatedIds(input),
        };
        writeFileSync(
            path.join(sourcesDir, `${topic.key}.json`),
            `${JSON.stringify(dumped, null, 2)}\n`
        );
        writeFileSync(
            path.join(sourcesDir, `${topic.key}.md`),
            renderSourcesMd(dumped)
        );
        console.log(
            `${failures.length === 0 ? 'OK     ' : 'PARTIAL'} ${topic.key.padEnd(28)} ${sources.length}/${topic.sources.length} sources${failures.length > 0 ? ` (missing: ${failures.join(' ; ')})` : ''}`
        );
    }
    console.log(`sources dir: ${sourcesDir}`);
    if (failed > 0) process.exitCode = 1;
}

void main();
