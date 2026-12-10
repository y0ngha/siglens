import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { seedGuide } from '@/../db/scripts/seedGuide';
import { renderSql } from '@/__tests__/utils/renderSql';
import { guideEntries, guideEntryContents } from '@/shared/db/schema';
import type { SiglensDatabase } from '@/shared/db/types';

function writeSeed(
    root: string,
    slug: string,
    locale: string,
    extra = ''
): void {
    const dir = path.join(root, 'indicators', slug);
    mkdirSync(dir, { recursive: true });
    writeFileSync(
        path.join(dir, `${locale}.md`),
        `---
${locale === 'ko' ? 'category: indicators\norder: 5\nrelated: []\n' : ''}title: ${slug} ${locale}
aliases: []
summary: 요약
seoTitle: 제목
seoDescription: 설명
${extra}---

본문 ${slug}
`
    );
}

interface FakeDb {
    readonly db: SiglensDatabase;
    readonly inserted: { table: unknown; rows: Record<string, unknown>[] }[];
    /** `onConflictDoUpdate`에 넘어온 `set` 인자(insert 호출 순서). */
    readonly conflictSets: Record<string, unknown>[];
    /** `onConflictDoUpdate`에 넘어온 `setWhere` 인자(insert 호출 순서). */
    readonly conflictSetWheres: unknown[];
    /** 기존 행을 읽는 select마다 건 `where` 인자(`from` 대상 표별). */
    readonly selectWheres: { table: unknown; where: unknown }[];
}

function fakeDb(
    existing: {
        entries?: unknown[];
        contents?: unknown[];
        /** 시드가 아닌(생성) 항목 행. 항목·본문 조회 뒤 세 번째 select가 읽는다. */
        nonSeedEntries?: unknown[];
    } = {}
): FakeDb {
    let entrySelects = 0;
    const inserted: FakeDb['inserted'] = [];
    const conflictSets: Record<string, unknown>[] = [];
    const conflictSetWheres: unknown[] = [];
    const selectWheres: FakeDb['selectWheres'] = [];
    const db = {
        select: () => ({
            from: (table: unknown) => {
                const rows =
                    table === guideEntries
                        ? ((entrySelects++ === 0
                              ? existing.entries
                              : existing.nonSeedEntries) ?? [])
                        : (existing.contents ?? []);
                const query = {
                    innerJoin: () => query,
                    where: (where: unknown) => {
                        selectWheres.push({ table, where });
                        return Promise.resolve(rows);
                    },
                };
                return query;
            },
        }),
        insert: (table: unknown) => ({
            values: (rows: Record<string, unknown>[]) => {
                inserted.push({ table, rows });
                return {
                    onConflictDoUpdate: (config: {
                        set: Record<string, unknown>;
                        setWhere?: unknown;
                    }) => {
                        conflictSets.push(config.set);
                        conflictSetWheres.push(config.setWhere);
                        return Promise.resolve();
                    },
                };
            },
        }),
    } as unknown as SiglensDatabase;
    return { db, inserted, conflictSets, conflictSetWheres, selectWheres };
}

/** drizzle `sql` 템플릿을 렌더링해 `excluded.xxx` 참조를 확인한다. */
function sqlText(value: unknown): string {
    return renderSql(value).sql;
}

