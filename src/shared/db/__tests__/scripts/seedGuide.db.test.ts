import { drizzle } from 'drizzle-orm/postgres-js';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import postgres from 'postgres';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seedGuide } from '@/../db/scripts/seedGuide';
import * as schema from '@/shared/db/schema';
import { describeTarget } from '../../../../../db/scripts/lib/dbTarget';
import guideEntriesSql from '../../../../../drizzle/0044_guide_entries.sql?raw';
import guideHowtoSql from '../../../../../drizzle/0052_guide_howto_fields.sql?raw';
import guideOriginSql from '../../../../../drizzle/0078_guide_origin.sql?raw';

/**
 * 시드 적재가 크론이 만든 해설(`origin='generated'`)을 건드리지 않는지 진짜 Postgres에서 본다(TESTING.md#TE-55).
 * 같은 slug가 겹쳤을 때 항목·본문 upsert의 충돌 처리는 모킹된 DB로는 보이지 않는다. `TEST_DATABASE_URL`이 없으면 건너뛴다.
 *   TEST_DATABASE_URL=postgres://siglens:siglens@localhost:5435/siglens_dev yarn test seedGuide.db.test.ts
 */
const URL = process.env.TEST_DATABASE_URL;
const SCHEMA = `seed_guide_test_${process.pid}`;

const STATEMENTS = [guideEntriesSql, guideHowtoSql, guideOriginSql]
    .flatMap(sql => sql.split('--> statement-breakpoint'))
    .map(statement => statement.replaceAll('"public".', `"${SCHEMA}".`));

function writeSeed(root: string, slug: string): void {
    const dir = path.join(root, 'indicators', slug);
    mkdirSync(dir, { recursive: true });
    writeFileSync(
        path.join(dir, 'ko.md'),
        `---
category: indicators
order: 5
related: []
title: 시드 ${slug}
aliases: []
summary: 시드 요약
seoTitle: 시드 제목
seoDescription: 시드 설명
---

시드 본문 ${slug}
`
    );
}

describe.skipIf(!URL)(
    'seedGuide가 진짜 Postgres에서 생성 해설을 지킨다',
    () => {
        const admin = postgres(URL as string, { max: 1 });
        const client = postgres(URL as string, {
            max: 2,
            connection: { search_path: SCHEMA },
        });
        const db = drizzle(client, { schema });

        beforeAll(async () => {
            const target = describeTarget(URL as string);
            if (!target.isLocal || target.viaTunnel) {
                throw new Error(
                    `refusing to run against a non-local database: ${target.host}`
                );
            }
            await admin.unsafe(`CREATE SCHEMA "${SCHEMA}"`);
            await STATEMENTS.reduce(
                (previous, statement) =>
                    previous.then(() =>
                        client.unsafe(statement).then(() => {})
                    ),
                Promise.resolve()
            );
        });

        beforeEach(async () => {
            await client.unsafe(
                'TRUNCATE "guide_entry_contents", "guide_entries" CASCADE'
            );
        });

        afterAll(async () => {
            await admin?.unsafe(`DROP SCHEMA IF EXISTS "${SCHEMA}" CASCADE`);
            await client?.end();
            await admin?.end();
        });

        function seedRoot(...slugs: string[]): string {
            const root = mkdtempSync(path.join(tmpdir(), 'seed-guide-db-'));
            onTestFinished(() =>
                rmSync(root, { recursive: true, force: true })
            );
            slugs.forEach(slug => writeSeed(root, slug));
            return root;
        }

        const insertGenerated = (slug: string) =>
            client.unsafe(
                `INSERT INTO "guide_entries" (slug, category, sort_order, origin, audit_passed_at) VALUES ('${slug}', 'macro', 9999, 'generated', now());
             INSERT INTO "guide_entry_contents" (slug, locale, title, aliases, summary, seo_title, seo_description, body_md, content_hash)
             VALUES ('${slug}', 'ko', '생성 제목', ARRAY['생성 별칭'], '생성 요약', 't', 'd', '생성 본문', 'generated')`
            );

        it('생성 해설과 slug가 겹친 시드는 항목·본문을 덮어쓰지 않고 경고한다', async () => {
            await insertGenerated('cpi');

            const result = await seedGuide(db, seedRoot('cpi', 'rsi'));

            expect(result.warnings).toContain(
                '시드 slug가 생성 해설과 겹쳐 적재하지 않음(생성 글 유지): cpi'
            );
            const entries = await client.unsafe(
                `SELECT slug, category, origin, sort_order FROM "guide_entries" ORDER BY slug`
            );
            expect(
                entries.map(row => [row.slug, row.category, row.origin])
            ).toEqual([
                ['cpi', 'macro', 'generated'],
                ['rsi', 'indicators', 'seed'],
            ]);
            expect(entries[0]?.sort_order).toBe(9999);
            const [content] = await client.unsafe(
                `SELECT title, body_md, content_hash FROM "guide_entry_contents" WHERE slug = 'cpi'`
            );
            expect(content).toMatchObject({
                title: '생성 제목',
                body_md: '생성 본문',
                content_hash: 'generated',
            });
            const [seeded] = await client.unsafe(
                `SELECT title FROM "guide_entry_contents" WHERE slug = 'rsi'`
            );
            expect(seeded?.title).toBe('시드 rsi');
        });

        it('겹치지 않는 시드는 그대로 적재하고 다시 돌려도 바뀌지 않는다', async () => {
            const root = seedRoot('rsi');

            const first = await seedGuide(db, root);
            const second = await seedGuide(db, root);

            expect(first).toMatchObject({
                entriesUpserted: 1,
                contentsUpserted: 1,
            });
            expect(second).toMatchObject({
                entriesUpserted: 0,
                contentsUpserted: 0,
            });
        });
    }
);
