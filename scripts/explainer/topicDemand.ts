/**
 * 가이드 검색에서 못 찾은 질의가 가리킨 주제 키를 센다(읽기 전용). 주제 목록에 더할 후보를 사람이 볼 때 쓴다.
 *
 *   NODE_OPTIONS=--conditions=react-server node --env-file=<키 파일> --import tsx \
 *     scripts/explainer/topicDemand.ts [--days 30]
 *
 * `get_guide`가 못 찾은 질의는 글자 없이 주제 키와 시각만 `guide_topic_demand`에 남는다(`recordGuideTopicDemand`). 이미
 * 글이 있는 주제도 키로 찍힐 수 있다(검색이 못 찾았을 때만 기록되므로 많이 나오면 별칭이 모자란다는 신호다). 아무것도 쓰지 않는다.
 */
import { DrizzleGuideTopicDemandRepository } from '@/entities/guide-topic-demand/api/guideTopicDemandRepository';
import { MS_PER_DAY } from '@/shared/config/time';
import { endDatabaseClient, getDatabaseClient } from '@/shared/db/client';
import {
    describeTarget,
    requireDatabaseUrl,
} from '../../db/scripts/lib/dbTarget';

const DEFAULT_DAYS = 30;

function parseDays(argv: readonly string[]): number {
    const at = argv.indexOf('--days');
    if (at === -1) return DEFAULT_DAYS;
    const days = Number(argv[at + 1]);
    if (!Number.isInteger(days) || days < 1)
        throw new Error('--days needs a positive integer');
    return days;
}

async function main(): Promise<void> {
    const days = parseDays(process.argv.slice(2));
    const target = describeTarget(requireDatabaseUrl());
    console.log(`[db] target: ${target.host}/${target.database} (read only)`);
    const rows = await new DrizzleGuideTopicDemandRepository(
        getDatabaseClient().db
    ).countSince(new Date(Date.now() - days * MS_PER_DAY));
    console.log(`missed guide topics, last ${days} days:`);
    if (rows.length === 0) console.log('(none)');
    for (const row of rows)
        console.log(`${String(row.count).padStart(5)}  ${row.topicKey}`);
    await endDatabaseClient();
}

void main();
