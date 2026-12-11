/**
 * 이미 저장된 생성 해설의 `guide_entries.related`를 주제 목록(`EXPLAINER_TOPICS`)의 `related`로 채운다. 새로 저장하는
 * 해설은 저장 경로가 같은 값을 넣으므로, 이 스크립트는 그 전에 저장된 행을 위한 일회성 보정이다.
 *
 *   node --env-file=<키 파일> --import tsx scripts/explainer/backfillRelated.ts [--dry-run] [--only cpi,fomc]
 *
 * 대상은 `DATABASE_URL`(기본은 로컬 개발 DB)이고 시드 글은 건드리지 않는다. 값이 이미 같은 행은 쓰지 않는다. 원격 DB는
 * `ALLOW_REMOTE_DB_WRITE=1` 없이는 거부한다. 원격에 썼다면 이어서 가이드 무효화(`/api/cron/guide-revalidate`)와 CDN 퍼지가
 * 필요하다(`--dry-run`은 아무것도 쓰지 않고 바뀔 행만 센다).
 */
import { DrizzleGeneratedGuideRepository } from '@/entities/macro-explainer/api/generatedGuideRepository';
import { EXPLAINER_TOPICS } from '@/entities/macro-explainer/lib/explainerTopics';
import { endDatabaseClient, getDatabaseClient } from '@/shared/db/client';
import {
    describeTarget,
    guardRemoteWrite,
    requireAppDatabaseUrl,
} from '../../db/scripts/lib/dbTarget';

const args = process.argv.slice(2);

function parseOnly(): ReadonlySet<string> | undefined {
    const index = args.indexOf('--only');
    const value = index === -1 ? undefined : args[index + 1];
    return value === undefined
        ? undefined
        : new Set(value.split(',').map(key => key.trim()));
}

async function main(): Promise<void> {
    const dryRun = args.includes('--dry-run');
    const only = parseOnly();
    const databaseUrl = requireAppDatabaseUrl();
    const target = describeTarget(databaseUrl);
    if (dryRun)
        console.log(`[db] target: ${target.host}/${target.database} (dry run)`);
    else guardRemoteWrite(databaseUrl, 'explainer:backfill-related');

    const { db } = getDatabaseClient();
    const repository = new DrizzleGeneratedGuideRepository(db);
    const topics = EXPLAINER_TOPICS.filter(
        topic => only === undefined || only.has(topic.key)
    );
    let changed = 0;
    for (const topic of topics) {
        if (dryRun) {
            console.log(
                `would set  ${topic.slug.padEnd(28)} ${topic.related.join(', ')}`
            );
            continue;
        }
        const updated = await repository.setRelated(topic.slug, topic.related);
        if (updated) changed += 1;
        console.log(`${updated ? 'updated' : 'unchanged'}  ${topic.slug}`);
    }
    console.log(
        dryRun
            ? `${topics.length} topics checked`
            : `updated ${changed} of ${topics.length}`
    );
    if (!dryRun && !target.isLocal && changed > 0)
        console.log(
            'Remote rows changed. Next: PATCH /api/cron/guide-revalidate, then purge the CDN.'
        );
    await endDatabaseClient();
}

void main();
