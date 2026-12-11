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
import { LOCALES } from '@/shared/i18n/locales';
import { describeTarget } from '../../../../db/scripts/lib/dbTarget';
import migrationSql from '../../../../drizzle/0071_market_articles.sql?raw';
import { DrizzleMarketArticleRepository } from '../api/marketArticleRepository';
import type { MarketArticleUpsertInput } from '../model';
import {
    KR_FIXTURE_SOURCES,
    KR_LONG_NARRATIVE,
    buildKrCloseSnapshot,
    buildKrPreopenSnapshot,
} from './fixtures/krSnapshots';
import {
    FIXTURE_NARRATIVE,
    FIXTURE_SOURCES,
    buildUsCloseSnapshot,
} from './fixtures/usCloseSnapshot';
import {
    FIXTURE_PREOPEN_NARRATIVE,
    FIXTURE_PREOPEN_SOURCES,
    buildUsPreopenSnapshot,
} from './fixtures/usPreopenSnapshot';

vi.mock('server-only', () => ({}));

/**
 * 시장 글 저장소(`market_articles`)를 진짜 Postgres에서 본다(TESTING.md#TE-55). 충돌 갱신(`ON CONFLICT ... WHERE`),
 * "발행된 글을 되돌리지 않는다", 세션 날짜 경계, CHECK는 모킹된 DB로는 보이지 않는다.
 * `TEST_DATABASE_URL`이 없으면 건너뛴다. 로컬 실행:
 *   yarn db:dev:up
 *   TEST_DATABASE_URL=postgres://siglens:siglens@localhost:5435/siglens_dev yarn test marketArticleRepository.db.test.ts
 * 접속 대상이 로컬이 아니면 거부하고, 임시 스키마에 `0071_market_articles.sql`을 적용한 뒤 끝나면 스키마를 지운다.
 * 마이그레이션이 쓰는 `content_locale` 타입은 임시 스키마에 같은 값으로 만든다(공용 스키마에 기대지 않는다).
 */
const URL = process.env.TEST_DATABASE_URL;
const SCHEMA = `market_articles_test_${process.pid}`;

const MIGRATION_STATEMENTS = migrationSql.split('--> statement-breakpoint');

/** 세션 날짜 `date`의 발행된 글. 날짜 문자열이 slug·세션 날짜·스냅샷에 모두 들어간다. */
function published(
    date: string,
    overrides: Partial<MarketArticleUpsertInput> = {}
): MarketArticleUpsertInput {
    return {
        kind: 'close',
        market: 'us',
        slug: date,
        locale: 'ko',
        sessionDate: date,
        title: `${date} 미국 증시 마감`,
        summary: FIXTURE_NARRATIVE.summary,
        narrative: FIXTURE_NARRATIVE,
        data: buildUsCloseSnapshot({ sessionDate: date }),
        sources: FIXTURE_SOURCES,
        status: 'published',
        verification: {
            attempts: [{ check: { ok: true, problems: [] }, review: null }],
        },
        model: 'deepseek-v4.1-pro',
        promptVersion: 'market-wrap-1',
        indexable: true,
        attempts: 1,
        publishedAt: new Date('2026-12-09T21:41:07.123Z'),
        ...overrides,
    };
}

/** 세션 날짜 `date`의 발행된 장 시작 전 글. 같은 날짜의 마감 글과 `slug`가 같다. */
function preopenPublished(
    date: string,
    overrides: Partial<MarketArticleUpsertInput> = {}
): MarketArticleUpsertInput {
    return published(date, {
        kind: 'preopen',
        title: `${date} 미국 증시 개장 전`,
        summary: FIXTURE_PREOPEN_NARRATIVE.summary,
        narrative: FIXTURE_PREOPEN_NARRATIVE,
        data: buildUsPreopenSnapshot({ sessionDate: date }),
        sources: FIXTURE_PREOPEN_SOURCES,
        ...overrides,
    });
}

/** 세션 날짜 `date`의 발행된 한국 장 마감 글. 같은 날짜의 미국 글과 `slug`가 같고 `market`만 다르다. */
function krPublished(
    date: string,
    overrides: Partial<MarketArticleUpsertInput> = {}
): MarketArticleUpsertInput {
    return published(date, {
        market: 'kr',
        title: `${date} 코스피 마감`,
        summary: KR_LONG_NARRATIVE.summary,
        narrative: KR_LONG_NARRATIVE,
        data: buildKrCloseSnapshot({ sessionDate: date }),
        sources: KR_FIXTURE_SOURCES,
        ...overrides,
    });
}

/** 세션 날짜 `date`의 발행된 한국 장 시작 전 글. */
function krPreopenPublished(
    date: string,
    overrides: Partial<MarketArticleUpsertInput> = {}
): MarketArticleUpsertInput {
    return krPublished(date, {
        kind: 'preopen',
        title: `${date} 코스피 개장 전`,
        data: buildKrPreopenSnapshot({ sessionDate: date }),
        ...overrides,
    });
}

const failed = (
    date: string,
    overrides: Partial<MarketArticleUpsertInput> = {}
): MarketArticleUpsertInput =>
    published(date, {
        status: 'failed',
        summary: null,
        narrative: null,
        model: null,
        promptVersion: null,
        indexable: false,
        publishedAt: null,
        attempts: 1,
        ...overrides,
    });

const dataOnly = (date: string): MarketArticleUpsertInput =>
    failed(date, { status: 'data_only', attempts: 2 });

