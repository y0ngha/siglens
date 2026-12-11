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
import * as schema from '@/shared/db/schema';
import { defined } from '@/shared/test-utils/defined';
import { describeTarget } from '../../../../db/scripts/lib/dbTarget';
import guideEntriesSql from '../../../../drizzle/0044_guide_entries.sql?raw';
import guideHowtoSql from '../../../../drizzle/0052_guide_howto_fields.sql?raw';
import guideOriginSql from '../../../../drizzle/0078_guide_origin.sql?raw';
import { DrizzleGeneratedGuideRepository } from '../api/generatedGuideRepository';
import type { GeneratedGuideInput } from '../lib/buildGeneratedGuide';
import { normalizeExplainerName } from '../lib/explainerTopicNames';

vi.mock('server-only', () => ({}));

/**
 * 생성 해설 저장소를 진짜 Postgres에서 본다(TESTING.md#TE-55). 시드 행과 생성 행이 한 표에 섞여 있을 때의 구분(`origin`),
 * slug 충돌 시 덮어쓰지 않는 insert, 주 1편 한도의 기준 날짜(`generated_at`), 내리기가 생성 행에만 먹는 조건,
 * 시도 횟수의 증가는 모킹된 DB로는 보이지 않는다. `TEST_DATABASE_URL`이 없으면 건너뛴다. 로컬 실행:
 *   TEST_DATABASE_URL=postgres://siglens:siglens@localhost:5435/siglens_dev yarn test generatedGuideRepository.db.test.ts
 * 접속 대상이 로컬이 아니면 거부하고, 임시 스키마에 실제 마이그레이션 `0044`·`0052`·`0078`을 차례로 적용한 뒤 끝나면 지운다.
 */
const URL = process.env.TEST_DATABASE_URL;
const SCHEMA = `generated_guide_test_${process.pid}`;

const STATEMENTS = [guideEntriesSql, guideHowtoSql, guideOriginSql]
    .flatMap(sql => sql.split('--> statement-breakpoint'))
    .map(statement => statement.replaceAll('"public".', `"${SCHEMA}".`));

const NOW = new Date('2026-12-14T04:30:00Z');
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000);

function guide(
    overrides: Partial<GeneratedGuideInput> = {}
): GeneratedGuideInput {
    return {
        slug: 'cpi',
        title: '소비자물가지수(CPI)란',
        aliases: ['CPI', '소비자물가지수'],
        summary: '요약이에요.',
        seoTitle: '소비자물가지수(CPI)란',
        seoDescription: '요약이에요.',
        bodyMd: '## 본문\n\n내용이에요.',
        related: [],
        generation: {
            model: 'deepseek-v4.1-pro',
            promptVersions: { write: 'w', verify: 'v' },
            sources: [],
            truncatedSourceIds: [],
            audit: null,
            softIssues: [],
        },
        ...overrides,
    };
}

