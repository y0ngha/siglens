import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import {
    afterAll,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';
import { GUIDE_TOPIC_DEMAND_COUNT_ROWS_MAX } from '@/shared/config/guideTopicDemand';
import * as schema from '@/shared/db/schema';
import { describeTarget } from '../../../../db/scripts/lib/dbTarget';
import migrationSql from '../../../../drizzle/0080_guide_topic_demand.sql?raw';
import { DrizzleGuideTopicDemandRepository } from '../api/guideTopicDemandRepository';

vi.mock('server-only', () => ({}));

/**
 * 가이드 용어 수요 저장소(`guide_topic_demand`)를 진짜 Postgres에서 본다(TESTING.md#TE-55). GROUP BY 집계·기간
 * 경계·보존 삭제는 모킹된 DB로는 보이지 않는다. `TEST_DATABASE_URL`이 없으면 건너뛴다. 로컬 실행:
 *   yarn db:dev:up
 *   TEST_DATABASE_URL=postgres://siglens:siglens@localhost:5435/siglens_dev yarn test guideTopicDemandRepository.db.test.ts
 * 접속 대상이 로컬이 아니면 거부하고, 임시 스키마에 `0080_guide_topic_demand.sql`을 적용한 뒤 끝나면 스키마를 지운다.
 */
const URL = process.env.TEST_DATABASE_URL;
const SCHEMA = `guide_topic_demand_test_${process.pid}`;
const MIGRATION_STATEMENTS = migrationSql.split('--> statement-breakpoint');

describe.skipIf(!URL)(
    '가이드 용어 수요 저장소가 진짜 Postgres에서 규칙대로 동작한다',
    () => {
        const admin = postgres(URL as string, { max: 1 });
        const client = postgres(URL as string, {
            max: 2,
            connection: { search_path: SCHEMA },
        });
        const repo = new DrizzleGuideTopicDemandRepository(
            drizzle(client, { schema })
        );

        /** 시각을 정해 한 행을 넣는다(`record`는 `now()`로 쓰므로 경계 검증용). */
        const seed = (topicKey: string, createdAt: string) =>
            client.unsafe(
                'INSERT INTO "guide_topic_demand" ("topic_key","created_at") VALUES ($1,$2)',
                [topicKey, createdAt]
            );

        beforeAll(async () => {
            const target = describeTarget(URL as string);
            if (!target.isLocal || target.viaTunnel) {
                throw new Error(
                    `refusing to run against a non-local database: ${target.host}`
                );
            }
            await admin.unsafe(`CREATE SCHEMA "${SCHEMA}"`);
            await MIGRATION_STATEMENTS.reduce(
                (previous, statement) =>
                    previous.then(() =>
                        client.unsafe(statement).then(() => {})
                    ),
                Promise.resolve()
            );
        });

        beforeEach(async () => {
            await client.unsafe('TRUNCATE "guide_topic_demand"');
        });

        afterAll(async () => {
            await admin?.unsafe(`DROP SCHEMA IF EXISTS "${SCHEMA}" CASCADE`);
            await client?.end();
            await admin?.end();
        });

        describe('record', () => {
            it('주제 키마다 한 행을 쓰고 같은 키를 또 쓰면 행이 늘어난다', async () => {
                await repo.record(['cpi', 'gdp']);
                await repo.record(['cpi']);
                const rows = await client.unsafe(
                    'SELECT "topic_key","created_at" FROM "guide_topic_demand" ORDER BY "topic_key"'
                );
                expect(rows.map(r => r.topic_key)).toEqual([
                    'cpi',
                    'cpi',
                    'gdp',
                ]);
                // `created_at`은 DB의 now()로 채워진다(저장 시각을 호출자가 정하지 않는다).
                expect(
                    Math.abs(
                        Date.now() - Date.parse(String(rows[0]?.created_at))
                    )
                ).toBeLessThan(60_000);
            });

            it('테이블에는 주제 키와 시각만 있고 질의 글자를 담을 열이 없다', async () => {
                const columns = await client.unsafe(
                    'SELECT column_name FROM information_schema.columns WHERE table_schema = $1 AND table_name = $2 ORDER BY column_name',
                    [SCHEMA, 'guide_topic_demand']
                );
                expect(columns.map(c => c.column_name)).toEqual([
                    'created_at',
                    'id',
                    'topic_key',
                ]);
            });

            it('키가 없으면 아무 행도 쓰지 않는다', async () => {
                await repo.record([]);
                const rows = await client.unsafe(
                    'SELECT 1 FROM "guide_topic_demand"'
                );
                expect(rows).toHaveLength(0);
            });
        });

        describe('countSince', () => {
            it('주제 키별로 세고 기준 시각은 포함, 그보다 앞선 행은 뺀다', async () => {
                await seed('cpi', '2026-12-01T00:00:00Z');
                await seed('cpi', '2026-12-05T00:00:00Z');
                await seed('cpi', '2026-11-30T23:59:59Z');
                await seed('gdp', '2026-12-02T00:00:00Z');
                const counts = await repo.countSince(
                    new Date('2026-12-01T00:00:00Z')
                );
                expect(counts).toEqual([
                    { topicKey: 'cpi', count: 2 },
                    { topicKey: 'gdp', count: 1 },
                ]);
            });

            it('많이 찾은 순, 같으면 키 순으로 돌려준다', async () => {
                await seed('b', '2026-12-02T00:00:00Z');
                await seed('a', '2026-12-02T00:00:00Z');
                await seed('c', '2026-12-02T00:00:00Z');
                await seed('c', '2026-12-03T00:00:00Z');
                const counts = await repo.countSince(
                    new Date('2026-12-01T00:00:00Z')
                );
                expect(counts.map(c => c.topicKey)).toEqual(['c', 'a', 'b']);
            });

            it('주제가 상한보다 많으면 상한 개수까지만 읽고 뒤쪽 키를 버린다', async () => {
                await client.unsafe(
                    `INSERT INTO "guide_topic_demand" ("topic_key","created_at")
                     SELECT 'k' || lpad(g::text, 4, '0'), '2026-12-02T00:00:00Z'
                     FROM generate_series(1, $1::int) AS g`,
                    [GUIDE_TOPIC_DEMAND_COUNT_ROWS_MAX + 1]
                );

                const counts = await repo.countSince(
                    new Date('2026-12-01T00:00:00Z')
                );

                expect(counts).toHaveLength(GUIDE_TOPIC_DEMAND_COUNT_ROWS_MAX);
                expect(counts[0]?.topicKey).toBe('k0001');
                expect(counts.at(-1)?.topicKey).toBe(
                    `k${String(GUIDE_TOPIC_DEMAND_COUNT_ROWS_MAX).padStart(4, '0')}`
                );
            });

            it('행이 없으면 빈 목록이다', async () => {
                await expect(
                    repo.countSince(new Date('2026-12-01T00:00:00Z'))
                ).resolves.toEqual([]);
            });
        });

        describe('pruneBefore', () => {
            it('기준 시각보다 앞선 행만 지우고 지운 수를 돌려준다(기준 시각의 행은 남는다)', async () => {
                await seed('old', '2026-09-01T00:00:00Z');
                await seed('old2', '2026-09-10T11:59:59Z');
                await seed('edge', '2026-09-10T12:00:00Z');
                await seed('new', '2026-12-01T00:00:00Z');
                const deleted = await repo.pruneBefore(
                    new Date('2026-09-10T12:00:00Z')
                );
                expect(deleted).toBe(2);
                const left = await repo.countSince(
                    new Date('2020-01-01T00:00:00Z')
                );
                expect(left.map(c => c.topicKey).toSorted()).toEqual([
                    'edge',
                    'new',
                ]);
            });

            it('지울 행이 없으면 0이다', async () => {
                await expect(
                    repo.pruneBefore(new Date('2020-01-01T00:00:00Z'))
                ).resolves.toBe(0);
            });
        });
    }
);