describe.skipIf(!URL)(
    '시장 글 저장소가 진짜 Postgres에서 규칙대로 동작한다',
    () => {
        const admin = postgres(URL as string, { max: 1 });
        const client = postgres(URL as string, {
            max: 2,
            connection: { search_path: SCHEMA },
        });
        const repo = new DrizzleMarketArticleRepository(
            drizzle(client, { schema })
        );
        const key = (slug: string) => ({
            kind: 'close' as const,
            market: 'us' as const,
            slug,
            locale: 'ko' as const,
        });

        beforeAll(async () => {
            const target = describeTarget(URL as string);
            if (!target.isLocal || target.viaTunnel) {
                throw new Error(
                    `refusing to run against a non-local database: ${target.host}`
                );
            }
            await admin.unsafe(`CREATE SCHEMA "${SCHEMA}"`);
            await client.unsafe(
                `CREATE TYPE "content_locale" AS ENUM (${LOCALES.map(l => `'${l}'`).join(',')})`
            );
            await MIGRATION_STATEMENTS.reduce(
                (previous, statement) =>
                    previous.then(() =>
                        client.unsafe(statement).then(() => {})
                    ),
                Promise.resolve()
            );
        });

        beforeEach(async () => {
            await client.unsafe('TRUNCATE "market_articles"');
        });

        afterAll(async () => {
            await admin?.unsafe(`DROP SCHEMA IF EXISTS "${SCHEMA}" CASCADE`);
            await client?.end();
            await admin?.end();
        });

        describe('upsert와 findBySlug', () => {
            it('새 글을 쓰고 같은 모양으로 읽는다(날짜는 ISO 문자열)', async () => {
                await expect(
                    repo.upsert(published('2026-12-09'))
                ).resolves.toBe(true);
                const record = await repo.findBySlug(key('2026-12-09'));
                expect(record).toMatchObject({
                    slug: '2026-12-09',
                    sessionDate: '2026-12-09',
                    status: 'published',
                    indexable: true,
                    attempts: 1,
                    publishedAt: '2026-12-09T21:41:07.123Z',
                    narrative: FIXTURE_NARRATIVE,
                    sources: FIXTURE_SOURCES,
                });
                expect(record?.data).toEqual(
                    buildUsCloseSnapshot({ sessionDate: '2026-12-09' })
                );
            });

            it('없는 키는 null이다(다른 로케일·종류·slug 모두)', async () => {
                await repo.upsert(published('2026-12-09'));
                await expect(
                    repo.findBySlug(key('2026-12-08'))
                ).resolves.toBeNull();
                await expect(
                    repo.findBySlug({ ...key('2026-12-09'), locale: 'en' })
                ).resolves.toBeNull();
                await expect(
                    repo.findBySlug({ ...key('2026-12-09'), kind: 'preopen' })
                ).resolves.toBeNull();
            });

            it('같은 키로 다시 쓰면 한 행만 남고 실패 행은 재시도 결과로 갱신된다', async () => {
                await repo.upsert(failed('2026-12-09'));
                const snapshot = () =>
                    client<
                        {
                            id: string;
                            status: string;
                            created: number;
                            updated: number;
                        }[]
                    >`SELECT id, status,
                    extract(epoch FROM created_at)::float8 AS created,
                    extract(epoch FROM updated_at)::float8 AS updated
                  FROM market_articles`;
                // 실시간 대기 대신 기존 행의 시각을 과거로 돌려 updated_at이 갱신됐는지 구분한다.
                await client`UPDATE market_articles
                    SET created_at = created_at - interval '1 minute',
                        updated_at = updated_at - interval '1 minute'`;
                const [before] = await snapshot();

                await expect(
                    repo.upsert(published('2026-12-09', { attempts: 2 }))
                ).resolves.toBe(true);

                const rows = await snapshot();
                expect(rows).toHaveLength(1);
                expect(rows[0]?.status).toBe('published');
                expect(rows[0]?.id).toBe(before?.id);
                expect(rows[0]?.created).toBe(before?.created);
                expect(rows[0]?.updated).toBeGreaterThan(
                    before?.updated ?? Infinity
                );
                const record = await repo.findBySlug(key('2026-12-09'));
                expect(record?.attempts).toBe(2);
                expect(record?.narrative).toEqual(FIXTURE_NARRATIVE);
            });

            it('다른 로케일은 같은 slug여도 다른 행이다', async () => {
                await repo.upsert(published('2026-12-09'));
                await repo.upsert(published('2026-12-09', { locale: 'en' }));
                const [count] = await client<
                    { n: number }[]
                >`SELECT count(*)::int AS n FROM market_articles`;
                expect(count?.n).toBe(2);
            });

            it('발행된 글을 data_only나 failed로 되돌리지 않는다', async () => {
                await repo.upsert(published('2026-12-09'));
                await expect(repo.upsert(dataOnly('2026-12-09'))).resolves.toBe(
                    false
                );
                await expect(repo.upsert(failed('2026-12-09'))).resolves.toBe(
                    false
                );
                const record = await repo.findBySlug(key('2026-12-09'));
                expect(record?.status).toBe('published');
                expect(record?.narrative).toEqual(FIXTURE_NARRATIVE);
                expect(record?.attempts).toBe(1);
            });

            it('attempts는 낮아지지 않는다(순서가 뒤바뀐 쓰기)', async () => {
                await repo.upsert(dataOnly('2026-12-09'));
                await repo.upsert(failed('2026-12-09', { attempts: 1 }));
                expect(
                    (await repo.findBySlug(key('2026-12-09')))?.attempts
                ).toBe(2);
                await repo.upsert(failed('2026-12-09', { attempts: 3 }));
                expect(
                    (await repo.findBySlug(key('2026-12-09')))?.attempts
                ).toBe(3);
            });

            it('발행된 글을 다시 발행하는 것은 허용한다(제목·색인 갱신)', async () => {
                await repo.upsert(published('2026-12-09'));
                await expect(
                    repo.upsert(
                        published('2026-12-09', {
                            title: '고친 제목',
                            indexable: false,
                        })
                    )
                ).resolves.toBe(true);
                const record = await repo.findBySlug(key('2026-12-09'));
                expect(record?.title).toBe('고친 제목');
                expect(record?.indexable).toBe(false);
            });

            it('data_only 행은 failed로도, 발행으로도 갱신된다', async () => {
                await repo.upsert(dataOnly('2026-12-09'));
                await expect(repo.upsert(failed('2026-12-09'))).resolves.toBe(
                    true
                );
                await expect(
                    repo.upsert(published('2026-12-09'))
                ).resolves.toBe(true);
                expect((await repo.findBySlug(key('2026-12-09')))?.status).toBe(
                    'published'
                );
            });

            it('허용되지 않은 상태·종류·시장은 CHECK가 막는다', async () => {
                const insert = (kind: string, market: string, status: string) =>
                    client.unsafe(
                        `INSERT INTO market_articles (kind, market, slug, session_date, title, data, status)
                     VALUES ('${kind}', '${market}', 'x', '2026-12-09', 't', '{}', '${status}')`
                    );
                await expect(
                    insert('close', 'us', 'draft')
                ).rejects.toMatchObject({
                    code: '23514',
                });
                await expect(
                    insert('weekly', 'us', 'published')
                ).rejects.toMatchObject({ code: '23514' });
                await expect(
                    insert('close', 'jp', 'published')
                ).rejects.toMatchObject({ code: '23514' });
            });
        });

        describe('findPreviousPublished', () => {
            beforeEach(async () => {
                await repo.upsert(published('2026-12-04'));
                await repo.upsert(dataOnly('2026-12-07'));
                await repo.upsert(failed('2026-12-08'));
                await repo.upsert(published('2026-12-09'));
                await repo.upsert(published('2026-12-09', { locale: 'en' }));
                await repo.upsert(published('2026-12-10', { locale: 'en' }));
            });

            it('앞선 세션 중 가장 최근 발행 글을 돌려준다', async () => {
                expect(
                    (await repo.findPreviousPublished('2026-12-10'))?.slug
                ).toBe('2026-12-09');
            });

            it('data_only·failed는 건너뛰고 자기 자신은 포함하지 않는다(경계는 미만)', async () => {
                expect(
                    (await repo.findPreviousPublished('2026-12-09'))?.slug
                ).toBe('2026-12-04');
            });

            it('앞선 발행 글이 없으면 null이다', async () => {
                await expect(
                    repo.findPreviousPublished('2026-12-04')
                ).resolves.toBeNull();
            });

            it('범위(로케일)를 지키고, 지정하면 그 범위를 읽는다', async () => {
                const english = await repo.findPreviousPublished('2026-12-11', {
                    kind: 'close',
                    market: 'us',
                    locale: 'en',
                });
                expect(english?.slug).toBe('2026-12-10');
                expect(english?.locale).toBe('en');
                expect(
                    (await repo.findPreviousPublished('2026-12-11'))?.locale
                ).toBe('ko');
            });
        });

        describe('listRecent', () => {
            beforeEach(async () => {
                await repo.upsert(published('2026-12-03'));
                await repo.upsert(dataOnly('2026-12-04'));
                await repo.upsert(failed('2026-12-07'));
                await repo.upsert(published('2026-12-09'));
                await repo.upsert(published('2026-12-10', { locale: 'en' }));
                await repo.upsert(published('2026-12-11', { kind: 'preopen' }));
            });

            it('published와 data_only를 세션 날짜 역순으로, failed·다른 범위는 빼고 돌려준다', async () => {
                const items = await repo.listRecent(10);
                expect(items.map(item => item.slug)).toEqual([
                    '2026-12-09',
                    '2026-12-04',
                    '2026-12-03',
                ]);
            });

            it('limit만큼만 최신부터 자른다', async () => {
                expect(
                    (await repo.listRecent(2)).map(item => item.slug)
                ).toEqual(['2026-12-09', '2026-12-04']);
            });

            it('표 스냅샷·출처·검증 기록 없이 읽고 서술은 싣는다', async () => {
                const [latest] = await repo.listRecent(1);
                expect(latest).not.toHaveProperty('data');
                expect(latest).not.toHaveProperty('sources');
                expect(latest).not.toHaveProperty('verification');
                expect(latest?.narrative).toEqual(FIXTURE_NARRATIVE);
            });

            it('data_only 행은 서술이 null이다', async () => {
                const items = await repo.listRecent(10);
                expect(
                    items.find(item => item.slug === '2026-12-04')?.narrative
                ).toBeNull();
            });
        });

        describe('listIndexableSince', () => {
            beforeEach(async () => {
                await repo.upsert(published('2026-10-09'));
                await repo.upsert(published('2026-10-10'));
                await repo.upsert(
                    published('2026-10-13', { indexable: false })
                );
                await repo.upsert(dataOnly('2026-10-14'));
                await repo.upsert(published('2026-10-15', { locale: 'en' }));
                await repo.upsert(published('2026-12-09'));
            });

            it('색인 대상 발행 글만 날짜 역순으로 돌려주고 기준일은 포함한다', async () => {
                const entries = await repo.listIndexableSince('2026-10-10');
                expect(entries.map(entry => entry.slug)).toEqual([
                    '2026-12-09',
                    '2026-10-10',
                ]);
            });

            it('기준일 하루 전 글은 빠진다(경계 바로 바깥)', async () => {
                const entries = await repo.listIndexableSince('2026-10-11');
                expect(entries.map(entry => entry.slug)).toEqual([
                    '2026-12-09',
                ]);
            });

            it('사이트맵 한 줄에 필요한 값만 ISO 문자열로 돌려준다', async () => {
                const [latest] = await repo.listIndexableSince('2026-12-01');
                expect(Object.keys(latest ?? {}).toSorted()).toEqual([
                    'kind',
                    'market',
                    'publishedAt',
                    'sessionDate',
                    'slug',
                    'updatedAt',
                ]);
                expect(latest?.kind).toBe('close');
                expect(latest?.publishedAt).toBe('2026-12-09T21:41:07.123Z');
                expect(latest?.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
            });
        });

        describe('listRecentPublishedAcrossKinds', () => {
            const NOW = new Date('2026-12-11T00:00:00Z');
            const hoursAgo = (hours: number) =>
                new Date(NOW.getTime() - hours * 3_600_000);

            it('발행 시각이 창 안인 발행 글을 종류·시장 무관하게 최근 발행 순으로 돌려준다', async () => {
                await repo.upsert(
                    published('2026-12-10', { publishedAt: hoursAgo(20) })
                );
                await repo.upsert(
                    preopenPublished('2026-12-10', {
                        publishedAt: hoursAgo(2),
                    })
                );
                await repo.upsert(
                    krPublished('2026-12-10', { publishedAt: hoursAgo(10) })
                );

                const rows = await repo.listRecentPublishedAcrossKinds(
                    hoursAgo(36),
                    10
                );

                expect(rows.map(row => [row.market, row.kind])).toEqual([
                    ['us', 'preopen'],
                    ['kr', 'close'],
                    ['us', 'close'],
                ]);
                expect(rows[0]?.narrative).not.toBeNull();
            });

            it('창 밖의 글, 발행하지 않은 글(data_only·failed), 다른 로케일은 뺀다', async () => {
                await repo.upsert(
                    published('2026-12-08', { publishedAt: hoursAgo(40) })
                );
                await repo.upsert({
                    ...dataOnly('2026-12-10'),
                    publishedAt: hoursAgo(1),
                });
                await repo.upsert(failed('2026-12-09'));
                await repo.upsert(
                    published('2026-12-10', {
                        locale: 'en',
                        publishedAt: hoursAgo(1),
                    })
                );

                await expect(
                    repo.listRecentPublishedAcrossKinds(hoursAgo(36), 10)
                ).resolves.toEqual([]);
            });

            it('창 경계는 포함이고 limit만큼만 읽는다', async () => {
                await repo.upsert(
                    published('2026-12-09', { publishedAt: hoursAgo(36) })
                );
                await repo.upsert(
                    krPublished('2026-12-10', { publishedAt: hoursAgo(1) })
                );

                const all = await repo.listRecentPublishedAcrossKinds(
                    hoursAgo(36),
                    10
                );
                const one = await repo.listRecentPublishedAcrossKinds(
                    hoursAgo(36),
                    1
                );

                expect(all).toHaveLength(2);
                expect(one.map(row => row.market)).toEqual(['kr']);
            });
        });

        describe('listWeeklyRows', () => {
            beforeEach(async () => {
                await repo.upsert(published('2026-12-01'));
                await repo.upsert(published('2026-12-08'));
                await repo.upsert(preopenPublished('2026-12-08'));
                await repo.upsert(
                    published('2026-12-09', { indexable: false })
                );
                await repo.upsert(dataOnly('2026-12-10'));
                await repo.upsert(failed('2026-12-11'));
                await repo.upsert(published('2026-12-09', { locale: 'en' }));
            });

            it('기준일 이후의 published·data_only를 두 종류 모두, failed와 다른 로케일은 빼고 돌려준다', async () => {
                const rows = await repo.listWeeklyRows('2026-12-08');

                expect(
                    rows.map(row => [row.kind, row.sessionDate, row.status])
                ).toEqual([
                    ['close', '2026-12-10', 'data_only'],
                    ['close', '2026-12-09', 'published'],
                    ['close', '2026-12-08', 'published'],
                    ['preopen', '2026-12-08', 'published'],
                ]);
            });

            it('기준일은 포함하고 하루 전은 빠진다', async () => {
                const rows = await repo.listWeeklyRows('2026-12-09');

                expect(rows.map(row => row.sessionDate)).toEqual([
                    '2026-12-10',
                    '2026-12-09',
                ]);
            });

            it('색인 여부·모델·검증 기록을 그대로 싣는다', async () => {
                const rows = await repo.listWeeklyRows('2026-12-09');

                const notIndexed = rows.find(
                    row => row.sessionDate === '2026-12-09'
                );
                expect(notIndexed).toMatchObject({
                    indexable: false,
                    model: 'deepseek-v4.1-pro',
                    verification: {
                        attempts: [{ check: { ok: true, problems: [] } }],
                    },
                });
            });
        });

        describe('장 시작 전 글(kind preopen)', () => {
            const preopenKey = (slug: string) => ({
                market: 'us' as const,
                slug,
                locale: 'ko' as const,
            });

            it('같은 날짜의 마감 글과 장 시작 전 글은 slug가 같아도 다른 행이고 서로를 덮지 않는다', async () => {
                await repo.upsert(published('2026-12-10'));
                await repo.upsert(preopenPublished('2026-12-10'));
                await repo.upsert(
                    preopenPublished('2026-12-10', { title: '고친 제목' })
                );

                const [count] = await client<
                    { n: number }[]
                >`SELECT count(*)::int AS n FROM market_articles`;
                expect(count?.n).toBe(2);
                expect((await repo.findBySlug(key('2026-12-10')))?.title).toBe(
                    '2026-12-10 미국 증시 마감'
                );
                expect(
                    (await repo.findPreopenBySlug(preopenKey('2026-12-10')))
                        ?.title
                ).toBe('고친 제목');
            });

            it('장 시작 전 글을 장 시작 전 스냅샷으로 읽는다', async () => {
                await repo.upsert(preopenPublished('2026-12-10'));

                const record = await repo.findPreopenBySlug(
                    preopenKey('2026-12-10')
                );

                expect(record).toMatchObject({
                    kind: 'preopen',
                    slug: '2026-12-10',
                    narrative: FIXTURE_PREOPEN_NARRATIVE,
                    sources: FIXTURE_PREOPEN_SOURCES,
                });
                expect(record?.data).toEqual(
                    buildUsPreopenSnapshot({ sessionDate: '2026-12-10' })
                );
            });

            it('마감 글만 있는 날짜의 장 시작 전 글은 null이다', async () => {
                await repo.upsert(published('2026-12-10'));

                await expect(
                    repo.findPreopenBySlug(preopenKey('2026-12-10'))
                ).resolves.toBeNull();
            });

            it('발행된 장 시작 전 글도 data_only·failed로 되돌리지 않는다', async () => {
                await repo.upsert(preopenPublished('2026-12-10'));

                await expect(
                    repo.upsert(
                        preopenPublished('2026-12-10', {
                            status: 'failed',
                            narrative: null,
                            summary: null,
                            indexable: false,
                            publishedAt: null,
                        })
                    )
                ).resolves.toBe(false);
                expect(
                    (await repo.findPreopenBySlug(preopenKey('2026-12-10')))
                        ?.status
                ).toBe('published');
            });

            it('목록과 사이트맵 쿼리는 범위(종류)를 지킨다', async () => {
                await repo.upsert(published('2026-12-09'));
                await repo.upsert(preopenPublished('2026-12-10'));
                await repo.upsert(preopenPublished('2026-12-09'));
                const preopenScope = {
                    kind: 'preopen' as const,
                    market: 'us' as const,
                    locale: 'ko' as const,
                };

                const recentPreopen = await repo.listRecent(10, preopenScope);
                const recentClose = await repo.listRecent(10);
                const indexable = await repo.listIndexableSince(
                    '2026-12-01',
                    preopenScope
                );

                expect(
                    recentPreopen.map(item => `${item.kind}:${item.slug}`)
                ).toEqual(['preopen:2026-12-10', 'preopen:2026-12-09']);
                expect(
                    recentClose.map(item => `${item.kind}:${item.slug}`)
                ).toEqual(['close:2026-12-09']);
                expect(
                    indexable.map(entry => `${entry.kind}:${entry.slug}`)
                ).toEqual(['preopen:2026-12-10', 'preopen:2026-12-09']);
            });

            it('findPreviousPublished(기본 범위)는 장 시작 전 글을 앞선 마감 글로 오인하지 않는다', async () => {
                await repo.upsert(preopenPublished('2026-12-10'));

                await expect(
                    repo.findPreviousPublished('2026-12-11')
                ).resolves.toBeNull();
            });
        });

        describe('updateCloseData: 07시 전 국채 표 갱신', () => {
            const treasury = (asOf: string) => ({
                asOf,
                year2: 4.1,
                year10: 4.5,
                prevYear2: 4.0,
                prevYear10: 4.4,
                source: 'treasury.gov',
            });
            const withTreasury = (date: string, asOf: string) =>
                buildUsCloseSnapshot({
                    sessionDate: date,
                    treasury: treasury(asOf),
                });

            it('저장된 기준일이 기대와 같을 때만 data만 바꾸고 서술·상태·발행 시각은 그대로 둔다', async () => {
                await repo.upsert(
                    published('2026-12-09', {
                        data: withTreasury('2026-12-09', '2026-12-08'),
                    })
                );
                const before = await repo.findBySlug(key('2026-12-09'));

                const written = await repo.updateCloseData(
                    { slug: '2026-12-09' },
                    '2026-12-08',
                    withTreasury('2026-12-09', '2026-12-09')
                );

                const after = await repo.findBySlug(key('2026-12-09'));
                expect(written).toBe(true);
                expect(after?.data.treasury?.asOf).toBe('2026-12-09');
                expect(after).toMatchObject({
                    status: 'published',
                    indexable: true,
                    narrative: FIXTURE_NARRATIVE,
                    publishedAt: before?.publishedAt,
                    title: before?.title,
                });
            });

            it('같은 갱신을 다시 보내면(기대 기준일이 이미 바뀜) 쓰지 않는다', async () => {
                await repo.upsert(
                    published('2026-12-09', {
                        data: withTreasury('2026-12-09', '2026-12-08'),
                    })
                );
                const next = withTreasury('2026-12-09', '2026-12-09');
                await repo.updateCloseData(
                    { slug: '2026-12-09' },
                    '2026-12-08',
                    next
                );

                const again = await repo.updateCloseData(
                    { slug: '2026-12-09' },
                    '2026-12-08',
                    withTreasury('2026-12-09', '2026-12-10')
                );

                expect(again).toBe(false);
                const record = await repo.findBySlug(key('2026-12-09'));
                expect(record?.data.treasury?.asOf).toBe('2026-12-09');
            });

            it('저장된 국채가 없던(null) 글은 기대 기준일 null로 채운다', async () => {
                await repo.upsert(
                    published('2026-12-09', {
                        data: buildUsCloseSnapshot({
                            sessionDate: '2026-12-09',
                            treasury: null,
                            missing: ['treasury'],
                        }),
                    })
                );

                const written = await repo.updateCloseData(
                    { slug: '2026-12-09' },
                    null,
                    withTreasury('2026-12-09', '2026-12-09')
                );

                expect(written).toBe(true);
                const record = await repo.findBySlug(key('2026-12-09'));
                expect(record?.data.treasury?.asOf).toBe('2026-12-09');
            });

            it('기대 기준일이 null인데 이미 값이 있으면 쓰지 않는다', async () => {
                await repo.upsert(
                    published('2026-12-09', {
                        data: withTreasury('2026-12-09', '2026-12-08'),
                    })
                );

                const written = await repo.updateCloseData(
                    { slug: '2026-12-09' },
                    null,
                    withTreasury('2026-12-09', '2026-12-09')
                );

                expect(written).toBe(false);
            });

            it('failed 글과 없는 글은 쓰지 않는다', async () => {
                await repo.upsert(failed('2026-12-09'));

                await expect(
                    repo.updateCloseData(
                        { slug: '2026-12-09' },
                        null,
                        withTreasury('2026-12-09', '2026-12-09')
                    )
                ).resolves.toBe(false);
                await expect(
                    repo.updateCloseData(
                        { slug: '2026-12-01' },
                        null,
                        withTreasury('2026-12-01', '2026-12-01')
                    )
                ).resolves.toBe(false);
            });

            it('data_only 글(표만 있는 글)도 갱신한다', async () => {
                await repo.upsert(dataOnly('2026-12-09'));
                const row = await repo.findBySlug(key('2026-12-09'));
                const asOf = row?.data.treasury?.asOf ?? null;

                const written = await repo.updateCloseData(
                    { slug: '2026-12-09' },
                    asOf,
                    withTreasury('2026-12-09', '2026-12-09')
                );

                expect(written).toBe(true);
            });

            it('장 시작 전 글(같은 slug)은 건드리지 않는다', async () => {
                await repo.upsert(preopenPublished('2026-12-09'));

                const written = await repo.updateCloseData(
                    { slug: '2026-12-09' },
                    null,
                    withTreasury('2026-12-09', '2026-12-09')
                );

                expect(written).toBe(false);
            });
        });

        describe('한국 글(market kr)', () => {
            it('한국 마감 글을 쓰고 한국 스냅샷으로 읽는다', async () => {
                await repo.upsert(krPublished('2026-12-11'));

                const record = await repo.findKrCloseBySlug('2026-12-11');

                expect(record).toMatchObject({
                    kind: 'close',
                    market: 'kr',
                    slug: '2026-12-11',
                    status: 'published',
                    narrative: KR_LONG_NARRATIVE,
                    sources: KR_FIXTURE_SOURCES,
                });
                expect(record?.data).toEqual(
                    buildKrCloseSnapshot({ sessionDate: '2026-12-11' })
                );
            });

            it('한국 개장 전 글을 쓰고 한국 개장 전 스냅샷으로 읽는다', async () => {
                await repo.upsert(krPreopenPublished('2026-12-11'));

                const record = await repo.findKrPreopenBySlug('2026-12-11');

                expect(record).toMatchObject({
                    kind: 'preopen',
                    market: 'kr',
                });
                expect(record?.data).toEqual(
                    buildKrPreopenSnapshot({ sessionDate: '2026-12-11' })
                );
            });

            it('한국 개장 전 글이 없으면 null이다', async () => {
                await repo.upsert(krPublished('2026-12-11'));

                expect(await repo.findKrPreopenBySlug('2026-12-11')).toBeNull();
            });

            it('같은 날짜의 미국 글과 한국 글은 서로 다른 행이다(유니크 키에 시장이 있다)', async () => {
                await repo.upsert(published('2026-12-11'));
                await repo.upsert(krPublished('2026-12-11'));

                const [us, kr] = await Promise.all([
                    repo.findBySlug(key('2026-12-11')),
                    repo.findKrCloseBySlug('2026-12-11'),
                ]);

                expect([us?.market, kr?.market]).toEqual(['us', 'kr']);
            });

            it('한국 글 종류를 서로 바꿔 읽지 않는다(마감 글 읽기에 개장 전 글이 안 나온다)', async () => {
                await repo.upsert(krPreopenPublished('2026-12-11'));

                await expect(
                    repo.findKrCloseBySlug('2026-12-11')
                ).resolves.toBeNull();
            });

            it('한국 글이 있어도 미국 마감 글 읽기에는 나오지 않는다', async () => {
                await repo.upsert(krPublished('2026-12-11'));

                await expect(
                    repo.findBySlug(key('2026-12-11'))
                ).resolves.toBeNull();
            });

            it('한국 스냅샷 모양이 깨진 행은 읽을 때 던진다', async () => {
                await repo.upsert(
                    krPublished('2026-12-11', {
                        data: {
                            ...buildKrCloseSnapshot(),
                            indices: 'x',
                        } as never,
                    })
                );

                await expect(
                    repo.findKrCloseBySlug('2026-12-11')
                ).rejects.toThrow('market_articles row is corrupt');
            });

            it('최근 글 목록은 범위의 시장만 돌려준다(미국 기본 목록에 한국 글이 섞이지 않는다)', async () => {
                await repo.upsert(published('2026-12-10'));
                await repo.upsert(krPublished('2026-12-11'));

                const [us, kr] = await Promise.all([
                    repo.listRecent(10),
                    repo.listRecent(10, {
                        kind: 'close',
                        market: 'kr',
                        locale: 'ko',
                    }),
                ]);

                expect({
                    us: us.map(item => item.slug),
                    kr: kr.map(item => [item.slug, item.market]),
                }).toEqual({
                    us: ['2026-12-10'],
                    kr: [['2026-12-11', 'kr']],
                });
            });

            it('직전 발행 글(국채 전일 값)은 미국 글에서만 찾는다', async () => {
                await repo.upsert(krPublished('2026-12-10'));

                await expect(
                    repo.findPreviousPublished('2026-12-11')
                ).resolves.toBeNull();
            });

            it('색인 대상 글 목록은 시장을 담아 돌려주고 범위의 시장만 나온다', async () => {
                await repo.upsert(published('2026-12-10'));
                await repo.upsert(krPublished('2026-12-11'));

                const [us, kr] = await Promise.all([
                    repo.listIndexableSince('2026-12-01'),
                    repo.listIndexableSince('2026-12-01', {
                        kind: 'close',
                        market: 'kr',
                        locale: 'ko',
                    }),
                ]);

                expect({
                    us: us.map(entry => [entry.slug, entry.market]),
                    kr: kr.map(entry => [entry.slug, entry.market]),
                }).toEqual({
                    us: [['2026-12-10', 'us']],
                    kr: [['2026-12-11', 'kr']],
                });
            });

            it('주간 점검 행에 한국 글도 시장 값과 함께 싣는다(시장·종류별로 따로 센다)', async () => {
                await repo.upsert(krPublished('2026-12-11'));
                await repo.upsert(krPreopenPublished('2026-12-11'));
                await repo.upsert(published('2026-12-10'));

                const rows = await repo.listWeeklyRows('2026-12-01');

                expect(
                    rows.map(row => [row.market, row.kind, row.sessionDate])
                ).toEqual([
                    ['kr', 'close', '2026-12-11'],
                    ['kr', 'preopen', '2026-12-11'],
                    ['us', 'close', '2026-12-10'],
                ]);
            });

            it('국채 표 갱신은 한국 글을 건드리지 않는다', async () => {
                await repo.upsert(krPublished('2026-12-11'));

                await expect(
                    repo.updateCloseData(
                        { slug: '2026-12-11' },
                        null,
                        buildUsCloseSnapshot({ sessionDate: '2026-12-11' })
                    )
                ).resolves.toBe(false);
            });

            it('market CHECK는 kr을 받는다(마이그레이션 없이 한국 글이 들어간다)', async () => {
                await expect(
                    repo.upsert(krPublished('2026-12-11'))
                ).resolves.toBe(true);
            });
        });

        describe('findAdjacentIndexable', () => {
            const US_CLOSE = {
                kind: 'close',
                market: 'us',
                locale: 'ko',
            } as const;
            const US_PREOPEN = {
                kind: 'preopen',
                market: 'us',
                locale: 'ko',
            } as const;
            const KR_CLOSE = {
                kind: 'close',
                market: 'kr',
                locale: 'ko',
            } as const;

            it('같은 시장과 종류에서 바로 앞과 바로 뒤의 색인 대상 글을 돌려준다', async () => {
                await repo.upsert(published('2026-12-07'));
                await repo.upsert(published('2026-12-08'));
                await repo.upsert(published('2026-12-09'));
                await repo.upsert(published('2026-12-10'));

                const adjacent = await repo.findAdjacentIndexable(
                    US_CLOSE,
                    '2026-12-09'
                );

                expect(adjacent.previous).toEqual({
                    kind: 'close',
                    market: 'us',
                    slug: '2026-12-08',
                    sessionDate: '2026-12-08',
                });
                expect(adjacent.next).toEqual({
                    kind: 'close',
                    market: 'us',
                    slug: '2026-12-10',
                    sessionDate: '2026-12-10',
                });
            });

            it('색인 대상이 아닌 글(표만 있는 글, noindex, 실패)은 건너뛰고 그다음 글을 잇는다', async () => {
                await repo.upsert(published('2026-12-04'));
                await repo.upsert(dataOnly('2026-12-07'));
                await repo.upsert(
                    published('2026-12-08', { indexable: false })
                );
                await repo.upsert(failed('2026-12-09'));
                await repo.upsert(published('2026-12-10'));
                await repo.upsert(dataOnly('2026-12-11'));

                const adjacent = await repo.findAdjacentIndexable(
                    US_CLOSE,
                    '2026-12-09'
                );

                expect(adjacent.previous?.slug).toBe('2026-12-04');
                expect(adjacent.next?.slug).toBe('2026-12-10');
            });

            it('첫 글은 이전이, 마지막 글은 다음이 null이다', async () => {
                await repo.upsert(published('2026-12-08'));
                await repo.upsert(published('2026-12-09'));

                await expect(
                    repo.findAdjacentIndexable(US_CLOSE, '2026-12-08')
                ).resolves.toMatchObject({
                    previous: null,
                    next: { slug: '2026-12-09' },
                });
                await expect(
                    repo.findAdjacentIndexable(US_CLOSE, '2026-12-09')
                ).resolves.toMatchObject({
                    previous: { slug: '2026-12-08' },
                    next: null,
                });
            });

            it('종류와 시장이 다른 글은 이웃이 아니다', async () => {
                await repo.upsert(published('2026-12-08'));
                await repo.upsert(preopenPublished('2026-12-09'));
                await repo.upsert(krPublished('2026-12-10'));
                await repo.upsert(published('2026-12-11'));

                const preopen = await repo.findAdjacentIndexable(
                    US_PREOPEN,
                    '2026-12-09'
                );
                const kr = await repo.findAdjacentIndexable(
                    KR_CLOSE,
                    '2026-12-10'
                );

                expect(preopen).toEqual({ previous: null, next: null });
                expect(kr).toEqual({ previous: null, next: null });
            });

            it('한국어가 아닌 글은 이웃이 아니다', async () => {
                await repo.upsert(published('2026-12-08', { locale: 'en' }));
                await repo.upsert(published('2026-12-09'));

                await expect(
                    repo.findAdjacentIndexable(US_CLOSE, '2026-12-09')
                ).resolves.toEqual({ previous: null, next: null });
            });

            it('글이 없는 날짜를 기준으로도 앞뒤를 찾는다(기준 글이 색인 대상이 아니어도 된다)', async () => {
                await repo.upsert(published('2026-12-07'));
                await repo.upsert(published('2026-12-11'));

                const adjacent = await repo.findAdjacentIndexable(
                    US_CLOSE,
                    '2026-12-09'
                );

                expect(adjacent.previous?.slug).toBe('2026-12-07');
                expect(adjacent.next?.slug).toBe('2026-12-11');
            });
        });

        describe('listByDateRange', () => {
            beforeEach(async () => {
                // 11월 말(범위 밖 2건), 12월(안 4건 + 실패·영어 각 1건), 1월(범위 밖 3건). 밖의 행 수를 서로 다르게 둔다.
                await repo.upsert(published('2026-11-27'));
                await repo.upsert(published('2026-11-30'));
                await repo.upsert(published('2026-12-01'));
                await repo.upsert(preopenPublished('2026-12-01'));
                await repo.upsert(dataOnly('2026-12-31'));
                await repo.upsert(published('2026-12-15'));
                await repo.upsert(failed('2026-12-16'));
                await repo.upsert(published('2026-12-17', { locale: 'en' }));
                await repo.upsert(published('2027-01-01'));
                await repo.upsert(published('2027-01-02'));
                await repo.upsert(published('2027-01-03'));
                await repo.upsert(krPublished('2026-12-15'));
            });

            it('[시작, 끝) 범위의 글만 날짜 역순으로, 같은 날은 마감 글이 먼저 돌려준다', async () => {
                const items = await repo.listByDateRange(
                    'us',
                    '2026-12-01',
                    '2027-01-01'
                );

                expect(
                    items.map(item => `${item.sessionDate}:${item.kind}`)
                ).toEqual([
                    '2026-12-31:close',
                    '2026-12-15:close',
                    '2026-12-01:close',
                    '2026-12-01:preopen',
                ]);
            });

            it('실패한 글과 한국어가 아닌 글은 빠지고 표만 있는 글은 들어간다', async () => {
                const items = await repo.listByDateRange(
                    'us',
                    '2026-12-01',
                    '2027-01-01'
                );

                expect(items.map(item => item.sessionDate)).not.toContain(
                    '2026-12-16'
                );
                expect(items.map(item => item.sessionDate)).not.toContain(
                    '2026-12-17'
                );
                expect(
                    items.find(item => item.sessionDate === '2026-12-31')
                ).toMatchObject({ status: 'data_only' });
            });

            it('다른 시장의 글은 섞이지 않는다', async () => {
                const items = await repo.listByDateRange(
                    'kr',
                    '2026-12-01',
                    '2027-01-01'
                );

                expect(items).toHaveLength(1);
                expect(items[0]).toMatchObject({
                    market: 'kr',
                    sessionDate: '2026-12-15',
                });
            });

            it('표 스냅샷은 싣지 않는다', async () => {
                const [item] = await repo.listByDateRange(
                    'us',
                    '2026-12-01',
                    '2027-01-01'
                );

                expect(item).not.toHaveProperty('data');
            });
        });

        describe('listMonthCounts', () => {
            it('달별 글 수와 색인 대상 수를 최근 달이 먼저 돌려준다', async () => {
                await repo.upsert(published('2026-11-30'));
                await repo.upsert(published('2026-12-01'));
                await repo.upsert(preopenPublished('2026-12-01'));
                await repo.upsert(dataOnly('2026-12-02'));
                await repo.upsert(
                    published('2026-12-03', { indexable: false })
                );
                await repo.upsert(failed('2026-12-04'));
                await repo.upsert(published('2026-12-05', { locale: 'en' }));
                await repo.upsert(krPublished('2026-12-05'));

                const counts = await repo.listMonthCounts('us');

                expect(
                    counts.map(({ month, total, indexable }) => ({
                        month,
                        total,
                        indexable,
                    }))
                ).toEqual([
                    { month: '2026-12', total: 4, indexable: 2 },
                    { month: '2026-11', total: 1, indexable: 1 },
                ]);
            });

            it('색인 대상 글이 하나도 없는 달은 indexable 0과 lastChangedAt null이다', async () => {
                await repo.upsert(dataOnly('2026-12-02'));

                await expect(repo.listMonthCounts('us')).resolves.toEqual([
                    {
                        month: '2026-12',
                        total: 1,
                        indexable: 0,
                        lastChangedAt: null,
                    },
                ]);
            });

            it('lastChangedAt은 색인 대상 글만 보고 발행·갱신 시각 중 늦은 쪽의 ISO 문자열이다', async () => {
                await repo.upsert(
                    published('2026-12-01', {
                        publishedAt: new Date('2026-12-01T00:00:00.000Z'),
                    })
                );
                const first = await repo.findBySlug(key('2026-12-01'));
                // 색인 대상이 아닌 글은 나중에 저장돼 갱신 시각이 더 늦어도 세지 않는다.
                await repo.upsert(
                    published('2026-12-02', {
                        indexable: false,
                        publishedAt: new Date('2026-12-02T00:00:00.000Z'),
                    })
                );

                const [month] = await repo.listMonthCounts('us');

                expect(month?.lastChangedAt).toBe(first?.updatedAt);
            });

            it('다른 시장의 글은 세지 않는다', async () => {
                await repo.upsert(krPublished('2026-12-05'));

                await expect(repo.listMonthCounts('us')).resolves.toEqual([]);
                await expect(repo.listMonthCounts('kr')).resolves.toMatchObject(
                    [{ month: '2026-12', total: 1 }]
                );
            });
        });

        describe('발행 시각이 아직 오지 않은 글', () => {
            const US_CLOSE = {
                kind: 'close',
                market: 'us',
                locale: 'ko',
            } as const;
            const future = () => new Date(Date.now() + 3 * 86_400_000);

            beforeEach(async () => {
                await repo.upsert(published('2026-12-08'));
                await repo.upsert(
                    published('2026-12-10', { publishedAt: future() })
                );
            });

            it('최근 목록과 날짜 범위 목록에서 뺀다', async () => {
                expect(
                    (await repo.listRecent(10)).map(item => item.slug)
                ).toEqual(['2026-12-08']);
                expect(
                    (
                        await repo.listByDateRange(
                            'us',
                            '2026-12-01',
                            '2027-01-01'
                        )
                    ).map(item => item.slug)
                ).toEqual(['2026-12-08']);
            });

            it('사이트맵 후보·이웃 링크·월별 개수·주간 행에서도 뺀다', async () => {
                expect(
                    (await repo.listIndexableSince('2026-12-01')).map(
                        entry => entry.slug
                    )
                ).toEqual(['2026-12-08']);
                expect(
                    (await repo.findAdjacentIndexable(US_CLOSE, '2026-12-08'))
                        .next
                ).toBeNull();
                expect(await repo.listMonthCounts('us')).toMatchObject([
                    { month: '2026-12', total: 1, indexable: 1 },
                ]);
                expect(
                    (await repo.listWeeklyRows('2026-12-01')).map(
                        row => row.sessionDate
                    )
                ).toEqual(['2026-12-08']);
            });

            it('피드용 최근 발행 목록에서도 뺀다', async () => {
                const rows = await repo.listRecentPublishedAcrossKinds(
                    new Date('2026-12-01T00:00:00Z'),
                    10
                );
                expect(rows.map(row => row.slug)).toEqual(['2026-12-08']);
            });

            it('크론이 자기 이력을 읽을 때(includeScheduled)는 발행 시각이 앞선 글도 읽는다', async () => {
                expect(
                    (
                        await repo.listRecent(10, undefined, {
                            includeScheduled: true,
                        })
                    ).map(item => item.slug)
                ).toEqual(['2026-12-10', '2026-12-08']);
                expect(
                    (
                        await repo.listRecentPublishedAcrossKinds(
                            new Date('2026-12-01T00:00:00Z'),
                            10,
                            { includeScheduled: true }
                        )
                    ).map(row => row.slug)
                ).toEqual(['2026-12-10', '2026-12-08']);
            });

            it('발행 시각이 없는 표만 있는 글은 시각 비교에 걸리지 않고 목록에 남는다', async () => {
                await repo.upsert(dataOnly('2026-12-09'));

                expect(
                    (await repo.listRecent(10)).map(item => item.slug)
                ).toEqual(['2026-12-09', '2026-12-08']);
            });
        });
    }
);
