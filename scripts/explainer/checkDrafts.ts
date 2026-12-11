/**
 * Claude가 쓴 용어 해설 초안(`<dir>/drafts/<key>.json`, `MacroExplainerDraft`)을 코어의 결정적 점검
 * (`checkMacroExplainerDraft`)으로 거른다. DB·모델이 필요 없다.
 *
 *   node --import tsx scripts/explainer/checkDrafts.ts [--only cpi,fomc] [--dir <경로>]
 *
 * 입력은 `dumpSources.ts`가 쓴 `<dir>/sources/<key>.json`이다. 주제마다 막는 이슈와 가벼운(`writing`) 이슈를 찍고, 막는 이슈가
 * 하나라도 있거나 초안·입력 파일을 못 읽은 주제가 있으면 종료 코드 1이다. 초안이 없는 주제는 건너뛴다(쓰는 중).
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { EXPLAINER_TOPICS } from '@/entities/macro-explainer/lib/explainerTopics';
import { checkDraftFiles, readDumpedInput } from '../lib/checkDraftFiles';
import { parseClaudeBatchArgs } from '../lib/claudeBatch';

const args = parseClaudeBatchArgs(
    process.argv.slice(2),
    EXPLAINER_TOPICS.map(topic => topic.key)
);
const dir = path.resolve(args.dir);
const read = (file: string): string | null =>
    existsSync(file) ? readFileSync(file, 'utf8') : null;
const keys = EXPLAINER_TOPICS.map(topic => topic.key).filter(
    key => args.only === undefined || args.only.has(key)
);
const report = checkDraftFiles(keys, {
    readDraft: key => read(path.join(dir, 'drafts', `${key}.json`)),
    readInput: key =>
        readDumpedInput(read(path.join(dir, 'sources', `${key}.json`))),
});
for (const line of report.lines) console.log(line);
console.log(report.summary);
if (!report.ok) process.exitCode = 1;
