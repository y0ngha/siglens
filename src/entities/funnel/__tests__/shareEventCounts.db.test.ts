import { drizzle } from 'drizzle-orm/postgres-js';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { MS_PER_DAY } from '@/shared/config/time';
import * as schema from '@/shared/db/schema';
import { describeTarget } from '../../../../db/scripts/lib/dbTarget';
import type { FunnelEventRecord } from '../api';
import { DrizzleFunnelEventRepository } from '../api';

vi.mock('server-only', () => ({}));

/**
 * 공유 이벤트 집계를 진짜 Postgres에서 본다(TESTING.md#TE-55). `context ->> 'shareKind'` 그룹과
 * `count(distinct visitor_hash)`가 모킹된 DB로는 보이지 않는다. `TEST_DATABASE_URL`이 없으면
 * 건너뛴다. 로컬 실행:
 *   docker compose -p <name> -f docker-compose.e2e.yml up -d --pull never postgres
 *   TEST_DATABASE_URL=postgres://siglens:siglens@localhost:5433/siglens_e2e yarn test .db.test.ts
 * 접속 대상이 로컬이 아니면 거부하고, 임시 스키마에 실제 마이그레이션의 `funnel_events`를 적용한 뒤
 * 끝나면 스키마를 지운다. FK 대상인 `users`는 최소 테이블이다.
 */
const URL = process.env.TEST_DATABASE_URL;
const SCHEMA = `share_event_counts_test_${process.pid}`;

const DDL: string[] = [
    'CREATE TABLE "users" ("id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL)',
    ...readFileSync(
        path.join(process.cwd(), 'drizzle', '0042_funnel_events.sql'),
        'utf8'
    )
        .split('--> statement-breakpoint')
        .map(statement => statement.replace('"public"."users"', '"users"'))
        // visitor_days는 이 테스트에 없다.
        .filter(statement => !statement.includes('"visitor_days"')),
];

/**
 * 집계 기간은 **지금**을 감싼다. `repo.record`는 `occurred_at`을 DB의 `now()`로 넣으므로, 달력에 박은
 * 기간(예: 11월 한 달)은 그 달이 지나면 방금 넣은 행이 전부 기간 밖이 되어 빈 결과로 실패한다.
 * 시계를 얼리지 않는 이유도 같다. `vi.setSystemTime`은 DB 시계를 바꾸지 못하므로, 실제 지금을 가운데 두고
 * 앞뒤 하루씩 여유를 준다(테스트 프로세스와 DB 컨테이너의 시계 차이는 이 여유보다 훨씬 작다).
 */
const NOW = Date.now();
const FROM = new Date(NOW - MS_PER_DAY);
const TO_EXCLUSIVE = new Date(NOW + MS_PER_DAY);
/** 기간 밖 행의 시각. `FROM`보다 하루 앞, `TO_EXCLUSIVE`보다 하루 뒤다. */
const BEFORE_FROM = new Date(NOW - 2 * MS_PER_DAY);
const AFTER_TO = new Date(NOW + 2 * MS_PER_DAY);

describe.skipIf(!URL)('공유 이벤트 집계가 진짜 Postgres에서 맞다', () => {
    let admin: postgres.Sql;
    let client: postgres.Sql;
    let repo: DrizzleFunnelEventRepository;

    const record = (
        visitorHash: string,
        event: FunnelEventRecord['event'],
        context: FunnelEventRecord['context']
    ) => repo.record({ visitorHash, userId: null, event, context });

    beforeAll(async () => {
        const target = describeTarget(URL as string);
        if (!target.isLocal || target.viaTunnel) {
            throw new Error(
                `refusing to run against a non-local database: ${target.host}`
            );
        }
        admin = postgres(URL as string, { max: 1 });
        await admin.unsafe(`CREATE SCHEMA "${SCHEMA}"`);
        client = postgres(URL as string, {
            max: 2,
            connection: { search_path: SCHEMA },
        });
        for (const statement of DDL) await client.unsafe(statement);
        repo = new DrizzleFunnelEventRepository(drizzle(client, { schema }));
    });

    afterAll(async () => {
        await admin?.unsafe(`DROP SCHEMA IF EXISTS "${SCHEMA}" CASCADE`);
        await client?.end();
        await admin?.end();
    });

    it('이벤트 × shareKind별 건수와 고유 방문자 수를 세고 다른 이벤트와 기간 밖은 뺀다', async () => {
        await record('a', 'share_created', { shareKind: 'chart' });
        await record('a', 'share_created', { shareKind: 'chart' });
        await record('b', 'share_created', { shareKind: 'overall' });
        await record('a', 'share_opened', { shareKind: 'chart' });
        await record('b', 'share_opened', { shareKind: 'chart' });
        await record('c', 'share_opened', { shareKind: 'chart' });
        await record('c', 'gate_clicked', { gate: 'timeframe' });
        // 기간 밖
        await client`
            INSERT INTO funnel_events (visitor_hash, event, context, occurred_at)
            VALUES
                ('z', 'share_opened', '{"shareKind":"chart"}'::jsonb, ${BEFORE_FROM.toISOString()}),
                ('y', 'share_opened', '{"shareKind":"chart"}'::jsonb, ${AFTER_TO.toISOString()})`;

        const rows = await repo.shareEventCounts(FROM, TO_EXCLUSIVE);
        const sorted = [...rows].sort(
            (x, y) =>
                x.event.localeCompare(y.event) ||
                (x.shareKind ?? '').localeCompare(y.shareKind ?? '')
        );
        expect(sorted).toEqual([
            {
                event: 'share_created',
                shareKind: 'chart',
                count: 2,
                visitors: 1,
            },
            {
                event: 'share_created',
                shareKind: 'overall',
                count: 1,
                visitors: 1,
            },
            {
                event: 'share_opened',
                shareKind: 'chart',
                count: 3,
                visitors: 3,
            },
        ]);
    });
});