describe.skipIf(!URL)(
    '생성 해설 저장소가 진짜 Postgres에서 규칙대로 동작한다',
    () => {
        const admin = postgres(URL as string, { max: 1 });
        const client = postgres(URL as string, {
            max: 2,
            connection: { search_path: SCHEMA },
        });
        const repo = new DrizzleGeneratedGuideRepository(
            drizzle(client, { schema })
        );

        const seedSeedRow = (slug: string) =>
            client.unsafe(
                `INSERT INTO "guide_entries" (slug, category, sort_order) VALUES ('${slug}', 'indicators', 1);
             INSERT INTO "guide_entry_contents" (slug, locale, title, aliases, summary, seo_title, seo_description, body_md, content_hash)
             VALUES ('${slug}', 'ko', '${slug} 제목', ARRAY['${slug} 별칭'], 's', 't', 'd', 'b', 'h')`
            );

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
                'TRUNCATE "guide_entry_contents", "guide_entries", "explainer_attempts" CASCADE'
            );
        });

        afterAll(async () => {
            await admin?.unsafe(`DROP SCHEMA IF EXISTS "${SCHEMA}" CASCADE`);
            await client?.end();
            await admin?.end();
        });

        describe('insertGenerated', () => {
            it('항목 행(macro·generated)과 ko 본문 행을 한 번에 넣는다', async () => {
                const written = await repo.insertGenerated({
                    guide: guide(),
                    auditPassedAt: NOW,
                    now: NOW,
                });

                expect(written).toBe(true);
                const [entry] = await client.unsafe(
                    `SELECT category, origin, generated_at, audit_passed_at, unpublished_at, generation FROM "guide_entries" WHERE slug = 'cpi'`
                );
                expect(entry).toMatchObject({
                    category: 'macro',
                    origin: 'generated',
                    unpublished_at: null,
                });
                expect(
                    new Date(
                        defined(entry).generated_at as string
                    ).toISOString()
                ).toBe(NOW.toISOString());
                expect(
                    new Date(
                        defined(entry).audit_passed_at as string
                    ).toISOString()
                ).toBe(NOW.toISOString());
                expect(defined(entry).generation).toMatchObject({
                    model: 'deepseek-v4.1-pro',
                });
                const [content] = await client.unsafe(
                    `SELECT locale, title, aliases, body_md FROM "guide_entry_contents" WHERE slug = 'cpi'`
                );
                expect(content).toMatchObject({
                    locale: 'ko',
                    title: '소비자물가지수(CPI)란',
                    aliases: ['CPI', '소비자물가지수'],
                    body_md: '## 본문\n\n내용이에요.',
                });
            });

            it('related를 항목 행에 저장한다', async () => {
                await repo.insertGenerated({
                    guide: guide({ related: ['pce', 'ppi'] }),
                    auditPassedAt: NOW,
                    now: NOW,
                });

                const [entry] = await client.unsafe(
                    `SELECT related FROM "guide_entries" WHERE slug = 'cpi'`
                );
                expect(defined(entry).related).toEqual(['pce', 'ppi']);
            });

            it('감사를 통과하지 못하면 audit_passed_at이 비어 공개되지 않는다', async () => {
                await repo.insertGenerated({
                    guide: guide(),
                    auditPassedAt: null,
                    now: NOW,
                });

                const [entry] = await client.unsafe(
                    `SELECT audit_passed_at FROM "guide_entries" WHERE slug = 'cpi'`
                );
                expect(defined(entry).audit_passed_at).toBeNull();
            });

            it('slug가 이미 있으면(시드 행이든 이전 생성 행이든) 아무것도 덮어쓰지 않고 false다', async () => {
                await seedSeedRow('cpi');

                const written = await repo.insertGenerated({
                    guide: guide(),
                    auditPassedAt: NOW,
                    now: NOW,
                });

                expect(written).toBe(false);
                const [entry] = await client.unsafe(
                    `SELECT origin, category FROM "guide_entries" WHERE slug = 'cpi'`
                );
                expect(entry).toMatchObject({
                    origin: 'seed',
                    category: 'indicators',
                });
                const [{ count }] = await client.unsafe(
                    `SELECT count(*)::int AS count FROM "guide_entry_contents" WHERE slug = 'cpi'`
                );
                expect(count).toBe(1);
            });

            it('본문 행 쓰기가 실패하면 항목 행도 남지 않는다(한 트랜잭션)', async () => {
                await expect(
                    repo.insertGenerated({
                        guide: guide({ title: null as unknown as string }),
                        auditPassedAt: NOW,
                        now: NOW,
                    })
                ).rejects.toThrow();

                const [{ count }] = await client.unsafe(
                    'SELECT count(*)::int AS count FROM "guide_entries"'
                );
                expect(count).toBe(0);
            });
        });

        describe('listRecentGeneratedBodies', () => {
            it('생성 해설의 본문만 최신 먼저, 상한까지 돌려준다(시드 행 제외, 내린 글·감사 미통과 글 포함)', async () => {
                await seedSeedRow('rsi');
                await repo.insertGenerated({
                    guide: guide({
                        slug: 'oldest',
                        bodyMd: '가장 오래된 본문',
                    }),
                    auditPassedAt: NOW,
                    now: daysAgo(30),
                });
                await repo.insertGenerated({
                    guide: guide({ slug: 'gone', bodyMd: '내린 글 본문' }),
                    auditPassedAt: NOW,
                    now: daysAgo(20),
                });
                await repo.unpublish('gone', NOW);
                await repo.insertGenerated({
                    guide: guide({
                        slug: 'failed',
                        bodyMd: '감사 미통과 본문',
                    }),
                    auditPassedAt: null,
                    now: daysAgo(10),
                });

                await expect(
                    repo.listRecentGeneratedBodies(10)
                ).resolves.toEqual([
                    '감사 미통과 본문',
                    '내린 글 본문',
                    '가장 오래된 본문',
                ]);
                await expect(
                    repo.listRecentGeneratedBodies(2)
                ).resolves.toEqual(['감사 미통과 본문', '내린 글 본문']);
            });
        });

        describe('setRelated', () => {
            it('생성 해설의 related를 바꾸고 updated_at은 그대로 둔다', async () => {
                await repo.insertGenerated({
                    guide: guide(),
                    auditPassedAt: NOW,
                    now: NOW,
                });

                await expect(
                    repo.setRelated('cpi', ['pce', 'ppi'])
                ).resolves.toBe(true);

                const [entry] = await client.unsafe(
                    `SELECT related, updated_at FROM "guide_entries" WHERE slug = 'cpi'`
                );
                expect(defined(entry).related).toEqual(['pce', 'ppi']);
                expect(
                    new Date(defined(entry).updated_at as string).toISOString()
                ).toBe(NOW.toISOString());
            });

            it('값이 이미 같으면 false다', async () => {
                await repo.insertGenerated({
                    guide: guide({ related: ['pce'] }),
                    auditPassedAt: NOW,
                    now: NOW,
                });

                await expect(repo.setRelated('cpi', ['pce'])).resolves.toBe(
                    false
                );
            });

            it('빈 배열로도 바꾼다', async () => {
                await repo.insertGenerated({
                    guide: guide({ related: ['pce'] }),
                    auditPassedAt: NOW,
                    now: NOW,
                });

                await expect(repo.setRelated('cpi', [])).resolves.toBe(true);
            });

            it('시드 행은 건드리지 않는다', async () => {
                await seedSeedRow('cpi');

                await expect(repo.setRelated('cpi', ['pce'])).resolves.toBe(
                    false
                );

                const [entry] = await client.unsafe(
                    `SELECT related FROM "guide_entries" WHERE slug = 'cpi'`
                );
                expect(defined(entry).related).toEqual([]);
            });
        });

        describe('unpublish', () => {
            it('생성 해설을 내리고 행은 남긴다', async () => {
                await repo.insertGenerated({
                    guide: guide(),
                    auditPassedAt: NOW,
                    now: NOW,
                });

                await expect(repo.unpublish('cpi', NOW)).resolves.toBe(true);

                const [entry] = await client.unsafe(
                    `SELECT unpublished_at FROM "guide_entries" WHERE slug = 'cpi'`
                );
                expect(defined(entry).unpublished_at).not.toBeNull();
            });

            it('이미 내린 글은 false다(다시 내려도 시각을 바꾸지 않는다)', async () => {
                await repo.insertGenerated({
                    guide: guide(),
                    auditPassedAt: NOW,
                    now: NOW,
                });
                await repo.unpublish('cpi', daysAgo(2));

                await expect(repo.unpublish('cpi', NOW)).resolves.toBe(false);

                const [entry] = await client.unsafe(
                    `SELECT unpublished_at FROM "guide_entries" WHERE slug = 'cpi'`
                );
                expect(
                    new Date(
                        defined(entry).unpublished_at as string
                    ).toISOString()
                ).toBe(daysAgo(2).toISOString());
            });

            it('시드 글은 내리지 못한다', async () => {
                await seedSeedRow('rsi');

                await expect(repo.unpublish('rsi', NOW)).resolves.toBe(false);

                const [entry] = await client.unsafe(
                    `SELECT unpublished_at FROM "guide_entries" WHERE slug = 'rsi'`
                );
                expect(defined(entry).unpublished_at).toBeNull();
            });

            it('없는 slug는 false다', async () => {
                await expect(repo.unpublish('nope', NOW)).resolves.toBe(false);
            });
        });

        describe('listPublishedSince', () => {
            it('기간 안에 만들었고 감사를 통과했으며 내리지 않은 생성 해설만 최신 먼저 돌려준다', async () => {
                await seedSeedRow('rsi');
                await repo.insertGenerated({
                    guide: guide({ slug: 'older', title: '오래된 글' }),
                    auditPassedAt: NOW,
                    now: daysAgo(5),
                });
                await repo.insertGenerated({
                    guide: guide({ slug: 'newer', title: '새 글' }),
                    auditPassedAt: NOW,
                    now: daysAgo(1),
                });
                await repo.insertGenerated({
                    guide: guide({ slug: 'failed-audit' }),
                    auditPassedAt: null,
                    now: daysAgo(1),
                });
                await repo.insertGenerated({
                    guide: guide({ slug: 'ancient' }),
                    auditPassedAt: NOW,
                    now: daysAgo(30),
                });
                await repo.insertGenerated({
                    guide: guide({ slug: 'removed' }),
                    auditPassedAt: NOW,
                    now: daysAgo(2),
                });
                await repo.unpublish('removed', NOW);

                const items = await repo.listPublishedSince(daysAgo(7));

                expect(items.map(item => [item.slug, item.title])).toEqual([
                    ['newer', '새 글'],
                    ['older', '오래된 글'],
                ]);
                expect(items[0]?.generatedAt.toISOString()).toBe(
                    daysAgo(1).toISOString()
                );
            });
        });

        describe('listNoindexSince', () => {
            const seoGuide = (
                slug: string,
                reasons: string[]
            ): GeneratedGuideInput => {
                const base = guide({ slug });
                return {
                    ...base,
                    generation: {
                        ...base.generation,
                        seo: { reasons, similarity: null },
                    },
                };
            };

            it('감사를 통과했고 내리지 않았으며 SEO 이유가 있는 글만 돌려준다', async () => {
                await seedSeedRow('rsi');
                await repo.insertGenerated({
                    guide: seoGuide('thin', ['description_length']),
                    auditPassedAt: NOW,
                    now: daysAgo(1),
                });
                await repo.insertGenerated({
                    guide: seoGuide('clean', []),
                    auditPassedAt: NOW,
                    now: daysAgo(1),
                });
                await repo.insertGenerated({
                    guide: guide({ slug: 'unchecked' }),
                    auditPassedAt: NOW,
                    now: daysAgo(1),
                });
                await repo.insertGenerated({
                    guide: seoGuide('private', ['too_similar']),
                    auditPassedAt: null,
                    now: daysAgo(1),
                });
                await repo.insertGenerated({
                    guide: seoGuide('removed', ['too_similar']),
                    auditPassedAt: NOW,
                    now: daysAgo(1),
                });
                await repo.unpublish('removed', NOW);
                await repo.insertGenerated({
                    guide: seoGuide('ancient', ['too_similar']),
                    auditPassedAt: NOW,
                    now: daysAgo(30),
                });

                const items = await repo.listNoindexSince(daysAgo(7));

                expect(items.map(item => item.slug)).toEqual(['thin']);
            });
        });

        describe('loadExistingNames', () => {
            it('출처·공개 여부와 무관하게 모든 slug와 정규화한 ko 제목·별칭을 돌려준다', async () => {
                await seedSeedRow('rsi');
                await repo.insertGenerated({
                    guide: guide({ slug: 'gone', title: 'CPI (내린 글)' }),
                    auditPassedAt: NOW,
                    now: NOW,
                });
                await repo.unpublish('gone', NOW);

                const existing = await repo.loadExistingNames();

                expect([...existing.slugs].toSorted()).toEqual(['gone', 'rsi']);
                expect(
                    existing.names.has(normalizeExplainerName('rsi 제목'))
                ).toBe(true);
                expect(
                    existing.names.has(normalizeExplainerName('rsi 별칭'))
                ).toBe(true);
                expect(
                    existing.names.has(normalizeExplainerName('CPI (내린 글)'))
                ).toBe(true);
            });
        });

        describe('recordAttempt / loadAttempts', () => {
            it('시도마다 횟수가 늘고 결과·사유는 마지막 값으로 덮인다', async () => {
                await repo.recordAttempt(
                    'cpi',
                    'no_sources',
                    ['a'],
                    daysAgo(2)
                );
                await repo.recordAttempt('cpi', 'rejected', ['b', 'c'], NOW);
                await repo.recordAttempt('fomc', 'error', [], NOW);

                const attempts = await repo.loadAttempts();
                const [row] = await client.unsafe(
                    `SELECT attempts, last_outcome, last_reasons FROM "explainer_attempts" WHERE topic_key = 'cpi'`
                );

                expect(Object.fromEntries(attempts)).toEqual({
                    cpi: 2,
                    fomc: 1,
                });
                expect(row).toMatchObject({
                    attempts: 2,
                    last_outcome: 'rejected',
                    last_reasons: ['b', 'c'],
                });
            });

            it('사유는 다섯 줄·줄당 300자로 자른다', async () => {
                await repo.recordAttempt(
                    'cpi',
                    'rejected',
                    Array.from({ length: 8 }, () => 'x'.repeat(500)),
                    NOW
                );

                const [row] = await client.unsafe(
                    `SELECT last_reasons FROM "explainer_attempts" WHERE topic_key = 'cpi'`
                );
                const reasons = defined(row).last_reasons as string[];
                expect(reasons).toHaveLength(5);
                expect(reasons.every(reason => reason.length === 300)).toBe(
                    true
                );
            });
        });
    }
);
