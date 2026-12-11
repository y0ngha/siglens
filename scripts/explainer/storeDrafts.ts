/**
 * 점검(`checkDrafts.ts`)을 통과한 Claude 초안을 감사까지 통과한 발행 해설처럼 저장한다(2026-12-11 일회성 결정).
 *
 *   NODE_OPTIONS=--conditions=react-server node --env-file=<키 파일> --import tsx \
 *     scripts/explainer/storeDrafts.ts [--dry-run] [--only cpi,fomc] [--dir <경로>] [--skip-post]
 *
 * 저장 경로는 일괄 생성과 같다(`storeExplainerArticle`: 가이드 값 만들기 → SEO 자가 점검 → 저장). 기록에는 쓴 모델·검증·감사
 * 모델이 모두 Claude 일괄 작업(`claude-batch-2026-12-11`)으로 남는다. 저장 대상은 `DATABASE_URL`(기본은 로컬 개발 DB).
 * 원격 DB는 `ALLOW_REMOTE_DB_WRITE=1` 없이는 거부한다. 원격에 새 글을 썼다면 이어서 무효화 → 퍼지 → 데우기 → IndexNow를
 * 돈다(`--skip-post`로 건너뛴다). 로컬에는 그 단계가 없다. `--dry-run`은 점검만 하고 아무것도 쓰지 않는다.
 */
import '../market-report/stubNextCache';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { storeExplainerArticle } from '@/app/api/cron/explainer/writeTopicExplainer';
import { DrizzleGeneratedGuideRepository } from '@/entities/macro-explainer/api/generatedGuideRepository';
import { EXPLAINER_TOPICS } from '@/entities/macro-explainer/lib/explainerTopics';
import { endDatabaseClient, getDatabaseClient } from '@/shared/db/client';
import { SITE_URL } from '@/shared/lib/seo';
import {
    describeTarget,
    guardRemoteWrite,
    requireAppDatabaseUrl,
} from '../../db/scripts/lib/dbTarget';
import { readDumpedInput } from '../lib/checkDraftFiles';
import { parseClaudeBatchArgs } from '../lib/claudeBatch';
import { MANUAL_PURGE_HINT } from '../lib/postBatch';
import { storeClaudeDrafts } from '../lib/storeClaudeDrafts';
import { runPostBatchForReal } from './postBatchRuntime';

const args = process.argv.slice(2);

async function main(): Promise<void> {
    const skipPost = args.includes('--skip-post');
    const parsed = parseClaudeBatchArgs(
        args.filter(arg => arg !== '--skip-post'),
        EXPLAINER_TOPICS.map(topic => topic.key)
    );
    const databaseUrl = requireAppDatabaseUrl();
    const target = describeTarget(databaseUrl);
    if (!parsed.dryRun) guardRemoteWrite(databaseUrl, 'explainer:store-drafts');
    else
        console.log(`[db] target: ${target.host}/${target.database} (dry run)`);

    const dir = path.resolve(parsed.dir);
    const read = (file: string): string | null =>
        existsSync(file) ? readFileSync(file, 'utf8') : null;
    const repository = new DrizzleGeneratedGuideRepository(
        getDatabaseClient().db
    );
    const topics = EXPLAINER_TOPICS.filter(
        topic => parsed.only === undefined || parsed.only.has(topic.key)
    );
    const result = await storeClaudeDrafts(
        topics,
        {
            readDraft: key => read(path.join(dir, 'drafts', `${key}.json`)),
            readInput: key =>
                readDumpedInput(read(path.join(dir, 'sources', `${key}.json`))),
            loadExistingNames: () => repository.loadExistingNames(),
            // 무효화와 IndexNow는 저장 경로 안에서 하지 않는다. 원격이면 아래 뒤 단계가 앱 API·퍼지·제출을 순서대로 한다.
            store: (topic, article, now) =>
                storeExplainerArticle(
                    {
                        repository,
                        revalidate: () => undefined,
                        enqueueIndexNow: () => Promise.resolve(0),
                    },
                    topic,
                    article,
                    now
                ),
            now: () => new Date(),
        },
        { dryRun: parsed.dryRun }
    );
    for (const line of result.lines)
        console.log(
            `${line.status.padEnd(14)} ${line.topic.key.padEnd(28)} ${line.detail}`
        );
    const count = (status: string) =>
        result.lines.filter(line => line.status === status).length;
    console.log(
        `stored ${count('stored')}, would store ${count('would_store')}, already ${count('already_stored')}, no draft ${count('no_draft')}, blocked ${count('blocked')}, bad ${count('bad_draft')}, not stored ${count('not_stored')}`
    );

    let postOk = true;
    if (!parsed.dryRun && !target.isLocal && result.outcomes.length > 0)
        if (skipPost)
            console.log(
                `post steps skipped (--skip-post). Do by hand, in order: PATCH ${SITE_URL}/api/cron/guide-revalidate, ${MANUAL_PURGE_HINT}, IndexNow.`
            );
        else postOk = await runPostBatchForReal(result.outcomes);

    await endDatabaseClient();
    if (
        !postOk ||
        result.lines.some(line =>
            ['blocked', 'bad_draft', 'not_stored', 'no_input'].includes(
                line.status
            )
        )
    )
        process.exitCode = 1;
}

void main();
