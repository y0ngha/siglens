/**
 * 거시 용어 해설을 주제 목록 전체에 대해 한 번에 쓴다(가이드 시드처럼 운영자가 돌리는 일회성 도구).
 *
 * 쓰는 법:
 *
 *   NODE_OPTIONS=--conditions=react-server node --env-file=<키 파일> --import tsx \
 *     scripts/explainer/generateAll.ts [--dry-run] [--only cpi,fomc] [--review-dir <경로>] [--skip-post]
 *
 * 필요한 환경: `DATABASE_URL`(저장 대상 DB. 기본은 로컬 개발 DB를 가리키게 둘 것), `DEEPSEEK_API_KEY`(쓰기·검증·읽기
 * 감사 모델 키. 없으면 감사에 늘 실패해 아무것도 저장되지 않고, 3주제 연속 실패에서 멈춘다). 값을 화면에 찍지 않는다.
 *
 * 하는 일: 크론이 쓰던 것과 같은 의존성(`createExplainerDeps`)으로 저장되지 않은 주제마다 `writeTopicExplainer`를 부르고,
 * 주제당 최대 3번 시도한다. 감사를 통과한 글만 저장한다. 끝나면 검토 파일(제목·본문·근거·감사 메모·DB 누적 시도)을
 * `.explainer-review/`(gitignore)에 쓰고 주제별 결과를 찍는다. 원격 DB(운영 포함)에 쓰려면 `ALLOW_REMOTE_DB_WRITE=1`이 필요하다.
 *
 * `--dry-run`: 모델·DB 쓰기 없이 쓸 주제와 건너뛸 주제, 그리고 (원격이면) 새 글 뒤 단계와 주소를 찍고 끝낸다. `DEEPSEEK_API_KEY`가
 * 없어도 된다.
 *
 * 운영(원격) DB에 새 글을 썼다면 이어서 순서대로 한다(`scripts/lib/postBatch.ts`): ① 앱의 `PATCH /api/cron/guide-revalidate`로 가이드
 * 태그 무효화(`CRON_SECRET` 필요) → ② Cloudflare 태그 퍼지(`CF_API_TOKEN`·`CF_ZONE_ID`가 있으면 `scripts/purge-cdn-cache.sh`, 없으면
 * 명령을 찍는다) → ③ 새 주소 데우기와 허브 HTML 확인 → ④ IndexNow 제출(②가 `done`이고 ③이 통과했을 때, `NODE_ENV=production`일 때만 실제로 보낸다. 퍼지를 못 했으면 주소와 손으로 할 명령만 찍는다). 앞 단계가 실패하면 멈춘다.
 * 로컬 DB에는 이 단계가 없다. `--skip-post`로 건너뛸 수 있다. 사이트 주소는 `SITE_URL`(`NEXT_PUBLIC_SITE_URL`)이다.
 */
import '../market-report/stubNextCache';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createExplainerDeps } from '@/app/api/cron/explainer/createDeps';
import { writeTopicExplainer } from '@/app/api/cron/explainer/writeTopicExplainer';
import { EXPLAINER_TOPICS } from '@/entities/macro-explainer/lib/explainerTopics';
import { MS_PER_MINUTE } from '@/shared/config/time';
import { endDatabaseClient } from '@/shared/db/client';
import { SITE_URL } from '@/shared/lib/seo';
import {
    describeTarget,
    guardRemoteWrite,
    requireAppDatabaseUrl,
} from '../../db/scripts/lib/dbTarget';
import {
    describeResult,
    generateAllExplainers,
    planBatch,
} from '../lib/generateAllExplainers';
import { parseGenerateAllArgs } from '../lib/parseGenerateAllArgs';
import { MANUAL_PURGE_HINT, CDN_HTML_TAG } from '../lib/postBatch';
import { renderExplainerReview } from '../lib/renderExplainerReview';
import { runPostBatchForReal } from './postBatchRuntime';

/** 시도 한 번의 상한. 근거 받기 + 쓰기 + 검증 + 감사가 몇 분 걸린다. */
const ATTEMPT_DEADLINE_MS = 10 * MS_PER_MINUTE;

async function main(): Promise<void> {
    const args = parseGenerateAllArgs(
        process.argv.slice(2),
        EXPLAINER_TOPICS.map(topic => topic.key)
    );
    const databaseUrl = requireAppDatabaseUrl();
    const target = describeTarget(databaseUrl);
    if (!args.dryRun) guardRemoteWrite(databaseUrl, 'explainer:generate-all');
    else
        console.log(`[db] target: ${target.host}/${target.database} (dry run)`);
    const deps = createExplainerDeps();

    if (args.dryRun) {
        const plan = await planBatch(
            EXPLAINER_TOPICS,
            () => deps.repository.loadExistingNames(),
            args.only
        );
        for (const line of plan)
            console.log(
                `${line.action === 'write' ? 'WRITE ' : 'SKIP  '} ${line.topic.key.padEnd(28)} ${line.topic.market} ${line.topic.titleKo} (${line.topic.sources.length} sources)`
            );
        console.log(
            `would write ${plan.filter(line => line.action === 'write').length}, skip ${plan.filter(line => line.action === 'skip_stored').length}`
        );
        if (!target.isLocal && !args.skipPost)
            console.log(
                `after a real run, post steps would run against ${SITE_URL}: revalidate, purge ${CDN_HTML_TAG}, warm, IndexNow`
            );
        await endDatabaseClient();
        return;
    }

    const startedAt = new Date();
    const run = await generateAllExplainers(
        EXPLAINER_TOPICS,
        {
            loadExistingNames: () => deps.repository.loadExistingNames(),
            write: (topic, options) =>
                writeTopicExplainer(deps, topic, options),
            now: () => new Date(),
            attemptSignal: () => AbortSignal.timeout(ATTEMPT_DEADLINE_MS),
            log: line => console.log(line),
        },
        args.only
    );
    const { outcomes } = run;

    const reviewDir = path.resolve(args.reviewDir);
    mkdirSync(reviewDir, { recursive: true });
    const reviewPath = path.join(
        reviewDir,
        `review-${startedAt.toISOString().replace(/[:.]/g, '-')}.md`
    );
    writeFileSync(
        reviewPath,
        renderExplainerReview(
            outcomes,
            startedAt,
            await deps.repository.loadAttempts()
        )
    );
    console.log(`review file: ${reviewPath}`);
    for (const outcome of outcomes) {
        const last = outcome.results.at(-1);
        console.log(
            `${outcome.status.padEnd(14)} ${outcome.topic.key.padEnd(28)} ${last === undefined ? '' : describeResult(last)}`
        );
    }
    if (run.aborted)
        console.log(
            `ABORTED: not run (${run.notRun.length}): ${run.notRun.join(', ')}. Check DEEPSEEK_API_KEY and the network, then rerun (stored topics are skipped).`
        );

    let postOk = true;
    if (!target.isLocal && !args.skipPost)
        postOk = await runPostBatchForReal(outcomes);
    else if (!target.isLocal)
        console.log(
            `post steps skipped (--skip-post). Do by hand, in order: PATCH ${SITE_URL}/api/cron/guide-revalidate, ${MANUAL_PURGE_HINT}, IndexNow.`
        );

    await endDatabaseClient();
    if (
        run.aborted ||
        !postOk ||
        outcomes.some(outcome => outcome.status === 'failed')
    )
        process.exitCode = 1;
}

void main();