describe('seedGuide', () => {
    function seedRoot(): string {
        const root = mkdtempSync(path.join(tmpdir(), 'seed-guide-'));
        onTestFinished(() => rmSync(root, { recursive: true, force: true }));
        writeSeed(root, 'rsi', 'ko');
        writeSeed(root, 'rsi', 'en');
        return root;
    }

    it('빈 DB에는 항목 행을 먼저, 본문 행을 나중에 넣는다', async () => {
        const { db, inserted } = fakeDb();

        const result = await seedGuide(db, seedRoot());

        expect(inserted.map(call => call.table)).toEqual([
            guideEntries,
            guideEntryContents,
        ]);
        expect(result).toMatchObject({
            entriesUpserted: 1,
            contentsUpserted: 2,
        });
    });

    it('항목 행에 skills 기본값 [slug]를 싣는다', async () => {
        const { db, inserted } = fakeDb();

        await seedGuide(db, seedRoot());

        expect(inserted[0]!.rows[0]).toMatchObject({
            slug: 'rsi',
            category: 'indicators',
            sortOrder: 5,
            skills: ['rsi'],
        });
    });

    it('항목 행에 about·signals·demoFrom 기본값을 싣는다', async () => {
        const { db, inserted } = fakeDb();

        await seedGuide(db, seedRoot());

        expect(inserted[0]!.rows[0]).toEqual(
            expect.objectContaining({
                about: [],
                signals: [],
                demoFrom: null,
            })
        );
    });

    it('howto 항목의 about·signals·demoFrom을 행에 싣고 충돌 시 갱신한다', async () => {
        const root = seedRoot();
        const dir = path.join(root, 'howto', 'rsi-how-to-read');
        mkdirSync(dir, { recursive: true });
        writeFileSync(
            path.join(dir, 'ko.md'),
            `---
category: howto
order: 1
related: []
skills: []
about: [rsi]
signals: [rsi_oversold]
demoFrom: rsi
title: RSI 보는 법
aliases: []
summary: 요약
seoTitle: RSI 보는 법
seoDescription: 설명
---

${'가나다라마바사 '.repeat(250)}

## 시그렌즈에서 확인하는 법
`
        );
        const { db, inserted, conflictSets } = fakeDb();

        await seedGuide(db, root);

        const row = inserted[0]!.rows.find(r => r.slug === 'rsi-how-to-read');
        expect(row).toMatchObject({
            about: ['rsi'],
            signals: ['rsi_oversold'],
            demoFrom: 'rsi',
        });
        const set = conflictSets[0]!;
        expect(sqlText(set.about)).toBe('excluded.about');
        expect(sqlText(set.signals)).toBe('excluded.signals');
        expect(sqlText(set.demoFrom)).toBe('excluded.demo_from');
    });

    it('기존 행은 origin이 seed인 것만 읽고, 항목 upsert는 seed 행만 갱신한다', async () => {
        const { db, selectWheres, conflictSetWheres } = fakeDb();

        await seedGuide(db, seedRoot());

        // 항목·본문 두 조회 모두 `origin = 'seed'` 조건이 걸려 있어 생성 해설을 건드리지 않는다.
        expect(selectWheres.map(call => call.table)).toEqual([
            guideEntries,
            guideEntryContents,
            guideEntries,
        ]);
        for (const { where } of selectWheres.slice(0, 2))
            expect(renderSql(where)).toEqual({
                sql: '"guide_entries"."origin" = $1',
                params: ['seed'],
            });
        // 세 번째 조회는 시드가 아닌 행(생성 해설)의 slug를 모은다.
        expect(renderSql(selectWheres[2]?.where)).toEqual({
            sql: '"guide_entries"."origin" <> $1',
            params: ['seed'],
        });
        // 항목 upsert의 충돌 갱신은 seed 행에만 걸린다(같은 slug의 생성 행을 덮어쓰지 못한다).
        expect(renderSql(conflictSetWheres[0])).toEqual({
            sql: '"guide_entries"."origin" = $1',
            params: ['seed'],
        });
        // 본문 upsert의 충돌 갱신도 시드 항목에 딸린 행에만 걸린다.
        expect(renderSql(conflictSetWheres[1])).toEqual({
            sql: `exists (select 1 from "guide_entries" where "guide_entries"."slug" = "guide_entry_contents"."slug" and "guide_entries"."origin" = 'seed')`,
            params: [],
        });
    });

    it('생성 해설과 slug가 겹치는 시드는 적재하지 않고 경고한다', async () => {
        const root = seedRoot();
        const { db, inserted } = fakeDb({
            nonSeedEntries: [{ slug: 'rsi' }],
        });

        const result = await seedGuide(db, root);

        expect(inserted).toEqual([]);
        expect(result).toMatchObject({
            entriesUpserted: 0,
            contentsUpserted: 0,
        });
        expect(result.warnings).toContain(
            '시드 slug가 생성 해설과 겹쳐 적재하지 않음(생성 글 유지): rsi'
        );
    });

    it('이미 같은 DB에는 아무것도 쓰지 않는다', async () => {
        const root = seedRoot();
        const first = fakeDb();
        await seedGuide(first.db, root);
        const entryRow = first.inserted[0]!.rows[0]!;
        const contentRows = first.inserted[1]!.rows;

        const second = fakeDb({
            entries: [entryRow],
            contents: contentRows,
        });
        const result = await seedGuide(second.db, root);

        expect(second.inserted).toEqual([]);
        expect(result).toMatchObject({
            entriesUpserted: 0,
            contentsUpserted: 0,
        });
    });

    it('시드에 없는 DB 행은 지우지 않고 경고한다', async () => {
        const { db } = fakeDb({
            entries: [
                {
                    slug: 'legacy',
                    category: 'indicators',
                    sortOrder: 1,
                    related: [],
                    skills: [],
                    about: [],
                    signals: [],
                    demoFrom: null,
                },
            ],
        });

        const result = await seedGuide(db, seedRoot());

        expect(result.warnings).toContain(
            'DB에만 있는 행(삭제하지 않음): entry legacy'
        );
    });

    it('번역 누락은 경고로 보고한다', async () => {
        const { db } = fakeDb();

        const result = await seedGuide(db, seedRoot());

        expect(result.warnings).toContain('rsi: ja 번역이 없다 (ko로 폴백)');
    });
});
