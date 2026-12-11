import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import {
    afterAll,
    afterEach,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';
import { DrizzleMarketNewsClassificationRepository } from '@/entities/market-news/api/marketNewsClassificationRepository';
import { DrizzleMarketNewsRepository } from '@/entities/market-news/api/marketNewsRepository';
import * as schema from '@/shared/db/schema';
import { describeTarget } from '../../../../db/scripts/lib/dbTarget';
import marketNewsSql from '../../../../drizzle/0017_perpetual_sentry.sql?raw';
import migrationSql from '../../../../drizzle/0075_market_issues.sql?raw';
import cryptoTopicSql from '../../../../drizzle/0077_market_issue_topic_crypto.sql?raw';
import { DrizzleMarketIssueRepository } from '../api/marketIssueRepository';
import type { MarketIssueRecord, MarketIssueUpsertInput } from '../model';

vi.mock('server-only', () => ({}));

/**
 * 주요 이슈 저장소를 진짜 Postgres에서 본다(TESTING.md#TE-55). upsert의 GREATEST·LEAST·CASE 갱신 규칙, 복합 PK
 * 충돌 무시, 48시간 창 경계, CHECK 제약은 모킹된 DB로는 보이지 않는다. `TEST_DATABASE_URL`이 없으면 건너뛴다. 로컬 실행:
 *   yarn db:dev:up
 *   TEST_DATABASE_URL=postgres://siglens:siglens@localhost:5435/siglens_dev yarn test marketIssueRepository.db.test.ts
 * 접속 대상이 로컬이 아니면 거부하고, 임시 스키마에 실제 마이그레이션 `0017`(`market_news` 전체)·`0075_market_issues.sql`·
 * `0077_market_issue_topic_crypto.sql`을 차례로 적용한 뒤 끝나면 스키마를 지운다. 그래서 분석 열(`analyzed_at` 등)이 있는
 * 진짜 `market_news`에서 `attachAnalysis`의 write-once·`crypto` 수용·배포 순서 폴백까지 같이 본다.
 */
const URL = process.env.TEST_DATABASE_URL;
const SCHEMA = `market_issues_test_${process.pid}`;

/** FK가 `"public"."market_issues"`를 가리키므로 임시 스키마로 바꿔 적용한다(안 그러면 로컬 public 테이블을 본다). */
const MIGRATION_STATEMENTS = [marketNewsSql, migrationSql, cryptoTopicSql]
    .flatMap(sql => sql.split('--> statement-breakpoint'))
    .map(statement => statement.replaceAll('"public".', `"${SCHEMA}".`));

/** drizzle은 PG 에러를 `Failed query`로 감싸므로 제약 이름은 `cause`에 있다. */
async function violatedConstraint(promise: Promise<unknown>): Promise<string> {
    try {
        await promise;
    } catch (error) {
        const cause = (error as { cause?: { constraint_name?: string } }).cause;
        return cause?.constraint_name ?? 'none';
    }
    return 'resolved';
}

const NOW = new Date('2026-12-10T12:00:00Z');
const hoursAgo = (hours: number) => new Date(NOW.getTime() - hours * 3_600_000);

const issueInput = (
    overrides: Partial<MarketIssueUpsertInput> = {}
): MarketIssueUpsertInput => ({
    slug: 'fomc-dec-rate-decision-20261210',
    market: 'us',
    topic: 'monetary_policy',
    eventKey: 'fomc-dec-rate-decision',
    titleKo: '연준, 기준금리 0.25%p 인하',
    summaryKo: null,
    stage: 'start',
    status: 'candidate',
    scheduled: false,
    firstSeen: hoursAgo(5),
    lastSeen: hoursAgo(1),
    articleCount: 4,
    outletCount: 3,
    reaction: [{ metric: 'us10y_bp', value: -9 }],
    verification: { verdict: 'candidate', reasons: [], briefVerified: false },
    indexable: false,
    ...overrides,
});

describe.skipIf(!URL)(
    '주요 이슈 저장소가 진짜 Postgres에서 규칙대로 동작한다',
    () => {
        const admin = postgres(URL as string, { max: 1 });
        const client = postgres(URL as string, {
            max: 2,
            connection: { search_path: SCHEMA },
        });
        const db = drizzle(client, { schema });
        const repo = new DrizzleMarketIssueRepository(db);
        const classification = new DrizzleMarketNewsClassificationRepository(
            db
        );
        const marketNewsRepo = new DrizzleMarketNewsRepository(db);

        const insertNews = (id: string, publishedAt = '2026-12-10T10:00:00Z') =>
            client.unsafe(
                `INSERT INTO "market_news" (id, symbol, source, url, published_at, title_en)
                 VALUES ('${id}', '__NEWS_GENERAL__', 'Reuters', 'https://example.com/${id}', '${publishedAt}', 'Fed cuts rates')`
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
            await client.unsafe(
                'TRUNCATE "market_issue_articles", "market_issue_events", "market_issues", "market_news" CASCADE'
            );
        });

        afterAll(async () => {
            await admin?.unsafe(`DROP SCHEMA IF EXISTS "${SCHEMA}" CASCADE`);
            await client?.end();
            await admin?.end();
        });

        describe('upsertIssue', () => {
            it('새 이슈를 쓰고 읽은 값과 같은 모양을 돌려준다', async () => {
                const record = await repo.upsertIssue(issueInput());
                expect(record).toMatchObject({
                    slug: 'fomc-dec-rate-decision-20261210',
                    topic: 'monetary_policy',
                    status: 'candidate',
                    indexable: false,
                    articleCount: 4,
                    reaction: [{ metric: 'us10y_bp', value: -9 }],
                    firstSeen: hoursAgo(5).toISOString(),
                });
                await expect(
                    repo.findBySlug('fomc-dec-rate-decision-20261210')
                ).resolves.toEqual(record);
            });

            it('같은 slug를 다시 쓰면 한 행이고 first_seen은 이른 쪽, last_seen·개수는 큰 쪽을 둔다', async () => {
                await repo.upsertIssue(issueInput());
                const again = await repo.upsertIssue(
                    issueInput({
                        firstSeen: hoursAgo(3),
                        lastSeen: hoursAgo(2),
                        articleCount: 2,
                        outletCount: 5,
                    })
                );
                expect(again.firstSeen).toBe(hoursAgo(5).toISOString());
                expect(again.lastSeen).toBe(hoursAgo(1).toISOString());
                expect(again.articleCount).toBe(4);
                expect(again.outletCount).toBe(5);
                const [{ count }] = await client.unsafe(
                    'SELECT count(*)::int AS count FROM "market_issues"'
                );
                expect(count).toBe(1);
            });

            it('새 값이 null이면 summary_ko·event_key를 지우지 않고, 값이 있으면 바꾼다', async () => {
                await repo.upsertIssue(
                    issueInput({ summaryKo: '요약이에요.' })
                );
                const kept = await repo.upsertIssue(
                    issueInput({ summaryKo: null, eventKey: null })
                );
                expect(kept.summaryKo).toBe('요약이에요.');
                expect(kept.eventKey).toBe('fomc-dec-rate-decision');
                const replaced = await repo.upsertIssue(
                    issueInput({ summaryKo: '새 요약이에요.' })
                );
                expect(replaced.summaryKo).toBe('새 요약이에요.');
            });

            it('발행된 이슈를 candidate로 되돌리지 않는다', async () => {
                await repo.upsertIssue(issueInput({ status: 'published' }));
                const late = await repo.upsertIssue(
                    issueInput({ status: 'candidate' })
                );
                expect(late.status).toBe('published');
            });

            it('candidate는 published로 올라간다', async () => {
                await repo.upsertIssue(issueInput());
                expect(
                    (
                        await repo.upsertIssue(
                            issueInput({ status: 'published' })
                        )
                    ).status
                ).toBe('published');
            });

            it('retired는 들어온 last_seen이 더 최근일 때만 되살아난다', async () => {
                await repo.upsertIssue(
                    issueInput({ status: 'retired', lastSeen: hoursAgo(10) })
                );
                const stale = await repo.upsertIssue(
                    issueInput({
                        status: 'candidate',
                        lastSeen: hoursAgo(11),
                        stage: 'escalate',
                    })
                );
                expect(stale.status).toBe('retired');
                const equal = await repo.upsertIssue(
                    issueInput({ status: 'published', lastSeen: hoursAgo(10) })
                );
                expect(equal.status).toBe('retired');
                const revived = await repo.upsertIssue(
                    issueInput({ status: 'candidate', lastSeen: hoursAgo(2) })
                );
                expect(revived.status).toBe('candidate');
                const published = await repo.upsertIssue(
                    issueInput({ status: 'retired', lastSeen: hoursAgo(1) })
                );
                expect(published.status).toBe('retired');
                const again = await repo.upsertIssue(
                    issueInput({ status: 'published', lastSeen: hoursAgo(0.5) })
                );
                expect(again.status).toBe('published');
            });

            it('지난 재시도는 stage를 되돌리지 않고, 같거나 최근이면 바꾼다', async () => {
                await repo.upsertIssue(
                    issueInput({ stage: 'escalate', lastSeen: hoursAgo(1) })
                );
                const stale = await repo.upsertIssue(
                    issueInput({ stage: 'start', lastSeen: hoursAgo(3) })
                );
                expect(stale.stage).toBe('escalate');
                expect(stale.lastSeen).toBe(hoursAgo(1).toISOString());
                const same = await repo.upsertIssue(
                    issueInput({ stage: 'ease', lastSeen: hoursAgo(1) })
                );
                expect(same.stage).toBe('ease');
            });

            it('발행된 이슈에 늦은 후보가 와도 stage·반응·검증·indexable은 발행된 쪽을 둔다', async () => {
                const published = {
                    status: 'published' as const,
                    stage: 'escalate' as const,
                    reaction: [{ metric: 'vix_pct', value: 14 }],
                    verification: {
                        verdict: 'pass' as const,
                        reasons: ['reaction'],
                        briefVerified: true,
                    },
                    indexable: true,
                };
                await repo.upsertIssue(issueInput(published));
                const late = await repo.upsertIssue(
                    issueInput({
                        status: 'candidate',
                        stage: 'start',
                        reaction: [],
                        verification: {
                            verdict: 'candidate',
                            reasons: [],
                            briefVerified: false,
                        },
                        indexable: false,
                        lastSeen: hoursAgo(0.5),
                    })
                );
                expect(late).toMatchObject(published);
                expect(late.lastSeen).toBe(hoursAgo(0.5).toISOString());
            });

            describe('상태 열은 KEEPS_STORED 하나를 따른다', () => {
                const STORED = {
                    stage: 'escalate' as const,
                    reaction: [{ metric: 'vix_pct', value: 14 }],
                    verification: {
                        verdict: 'pass' as const,
                        reasons: ['reaction'],
                        briefVerified: true,
                    },
                    indexable: true,
                    topic: 'fiscal' as const,
                    titleKo: '저장된 제목이에요',
                };
                const INCOMING = {
                    stage: 'ease' as const,
                    reaction: [{ metric: 'us10y_bp', value: -9 }],
                    verification: {
                        verdict: 'candidate' as const,
                        reasons: [],
                        briefVerified: false,
                    },
                    indexable: false,
                    topic: 'megacap' as const,
                    titleKo: '들어온 제목이에요',
                };
                const pickState = (record: MarketIssueRecord) => ({
                    status: record.status,
                    stage: record.stage,
                    reaction: record.reaction,
                    verification: record.verification,
                    indexable: record.indexable,
                    topic: record.topic,
                    titleKo: record.titleKo,
                });

                it('새로 넣으면 들어온 값 전부가 그대로 저장된다', async () => {
                    const record = await repo.upsertIssue(
                        issueInput({ ...INCOMING, status: 'candidate' })
                    );
                    expect(pickState(record)).toEqual({
                        ...INCOMING,
                        status: 'candidate',
                    });
                });

                it('발행된 이슈에 더 최근의 늦은 후보가 와도 상태 열 전부 저장된 값을 둔다', async () => {
                    await repo.upsertIssue(
                        issueInput({
                            ...STORED,
                            status: 'published',
                            lastSeen: hoursAgo(3),
                        })
                    );
                    const late = await repo.upsertIssue(
                        issueInput({
                            ...INCOMING,
                            status: 'candidate',
                            lastSeen: hoursAgo(1),
                        })
                    );
                    expect(pickState(late)).toEqual({
                        ...STORED,
                        status: 'published',
                    });
                });

                it('내려간 이슈에 더 최근 기사가 오면 상태 열 전부 들어온 값으로 되살아난다', async () => {
                    await repo.upsertIssue(
                        issueInput({
                            ...STORED,
                            status: 'retired',
                            lastSeen: hoursAgo(10),
                        })
                    );
                    const revived = await repo.upsertIssue(
                        issueInput({
                            ...INCOMING,
                            status: 'candidate',
                            lastSeen: hoursAgo(2),
                        })
                    );
                    expect(pickState(revived)).toEqual({
                        ...INCOMING,
                        status: 'candidate',
                    });
                });

                it('내려간 이슈에 last_seen이 같은 재시도가 오면 상태 열 전부 저장된 값을 둔다', async () => {
                    await repo.upsertIssue(
                        issueInput({
                            ...STORED,
                            status: 'retired',
                            lastSeen: hoursAgo(10),
                        })
                    );
                    const equal = await repo.upsertIssue(
                        issueInput({
                            ...INCOMING,
                            status: 'published',
                            lastSeen: hoursAgo(10),
                        })
                    );
                    expect(pickState(equal)).toEqual({
                        ...STORED,
                        status: 'retired',
                    });
                });

                it('내려간 이슈에 더 오래된 재시도가 와도 상태 열 전부 저장된 값을 둔다', async () => {
                    await repo.upsertIssue(
                        issueInput({
                            ...STORED,
                            status: 'retired',
                            lastSeen: hoursAgo(10),
                        })
                    );
                    const older = await repo.upsertIssue(
                        issueInput({
                            ...INCOMING,
                            status: 'published',
                            lastSeen: hoursAgo(11),
                        })
                    );
                    expect(pickState(older)).toEqual({
                        ...STORED,
                        status: 'retired',
                    });
                });

                it('열린 이슈에 더 오래된 last_seen이 오면 상태 열 전부 저장된 값을 둔다', async () => {
                    await repo.upsertIssue(
                        issueInput({
                            ...STORED,
                            status: 'candidate',
                            lastSeen: hoursAgo(1),
                        })
                    );
                    const older = await repo.upsertIssue(
                        issueInput({
                            ...INCOMING,
                            status: 'published',
                            lastSeen: hoursAgo(3),
                        })
                    );
                    expect(pickState(older)).toEqual({
                        ...STORED,
                        status: 'candidate',
                    });
                });
            });

            it('scheduled는 한 번 true면 유지한다', async () => {
                await repo.upsertIssue(issueInput({ scheduled: true }));
                const again = await repo.upsertIssue(
                    issueInput({ scheduled: false })
                );
                expect(again.scheduled).toBe(true);
            });

            it('stage·반응·검증 기록·indexable은 새 값으로 바뀌고 updated_at이 전진한다', async () => {
                const first = await repo.upsertIssue(issueInput());
                const next = await repo.upsertIssue(
                    issueInput({
                        stage: 'escalate',
                        reaction: [{ metric: 'vix_pct', value: 14 }],
                        verification: {
                            verdict: 'pass',
                            reasons: ['reaction'],
                            briefVerified: true,
                        },
                        indexable: true,
                    })
                );
                expect(next).toMatchObject({
                    stage: 'escalate',
                    reaction: [{ metric: 'vix_pct', value: 14 }],
                    verification: { verdict: 'pass', briefVerified: true },
                    indexable: true,
                });
                expect(Date.parse(next.updatedAt)).toBeGreaterThan(
                    Date.parse(first.updatedAt)
                );
            });

            it('허용되지 않은 topic·stage·status는 CHECK로 거부한다', async () => {
                const bad = (overrides: object) =>
                    repo.upsertIssue(
                        issueInput({
                            slug: 'bad',
                            ...overrides,
                        } as Partial<MarketIssueUpsertInput>)
                    );
                expect(await violatedConstraint(bad({ topic: 'sports' }))).toBe(
                    'market_issues_topic_check'
                );
                // 0077이 허용한 암호화폐 시장 전체 사건은 거부하지 않는다.
                expect(await violatedConstraint(bad({ topic: 'crypto' }))).toBe(
                    'resolved'
                );
                expect(
                    await violatedConstraint(bad({ stage: 'peak' as never }))
                ).toBe('market_issues_stage_check');
                expect(await violatedConstraint(bad({ status: 'draft' }))).toBe(
                    'market_issues_status_check'
                );
            });
        });

        describe('attachArticles', () => {
            it('기사를 잇고 이미 이어진 기사는 건너뛴다(멱등)', async () => {
                const issue = await repo.upsertIssue(issueInput());
                await insertNews('n1');
                await insertNews('n2');
                await insertNews('n3');
                expect(await repo.attachArticles(issue.id, ['n1', 'n2'])).toBe(
                    2
                );
                expect(
                    await repo.attachArticles(issue.id, ['n2', 'n3', 'n3'])
                ).toBe(1);
                const [{ count }] = await client.unsafe(
                    'SELECT count(*)::int AS count FROM "market_issue_articles"'
                );
                expect(count).toBe(3);
            });

            it('빈 입력은 쿼리 없이 0이다', async () => {
                const issue = await repo.upsertIssue(issueInput());
                await expect(repo.attachArticles(issue.id, [])).resolves.toBe(
                    0
                );
            });

            it('없는 기사 id는 FK로 거부한다', async () => {
                const issue = await repo.upsertIssue(issueInput());
                expect(
                    await violatedConstraint(
                        repo.attachArticles(issue.id, ['ghost'])
                    )
                ).toBe('market_issue_articles_news_id_market_news_id_fk');
            });

            it('이슈를 지우면 연결도 함께 지워진다', async () => {
                const issue = await repo.upsertIssue(issueInput());
                await insertNews('n1');
                await repo.attachArticles(issue.id, ['n1']);
                await client.unsafe('DELETE FROM "market_issues"');
                const [{ count }] = await client.unsafe(
                    'SELECT count(*)::int AS count FROM "market_issue_articles"'
                );
                expect(count).toBe(0);
            });
        });

        describe('recordStageEvent', () => {
            it('국면 변경을 남기고 같은 (이슈, 국면, 시각)은 건너뛴다(멱등)', async () => {
                const issue = await repo.upsertIssue(issueInput());
                const at = hoursAgo(2);
                await expect(
                    repo.recordStageEvent(issue.id, 'escalate', at, [
                        { metric: 'vix_pct', value: 12 },
                    ])
                ).resolves.toBe(true);
                await expect(
                    repo.recordStageEvent(issue.id, 'escalate', at, null)
                ).resolves.toBe(false);
                await expect(
                    repo.recordStageEvent(
                        issue.id,
                        'escalate',
                        hoursAgo(1),
                        null
                    )
                ).resolves.toBe(true);
                const rows = await client.unsafe(
                    'SELECT stage, reaction FROM "market_issue_events" ORDER BY at'
                );
                expect(rows.map(r => [r.stage, r.reaction])).toEqual([
                    ['escalate', [{ metric: 'vix_pct', value: 12 }]],
                    ['escalate', null],
                ]);
            });

            it('허용되지 않은 stage는 CHECK로 거부한다', async () => {
                const issue = await repo.upsertIssue(issueInput());
                expect(
                    await violatedConstraint(
                        repo.recordStageEvent(
                            issue.id,
                            'peak' as never,
                            NOW,
                            null
                        )
                    )
                ).toBe('market_issue_events_stage_check');
            });
        });

        describe('findOpen', () => {
            it('같은 시장의 candidate·published 중 마지막 기사가 48시간 안인 것만 최근 순으로 돌려준다', async () => {
                await repo.upsertIssue(
                    issueInput({ slug: 'old-c', lastSeen: hoursAgo(10) })
                );
                await repo.upsertIssue(
                    issueInput({
                        slug: 'new-p',
                        status: 'published',
                        lastSeen: hoursAgo(1),
                    })
                );
                await repo.upsertIssue(
                    issueInput({ slug: 'edge', lastSeen: hoursAgo(48) })
                );
                await repo.upsertIssue(
                    issueInput({ slug: 'past', lastSeen: hoursAgo(48.01) })
                );
                await repo.upsertIssue(
                    issueInput({
                        slug: 'gone',
                        status: 'retired',
                        lastSeen: hoursAgo(1),
                    })
                );
                await repo.upsertIssue(
                    issueInput({
                        slug: 'kr-one',
                        market: 'kr',
                        lastSeen: hoursAgo(1),
                    })
                );
                const open = await repo.findOpen('us', NOW);
                expect(open.map(i => i.slug)).toEqual([
                    'new-p',
                    'old-c',
                    'edge',
                ]);
            });
        });

        describe('listActive', () => {
            it('published만 48시간 안에서 최근 순으로, 기본 3건까지 돌려준다', async () => {
                await repo.upsertIssue(
                    issueInput({ slug: 'cand', lastSeen: hoursAgo(1) })
                );
                await Promise.all(
                    [1, 2, 3, 4].map(n =>
                        repo.upsertIssue(
                            issueInput({
                                slug: `p${n}`,
                                status: 'published',
                                lastSeen: hoursAgo(n),
                            })
                        )
                    )
                );
                await repo.upsertIssue(
                    issueInput({
                        slug: 'stale',
                        status: 'published',
                        lastSeen: hoursAgo(49),
                    })
                );
                expect(
                    (await repo.listActive('us', undefined, NOW)).map(
                        i => i.slug
                    )
                ).toEqual(['p1', 'p2', 'p3']);
                expect(
                    (await repo.listActive('us', 1, NOW)).map(i => i.slug)
                ).toEqual(['p1']);
            });

            it('발행됐어도 브리프 전이면 summaryKo가 null이고 briefVerified가 false다 — 독자용 읽기는 이를 거른다', async () => {
                await repo.upsertIssue(
                    issueInput({
                        slug: 'no-brief',
                        status: 'published',
                        lastSeen: hoursAgo(1),
                    })
                );
                await repo.upsertIssue(
                    issueInput({
                        slug: 'with-brief',
                        status: 'published',
                        summaryKo: '브리프가 붙은 이슈예요.',
                        verification: {
                            verdict: 'pass',
                            reasons: [],
                            briefVerified: true,
                        },
                        lastSeen: hoursAgo(2),
                    })
                );
                const active = await repo.listActive('us', undefined, NOW);
                // 저장소 목록은 두 건을 다 돌려준다(거름은 독자용 읽기의 책임이다, MarketIssueRecord JSDoc 참고).
                expect(active.map(i => i.slug)).toEqual([
                    'no-brief',
                    'with-brief',
                ]);
                expect(
                    active.map(i => [
                        i.slug,
                        i.summaryKo,
                        i.verification.briefVerified,
                    ])
                ).toEqual([
                    ['no-brief', null, false],
                    ['with-brief', '브리프가 붙은 이슈예요.', true],
                ]);
                expect(
                    active.filter(i => i.verification.briefVerified)
                ).toHaveLength(1);
            });
        });

        describe('saveClusterDecision', () => {
            const countOf = async (table: string): Promise<number> => {
                const [{ count }] = await client.unsafe(
                    `SELECT count(*)::int AS count FROM "${table}"`
                );
                return count;
            };

            it('이슈·기사 연결·국면 기록을 한 번에 쓰고, 다시 불러도 중복 없이 같은 결과다', async () => {
                await insertNews('n1');
                await insertNews('n2');
                const input = {
                    issue: issueInput({ status: 'published' }),
                    newsIds: ['n1', 'n2'],
                    stageEvent: {
                        stage: 'start' as const,
                        at: hoursAgo(1),
                        reaction: [{ metric: 'vix_pct', value: 12 }],
                    },
                };
                const first = await repo.saveClusterDecision(input);
                expect(first.stageEventWritten).toBe(true);
                expect(first.record.status).toBe('published');
                const again = await repo.saveClusterDecision(input);
                expect(again.stageEventWritten).toBe(false);
                expect(again.record.id).toBe(first.record.id);
                expect(await countOf('market_issues')).toBe(1);
                expect(await countOf('market_issue_articles')).toBe(2);
                expect(await countOf('market_issue_events')).toBe(1);
            });

            it('국면 기록이 없으면(null) 이슈와 기사 연결만 쓴다', async () => {
                await insertNews('n1');
                const result = await repo.saveClusterDecision({
                    issue: issueInput(),
                    newsIds: ['n1'],
                    stageEvent: null,
                });
                expect(result.stageEventWritten).toBe(false);
                expect(await countOf('market_issue_articles')).toBe(1);
                expect(await countOf('market_issue_events')).toBe(0);
            });

            it('기사 연결이 FK로 실패하면 이슈 행도 되돌아간다', async () => {
                await insertNews('n1');
                expect(
                    await violatedConstraint(
                        repo.saveClusterDecision({
                            issue: issueInput(),
                            newsIds: ['n1', 'ghost'],
                            stageEvent: null,
                        })
                    )
                ).toBe('market_issue_articles_news_id_market_news_id_fk');
                expect(await countOf('market_issues')).toBe(0);
                expect(await countOf('market_issue_articles')).toBe(0);
            });

            it('국면 기록이 CHECK로 실패하면 앞서 쓴 이슈·기사 연결도 되돌아간다', async () => {
                await insertNews('n1');
                expect(
                    await violatedConstraint(
                        repo.saveClusterDecision({
                            issue: issueInput(),
                            newsIds: ['n1'],
                            stageEvent: {
                                stage: 'peak' as never,
                                at: NOW,
                                reaction: null,
                            },
                        })
                    )
                ).toBe('market_issue_events_stage_check');
                expect(await countOf('market_issues')).toBe(0);
                expect(await countOf('market_issue_articles')).toBe(0);
                expect(await countOf('market_issue_events')).toBe(0);
            });

            it('저장돼 있던 이슈를 갱신하는 도중 실패하면 갱신 전 값이 남는다', async () => {
                await repo.upsertIssue(issueInput({ articleCount: 4 }));
                await expect(
                    repo.saveClusterDecision({
                        issue: issueInput({ articleCount: 9 }),
                        newsIds: ['ghost'],
                        stageEvent: null,
                    })
                ).rejects.toThrow();
                const stored = await repo.findBySlug(
                    'fomc-dec-rate-decision-20261210'
                );
                expect(stored?.articleCount).toBe(4);
            });
        });

        describe('깨진 행', () => {
            const corrupt = (slug: string) =>
                client.unsafe(
                    `UPDATE "market_issues" SET reaction = '"x"'::jsonb WHERE slug = '${slug}'`
                );
            const errorSpy = () =>
                vi.spyOn(console, 'error').mockImplementation(() => {});

            it('findOpen·listActive는 깨진 행을 건너뛰고 로그를 남기며 나머지를 돌려준다', async () => {
                await repo.upsertIssue(
                    issueInput({
                        slug: 'ok',
                        status: 'published',
                        lastSeen: hoursAgo(2),
                    })
                );
                await repo.upsertIssue(
                    issueInput({
                        slug: 'bad',
                        status: 'published',
                        lastSeen: hoursAgo(1),
                    })
                );
                await corrupt('bad');
                const spy = errorSpy();
                const logged: string[] = [];
                try {
                    const open = await repo.findOpen('us', NOW);
                    const active = await repo.listActive('us', undefined, NOW);
                    logged.push(...spy.mock.calls.map(call => String(call[1])));
                    expect(open.map(i => i.slug)).toEqual(['ok']);
                    expect(active.map(i => i.slug)).toEqual(['ok']);
                } finally {
                    spy.mockRestore();
                }
                expect(logged).toHaveLength(2);
                expect(logged[0]).toContain('slug=bad, column=reaction');
            });

            it('findBySlug는 깨진 행을 던진다', async () => {
                await repo.upsertIssue(issueInput({ slug: 'bad' }));
                await corrupt('bad');
                await expect(repo.findBySlug('bad')).rejects.toThrow(
                    'slug=bad, column=reaction'
                );
            });
        });

        describe('retireQuiet', () => {
            it('마지막 기사가 기준보다 오래된 열린 이슈만 내리고 경계는 남긴다', async () => {
                await repo.upsertIssue(
                    issueInput({ slug: 'quiet-c', lastSeen: hoursAgo(49) })
                );
                await repo.upsertIssue(
                    issueInput({
                        slug: 'quiet-p',
                        status: 'published',
                        lastSeen: hoursAgo(72),
                    })
                );
                await repo.upsertIssue(
                    issueInput({ slug: 'edge', lastSeen: hoursAgo(48) })
                );
                await repo.upsertIssue(
                    issueInput({ slug: 'fresh', lastSeen: hoursAgo(1) })
                );
                await repo.upsertIssue(
                    issueInput({
                        slug: 'already',
                        status: 'retired',
                        lastSeen: hoursAgo(100),
                    })
                );
                await expect(repo.retireQuiet('us', NOW)).resolves.toBe(2);
                const rows = await client.unsafe(
                    'SELECT slug, status FROM "market_issues" ORDER BY slug'
                );
                expect(rows.map(r => [r.slug, r.status])).toEqual([
                    ['already', 'retired'],
                    ['edge', 'candidate'],
                    ['fresh', 'candidate'],
                    ['quiet-c', 'retired'],
                    ['quiet-p', 'retired'],
                ]);
            });

            it('quietHours를 받으면 그 기준을 쓴다', async () => {
                await repo.upsertIssue(
                    issueInput({ slug: 'a', lastSeen: hoursAgo(7) })
                );
                await expect(repo.retireQuiet('us', NOW, 6)).resolves.toBe(1);
            });

            it('내릴 것이 없으면 0이다', async () => {
                await expect(repo.retireQuiet('us', NOW)).resolves.toBe(0);
            });
        });

        describe('listSlugsWithPrefix', () => {
            it('접두사로 시작하는 슬러그만 돌려주고 LIKE 문자는 글자 그대로 다룬다', async () => {
                await Promise.all(
                    [
                        'fomc-20261210',
                        'fomc-20261210-2',
                        'fomcx-20261210',
                        'tariff_a-20261210',
                        'tariffxa-20261210',
                    ].map(slug => repo.upsertIssue(issueInput({ slug })))
                );
                expect(
                    (await repo.listSlugsWithPrefix('fomc-20261210')).sort()
                ).toEqual(['fomc-20261210', 'fomc-20261210-2']);
                expect(await repo.listSlugsWithPrefix('tariff_a')).toEqual([
                    'tariff_a-20261210',
                ]);
            });
        });

        interface NewsSeed {
            id: string;
            symbol?: string;
            source?: string;
            url?: string;
            publishedAt: string;
            scope: string | null;
            topic: string | null;
            eventKey?: string | null;
            titleKo?: string | null;
        }

        const seedNews = (row: NewsSeed) =>
            client.unsafe(
                `INSERT INTO "market_news" (id, symbol, source, url, published_at, title_en, title_ko, scope, topic, event_key)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
                [
                    row.id,
                    row.symbol ?? '__NEWS_GENERAL__',
                    row.source ?? 'CNBC Television',
                    row.url ?? `https://example.com/${row.id}`,
                    row.publishedAt,
                    `English ${row.id}`,
                    row.titleKo === undefined
                        ? `한국어 ${row.id}`
                        : row.titleKo,
                    row.scope,
                    row.topic,
                    row.eventKey ?? null,
                ]
            );

        describe('한국 시장 피드(__NEWS_KR__)', () => {
            const SINCE = new Date('2026-12-10T00:00:00Z');
            const UNTIL = new Date('2026-12-10T06:00:00Z');

            it('네이버 기사는 source가 모두 Naver News라 원문 주소의 매체로 읽고, 한국 버킷만 읽는다', async () => {
                await seedNews({
                    id: 'kr-hk',
                    symbol: '__NEWS_KR__',
                    source: 'Naver News',
                    url: 'https://www.hankyung.com/article/1',
                    publishedAt: '2026-12-10T01:00:00Z',
                    scope: 'market',
                    topic: 'monetary_policy',
                });
                await seedNews({
                    id: 'kr-mk',
                    symbol: '__NEWS_KR__',
                    source: 'Naver News',
                    url: 'https://www.mk.co.kr/news/1',
                    publishedAt: '2026-12-10T02:00:00Z',
                    scope: 'market',
                    topic: 'monetary_policy',
                });
                await seedNews({
                    id: 'us-1',
                    publishedAt: '2026-12-10T03:00:00Z',
                    scope: 'market',
                    topic: 'monetary_policy',
                });

                const kr = await repo.listWindowArticles(
                    '__NEWS_KR__',
                    SINCE,
                    UNTIL,
                    100
                );
                const us = await repo.listWindowArticles(
                    '__NEWS_GENERAL__',
                    SINCE,
                    UNTIL,
                    100
                );

                expect(kr.map(row => [row.id, row.outlet])).toEqual([
                    ['kr-hk', '한국경제'],
                    ['kr-mk', '매일경제'],
                ]);
                expect(us.map(row => row.id)).toEqual(['us-1']);
            });

            it('이슈에 이어진 한국 기사의 발행처도 도메인 매체로 읽는다(묶기·타임라인·브리프가 같은 이름을 쓴다)', async () => {
                const issue = await repo.upsertIssue(
                    issueInput({ slug: 'kr-bok-20261210', market: 'kr' })
                );
                await seedNews({
                    id: 'kr-yna',
                    symbol: '__NEWS_KR__',
                    source: 'Naver News',
                    url: 'https://www.yna.co.kr/view/AKR1',
                    publishedAt: '2026-12-10T01:00:00Z',
                    scope: 'market',
                    topic: 'monetary_policy',
                });
                await repo.attachArticles(issue.id, ['kr-yna']);

                const links = await repo.listArticlesOfIssues([issue.id]);
                const timeline = await repo.listIssueArticles(issue.id);

                expect(links.map(link => link.article.outlet)).toEqual([
                    '연합뉴스',
                ]);
                expect(timeline.map(article => article.outlet)).toEqual([
                    '연합뉴스',
                ]);
            });
        });

        describe('listWindowArticles', () => {
            const SINCE = new Date('2026-12-10T09:00:00Z');
            const UNTIL = new Date('2026-12-10T15:00:00Z');
            const read = () =>
                repo.listWindowArticles('__NEWS_GENERAL__', SINCE, UNTIL, 100);

            it('시장 전체 범위로 분류된 일반 피드 기사만 발행 시각 순으로 읽고 열을 모델 모양으로 돌려준다', async () => {
                await seedNews({
                    id: 'a-late',
                    publishedAt: '2026-12-10T14:00:00Z',
                    scope: 'market',
                    topic: 'macro_surprise',
                    eventKey: 'us-cpi-november-2026',
                    source: 'Fox Business',
                });
                await seedNews({
                    id: 'z-early',
                    publishedAt: '2026-12-10T10:00:00Z',
                    scope: 'market',
                    topic: 'crypto',
                });
                const rows = await read();
                expect(rows.map(r => r.id)).toEqual(['z-early', 'a-late']);
                expect(rows[1]).toEqual({
                    id: 'a-late',
                    outlet: 'Fox Business',
                    publishedAt: new Date('2026-12-10T14:00:00Z'),
                    titleKo: '한국어 a-late',
                    topic: 'macro_surprise',
                    eventKey: 'us-cpi-november-2026',
                });
                expect(rows[0]?.topic).toBe('crypto');
            });

            it('섹터·개별 범위, other 주제, 미분류, 한국어 제목 없는 행, 다른 버킷은 읽지 않는다', async () => {
                const base = { publishedAt: '2026-12-10T12:00:00Z' };
                await seedNews({
                    ...base,
                    id: 'sector',
                    scope: 'sector',
                    topic: 'megacap',
                });
                await seedNews({
                    ...base,
                    id: 'single',
                    scope: 'single',
                    topic: 'megacap',
                });
                await seedNews({
                    ...base,
                    id: 'other',
                    scope: 'market',
                    topic: 'other',
                });
                await seedNews({
                    ...base,
                    id: 'null-topic',
                    scope: 'market',
                    topic: null,
                });
                await seedNews({
                    ...base,
                    id: 'null-scope',
                    scope: null,
                    topic: 'fiscal',
                });
                await seedNews({
                    ...base,
                    id: 'no-title',
                    scope: 'market',
                    topic: 'fiscal',
                    titleKo: null,
                });
                await seedNews({
                    ...base,
                    id: 'forex',
                    scope: 'market',
                    topic: 'fiscal',
                    symbol: '__NEWS_FOREX__',
                });
                await seedNews({
                    ...base,
                    id: 'ok',
                    scope: 'market',
                    topic: 'fiscal',
                });
                expect((await read()).map(r => r.id)).toEqual(['ok']);
            });

            it('창 경계는 포함하고 1초 밖은 뺀다', async () => {
                const row = (id: string, publishedAt: string) =>
                    seedNews({
                        id,
                        publishedAt,
                        scope: 'market',
                        topic: 'fiscal',
                    });
                await row('before', '2026-12-10T08:59:59Z');
                await row('since', '2026-12-10T09:00:00Z');
                await row('until', '2026-12-10T15:00:00Z');
                await row('after', '2026-12-10T15:00:01Z');
                expect((await read()).map(r => r.id)).toEqual([
                    'since',
                    'until',
                ]);
            });

            it('상한을 넘으면 이른 기사부터 limit건만 읽는다', async () => {
                await Promise.all(
                    [10, 11, 12].map(hour =>
                        seedNews({
                            id: `h${hour}`,
                            publishedAt: `2026-12-10T${hour}:00:00Z`,
                            scope: 'market',
                            topic: 'fiscal',
                        })
                    )
                );
                const rows = await repo.listWindowArticles(
                    '__NEWS_GENERAL__',
                    SINCE,
                    UNTIL,
                    2
                );
                expect(rows.map(r => r.id)).toEqual(['h10', 'h11']);
            });

            it('발행 시각이 같으면 id 순이라 읽을 때마다 같은 순서다', async () => {
                const publishedAt = '2026-12-10T12:00:00Z';
                await seedNews({
                    id: 'b',
                    publishedAt,
                    scope: 'market',
                    topic: 'fiscal',
                });
                await seedNews({
                    id: 'a',
                    publishedAt,
                    scope: 'market',
                    topic: 'fiscal',
                });
                expect((await read()).map(r => r.id)).toEqual(['a', 'b']);
            });
        });

        describe('listArticlesOfIssues', () => {
            it('이슈 id가 비면 빈 배열이다', async () => {
                await expect(repo.listArticlesOfIssues([])).resolves.toEqual(
                    []
                );
            });

            it('요청한 이슈의 기사만 발행 시각 순으로, 창과 상관없이 전부 돌려준다', async () => {
                const a = await repo.upsertIssue(
                    issueInput({ slug: 'issue-a' })
                );
                const b = await repo.upsertIssue(
                    issueInput({ slug: 'issue-b' })
                );
                await seedNews({
                    id: 'old',
                    publishedAt: '2026-12-08T03:00:00Z',
                    scope: 'market',
                    topic: 'fiscal',
                    eventKey: 'us-government-shutdown-2026',
                    source: 'Reuters',
                });
                await seedNews({
                    id: 'new',
                    publishedAt: '2026-12-10T11:00:00Z',
                    scope: 'market',
                    topic: 'fiscal',
                });
                await seedNews({
                    id: 'elsewhere',
                    publishedAt: '2026-12-10T12:00:00Z',
                    scope: 'market',
                    topic: 'fiscal',
                });
                await repo.attachArticles(a.id, ['new', 'old']);
                await repo.attachArticles(b.id, ['elsewhere']);
                const links = await repo.listArticlesOfIssues([a.id]);
                expect(links.map(l => [l.issueId, l.article.id])).toEqual([
                    [a.id, 'old'],
                    [a.id, 'new'],
                ]);
                expect(links[0]?.article).toEqual({
                    id: 'old',
                    outlet: 'Reuters',
                    publishedAt: new Date('2026-12-08T03:00:00Z'),
                    titleKo: '한국어 old',
                    topic: 'fiscal',
                    eventKey: 'us-government-shutdown-2026',
                });
            });

            it('여러 이슈를 한 번에 읽는다', async () => {
                const a = await repo.upsertIssue(
                    issueInput({ slug: 'issue-a' })
                );
                const b = await repo.upsertIssue(
                    issueInput({ slug: 'issue-b' })
                );
                await seedNews({
                    id: 'n1',
                    publishedAt: '2026-12-10T11:00:00Z',
                    scope: 'market',
                    topic: 'fiscal',
                });
                await seedNews({
                    id: 'n2',
                    publishedAt: '2026-12-10T12:00:00Z',
                    scope: 'market',
                    topic: 'fiscal',
                });
                await repo.attachArticles(a.id, ['n1']);
                await repo.attachArticles(b.id, ['n2']);
                const links = await repo.listArticlesOfIssues([a.id, b.id]);
                expect(links.map(l => [l.issueId, l.article.id])).toEqual([
                    [a.id, 'n1'],
                    [b.id, 'n2'],
                ]);
            });

            it('한국어 제목이 없으면 영어 제목으로, 주제가 없으면 other로 받친다', async () => {
                const a = await repo.upsertIssue(
                    issueInput({ slug: 'issue-a' })
                );
                await seedNews({
                    id: 'bare',
                    publishedAt: '2026-12-10T11:00:00Z',
                    scope: null,
                    topic: null,
                    titleKo: null,
                });
                await repo.attachArticles(a.id, ['bare']);
                const [link] = await repo.listArticlesOfIssues([a.id]);
                expect(link?.article.titleKo).toBe('English bare');
                expect(link?.article.topic).toBe('other');
            });
        });

        describe('attachAnalysis(진짜 market_news)', () => {
            const analysis = {
                titleKo: '연준, 금리 동결',
                bodyKo: null,
                summaryKo: '요약이에요.',
                sentiment: 'neutral' as const,
                category: 'macro' as const,
                priceImpact: 'low' as const,
            };
            const readNews = async (id: string) => {
                const [row] = await client.unsafe(
                    `SELECT title_ko, scope, topic, event_key, analyzed_at FROM "market_news" WHERE id = '${id}'`
                );
                return row;
            };

            it('분석과 분류를 한 UPDATE로 쓰고 crypto 주제를 거부하지 않는다', async () => {
                await insertNews('a1');
                await marketNewsRepo.attachAnalysis('a1', {
                    ...analysis,
                    scope: 'market',
                    topic: 'crypto',
                    eventKey: 'crypto-selloff-2026-12',
                });
                const row = await readNews('a1');
                expect(row).toMatchObject({
                    title_ko: '연준, 금리 동결',
                    scope: 'market',
                    topic: 'crypto',
                    event_key: 'crypto-selloff-2026-12',
                });
                expect(row.analyzed_at).not.toBeNull();
            });

            it('write-once: 두 번째 호출은 분석도 분류도 덮어쓰지 않는다', async () => {
                await insertNews('a1');
                await marketNewsRepo.attachAnalysis('a1', {
                    ...analysis,
                    scope: 'market',
                    topic: 'monetary_policy',
                    eventKey: 'fomc-dec-rate-decision',
                });
                await marketNewsRepo.attachAnalysis('a1', {
                    ...analysis,
                    titleKo: '다른 제목',
                    scope: 'single',
                    topic: 'megacap',
                    eventKey: null,
                });
                expect(await readNews('a1')).toMatchObject({
                    title_ko: '연준, 금리 동결',
                    scope: 'market',
                    topic: 'monetary_policy',
                    event_key: 'fomc-dec-rate-decision',
                });
            });

            it('분류 없는 옛 카드는 분류 열을 NULL로 둔다', async () => {
                await insertNews('a1');
                await marketNewsRepo.attachAnalysis('a1', analysis);
                expect(await readNews('a1')).toMatchObject({
                    scope: null,
                    topic: null,
                    event_key: null,
                });
            });

            describe('0077이 아직 안 나간 DB(옛 topic CHECK)', () => {
                const OLD_SET =
                    "'monetary_policy','macro_surprise','fiscal','trade_sanctions','war_conflict','financial_system','market_structure','megacap','other'";
                const swapCheck = (valuesSql: string) =>
                    client.unsafe(
                        `ALTER TABLE "market_news" DROP CONSTRAINT "market_news_topic_check";
                         ALTER TABLE "market_news" ADD CONSTRAINT "market_news_topic_check" CHECK ("topic" IN (${valuesSql})) NOT VALID`
                    );
                const NEW_SET = OLD_SET.replace("'other'", "'crypto','other'");

                beforeEach(async () => {
                    await swapCheck(OLD_SET);
                    vi.spyOn(console, 'warn').mockImplementation(() => {});
                });

                afterEach(async () => {
                    vi.restoreAllMocks();
                    await swapCheck(NEW_SET);
                });

                it('crypto 행은 분석을 잃지 않고 topic만 NULL로 저장된다', async () => {
                    await insertNews('a1');
                    await marketNewsRepo.attachAnalysis('a1', {
                        ...analysis,
                        scope: 'market',
                        topic: 'crypto',
                        eventKey: 'crypto-selloff-2026-12',
                    });
                    const row = await readNews('a1');
                    expect(row).toMatchObject({
                        title_ko: '연준, 금리 동결',
                        scope: 'market',
                        topic: null,
                        event_key: 'crypto-selloff-2026-12',
                    });
                    expect(row.analyzed_at).not.toBeNull();
                    expect(console.warn).toHaveBeenCalledWith(
                        expect.stringContaining('retrying without topic')
                    );
                });

                it('옛 집합 안의 주제는 폴백 없이 그대로 저장된다', async () => {
                    await insertNews('a1');
                    await marketNewsRepo.attachAnalysis('a1', {
                        ...analysis,
                        scope: 'market',
                        topic: 'fiscal',
                        eventKey: null,
                    });
                    expect(await readNews('a1')).toMatchObject({
                        topic: 'fiscal',
                    });
                    expect(console.warn).not.toHaveBeenCalled();
                });
            });
        });

        describe('updateNewsClassification', () => {
            const readNews = async (id: string) => {
                const [row] = await client.unsafe(
                    `SELECT scope, topic, event_key FROM "market_news" WHERE id = '${id}'`
                );
                return row;
            };

            it('새 열은 NULL로 시작하고 분류를 쓴 뒤 읽으면 같은 값이다', async () => {
                await insertNews('n1');
                expect(await readNews('n1')).toEqual({
                    scope: null,
                    topic: null,
                    event_key: null,
                });
                await expect(
                    classification.updateNewsClassification('n1', {
                        scope: 'market',
                        topic: 'monetary_policy',
                        eventKey: 'fomc-dec-rate-decision',
                    })
                ).resolves.toBe(true);
                expect(await readNews('n1')).toEqual({
                    scope: 'market',
                    topic: 'monetary_policy',
                    event_key: 'fomc-dec-rate-decision',
                });
            });

            it('market이 아닌 scope의 사건 키는 저장하지 않는다', async () => {
                await insertNews('n1');
                await classification.updateNewsClassification('n1', {
                    scope: 'single',
                    topic: 'megacap',
                    eventKey: 'aapl-earnings',
                });
                expect(await readNews('n1')).toEqual({
                    scope: 'single',
                    topic: 'megacap',
                    event_key: null,
                });
            });

            it('0077 이후 crypto 주제를 저장한다', async () => {
                await insertNews('n1');
                await classification.updateNewsClassification('n1', {
                    scope: 'market',
                    topic: 'crypto',
                    eventKey: 'crypto-selloff-2026-12',
                });
                expect(await readNews('n1')).toEqual({
                    scope: 'market',
                    topic: 'crypto',
                    event_key: 'crypto-selloff-2026-12',
                });
            });

            it('없는 기사는 false다', async () => {
                await expect(
                    classification.updateNewsClassification('ghost', {
                        scope: null,
                        topic: null,
                        eventKey: null,
                    })
                ).resolves.toBe(false);
            });

            it('허용되지 않은 scope·topic은 CHECK로 거부한다', async () => {
                await insertNews('n1');
                expect(
                    await violatedConstraint(
                        classification.updateNewsClassification('n1', {
                            scope: 'global' as never,
                            topic: null,
                            eventKey: null,
                        })
                    )
                ).toBe('market_news_scope_check');
                expect(
                    await violatedConstraint(
                        classification.updateNewsClassification('n1', {
                            scope: null,
                            topic: 'sports' as never,
                            eventKey: null,
                        })
                    )
                ).toBe('market_news_topic_check');
            });

            it('event_key 부분 인덱스가 정의돼 있다', async () => {
                const [{ indexdef }] = await client.unsafe(
                    `SELECT indexdef FROM pg_indexes WHERE schemaname = '${SCHEMA}' AND indexname = 'market_news_event_key_published_at_idx'`
                );
                expect(indexdef).toContain('WHERE (event_key IS NOT NULL)');
            });
        });
        describe('브리프(제목·요약) 읽기와 쓰기', () => {
            const verified = (extra: Record<string, unknown> = {}) => ({
                verdict: 'pass' as const,
                reasons: [],
                briefVerified: true,
                ...extra,
            });
            const unverified = (extra: Record<string, unknown> = {}) => ({
                verdict: 'pass' as const,
                reasons: [],
                briefVerified: false,
                ...extra,
            });
            /** 발행됐고 마지막 기사가 `lastSeenHoursAgo` 시간 전이다. */
            const published = (
                slug: string,
                overrides: Partial<MarketIssueUpsertInput> = {}
            ) =>
                issueInput({
                    slug,
                    status: 'published',
                    firstSeen: hoursAgo(6),
                    lastSeen: hoursAgo(1),
                    ...overrides,
                });

            describe('listActivePublic', () => {
                it('브리프가 검증됐고 요약이 있는 발행 이슈만 읽는다', async () => {
                    await repo.upsertIssue(
                        published('ok-20261210', {
                            summaryKo: '요약이에요.',
                            verification: verified(),
                        })
                    );
                    await repo.upsertIssue(
                        published('no-brief-20261210', {
                            verification: unverified(),
                        })
                    );
                    await repo.upsertIssue(
                        published('flag-only-20261210', {
                            summaryKo: null,
                            verification: verified(),
                        })
                    );
                    await repo.upsertIssue(
                        published('summary-only-20261210', {
                            summaryKo: '요약만 있어요.',
                            verification: unverified(),
                        })
                    );
                    await repo.upsertIssue(
                        issueInput({
                            slug: 'candidate-20261210',
                            status: 'candidate',
                            summaryKo: '후보예요.',
                            verification: verified(),
                        })
                    );

                    const active = await repo.listActivePublic('us', 3, NOW);

                    expect(active.map(issue => issue.slug)).toEqual([
                        'ok-20261210',
                    ]);
                });

                it('거름이 자름보다 앞이다: 미검증 이슈가 최근이어도 검증된 이슈가 밀려나지 않는다', async () => {
                    await repo.upsertIssue(
                        published('verified-old-20261210', {
                            lastSeen: hoursAgo(30),
                            summaryKo: '오래됐지만 검증됐어요.',
                            verification: verified(),
                        })
                    );
                    for (const n of [1, 2, 3]) {
                        await repo.upsertIssue(
                            published(`fresh-${n}-20261210`, {
                                lastSeen: hoursAgo(n),
                                verification: unverified(),
                            })
                        );
                    }

                    const active = await repo.listActivePublic('us', 1, NOW);

                    expect(active.map(issue => issue.slug)).toEqual([
                        'verified-old-20261210',
                    ]);
                });

                it('48시간 창 경계: 47시간 59분 전은 읽고 48시간 1분 전은 읽지 않는다', async () => {
                    const at = (minutesAgo: number) =>
                        new Date(NOW.getTime() - minutesAgo * 60_000);
                    await repo.upsertIssue(
                        published('inside-20261210', {
                            lastSeen: at(47 * 60 + 59),
                            summaryKo: '창 안이에요.',
                            verification: verified(),
                        })
                    );
                    await repo.upsertIssue(
                        published('outside-20261210', {
                            lastSeen: at(48 * 60 + 1),
                            summaryKo: '창 밖이에요.',
                            verification: verified(),
                        })
                    );

                    const active = await repo.listActivePublic('us', 3, NOW);

                    expect(active.map(issue => issue.slug)).toEqual([
                        'inside-20261210',
                    ]);
                });

                it('발행 뒤 내려간(retired) 이슈는 활성이 아니다', async () => {
                    await repo.upsertIssue(
                        published('done-20261210', {
                            status: 'retired',
                            summaryKo: '끝났어요.',
                            verification: verified(),
                        })
                    );

                    await expect(
                        repo.listActivePublic('us', 3, NOW)
                    ).resolves.toEqual([]);
                });
            });

            describe('listNeedingBrief', () => {
                it('검증 표식이 없거나 거짓인 발행 이슈를 첫 보도가 빠른 순으로 읽는다', async () => {
                    await repo.upsertIssue(
                        published('late-20261210', {
                            firstSeen: hoursAgo(3),
                            verification: unverified(),
                        })
                    );
                    await repo.upsertIssue(
                        published('early-20261210', {
                            firstSeen: hoursAgo(9),
                            verification: unverified(),
                        })
                    );
                    // 키가 아예 없는 옛 행(기본값 `{}`)도 미검증이다.
                    await repo.upsertIssue(
                        published('legacy-20261210', {
                            firstSeen: hoursAgo(5),
                        })
                    );
                    await client.unsafe(
                        `UPDATE "market_issues" SET verification = '{}'::jsonb WHERE slug = 'legacy-20261210'`
                    );

                    const due = await repo.listNeedingBrief('us', 10, NOW);

                    expect(due.map(issue => issue.slug)).toEqual([
                        'early-20261210',
                        'legacy-20261210',
                        'late-20261210',
                    ]);
                });

                it('검증된 이슈, 후보, 내려간 이슈, 48시간 지난 이슈는 읽지 않는다', async () => {
                    await repo.upsertIssue(
                        published('verified-20261210', {
                            summaryKo: '검증됐어요.',
                            verification: verified(),
                        })
                    );
                    await repo.upsertIssue(
                        issueInput({
                            slug: 'candidate-20261210',
                            status: 'candidate',
                            verification: unverified(),
                        })
                    );
                    await repo.upsertIssue(
                        published('retired-20261210', {
                            status: 'retired',
                            verification: unverified(),
                        })
                    );
                    await repo.upsertIssue(
                        published('stale-20261210', {
                            lastSeen: hoursAgo(49),
                            verification: unverified(),
                        })
                    );

                    await expect(
                        repo.listNeedingBrief('us', 10, NOW)
                    ).resolves.toEqual([]);
                });

                it('limit를 지킨다', async () => {
                    for (const n of [1, 2, 3]) {
                        await repo.upsertIssue(
                            published(`i-${n}-20261210`, {
                                firstSeen: hoursAgo(10 - n),
                                verification: unverified(),
                            })
                        );
                    }

                    const due = await repo.listNeedingBrief('us', 2, NOW);

                    expect(due.map(issue => issue.slug)).toEqual([
                        'i-1-20261210',
                        'i-2-20261210',
                    ]);
                });
            });

            describe('listIssueArticles', () => {
                it('이어진 기사를 발행 시각 순으로, 한국어 제목이 없으면 영어 제목으로 읽는다', async () => {
                    const issue = await repo.upsertIssue(
                        published('with-news-20261210')
                    );
                    await client.unsafe(
                        `INSERT INTO "market_news" (id, symbol, source, url, published_at, title_en, title_ko, summary_ko)
                         VALUES ('late', '__NEWS_GENERAL__', 'CNBC', 'https://example.com/late', '2026-12-10T11:00:00Z', 'Late', '늦은 기사', '늦은 요약'),
                                ('early', '__NEWS_GENERAL__', 'Reuters', 'https://example.com/early', '2026-12-10T10:00:00Z', 'Early headline', NULL, NULL)`
                    );
                    await repo.attachArticles(issue.id, ['late', 'early']);

                    const articles = await repo.listIssueArticles(issue.id);

                    expect(articles).toEqual([
                        {
                            id: 'early',
                            outlet: 'Reuters',
                            publishedAt: '2026-12-10T10:00:00.000Z',
                            titleKo: 'Early headline',
                            url: 'https://example.com/early',
                            summaryKo: null,
                        },
                        {
                            id: 'late',
                            outlet: 'CNBC',
                            publishedAt: '2026-12-10T11:00:00.000Z',
                            titleKo: '늦은 기사',
                            url: 'https://example.com/late',
                            summaryKo: '늦은 요약',
                        },
                    ]);
                });

                it('다른 이슈의 기사는 섞지 않는다', async () => {
                    const a = await repo.upsertIssue(published('a-20261210'));
                    const b = await repo.upsertIssue(published('b-20261210'));
                    await insertNews('n-a');
                    await insertNews('n-b');
                    await repo.attachArticles(a.id, ['n-a']);
                    await repo.attachArticles(b.id, ['n-b']);

                    const articles = await repo.listIssueArticles(a.id);

                    expect(articles.map(article => article.id)).toEqual([
                        'n-a',
                    ]);
                });
            });

            describe('saveBrief', () => {
                it('제목·요약·검증 기록·색인 대상 여부를 쓰고 다른 열은 건드리지 않는다', async () => {
                    const issue = await repo.upsertIssue(
                        published('brief-20261210', {
                            reaction: [
                                { metric: 'index_futures', value: -0.9 },
                            ],
                            verification: unverified({ peak: 1.4 }),
                        })
                    );

                    const written = await repo.saveBrief(issue.id, {
                        titleKo: '미국 도매물가 급등',
                        summaryKo: '도매물가가 올랐어요.',
                        verification: verified({ peak: 1.4 }),
                        indexable: true,
                    });

                    expect(written).toBe(true);
                    const after = await repo.findBySlug('brief-20261210');
                    expect(after).toMatchObject({
                        titleKo: '미국 도매물가 급등',
                        summaryKo: '도매물가가 올랐어요.',
                        indexable: true,
                        status: 'published',
                        stage: 'start',
                        articleCount: 4,
                        reaction: [{ metric: 'index_futures', value: -0.9 }],
                        verification: verified({ peak: 1.4 }),
                    });
                });

                it('이미 검증된 이슈는 덮지 않는다(재실행·경합에서 한 번만 쓴다)', async () => {
                    const issue = await repo.upsertIssue(
                        published('twice-20261210', {
                            titleKo: '처음 제목',
                            summaryKo: '처음 요약이에요.',
                            verification: verified(),
                        })
                    );

                    const written = await repo.saveBrief(issue.id, {
                        titleKo: '다른 제목',
                        summaryKo: '다른 요약이에요.',
                        verification: verified(),
                        indexable: true,
                    });

                    expect(written).toBe(false);
                    await expect(
                        repo.findBySlug('twice-20261210')
                    ).resolves.toMatchObject({
                        titleKo: '처음 제목',
                        summaryKo: '처음 요약이에요.',
                    });
                });

                it('없는 id면 false다', async () => {
                    await expect(
                        repo.saveBrief('00000000-0000-0000-0000-000000000000', {
                            titleKo: '제목',
                            summaryKo: '요약이에요.',
                            verification: verified(),
                            indexable: false,
                        })
                    ).resolves.toBe(false);
                });

                it('브리프가 저장된 뒤 판정 단계가 같은 이슈를 다시 써도 제목과 요약이 남는다', async () => {
                    const issue = await repo.upsertIssue(
                        published('keeps-20261210', {
                            titleKo: '첫 기사 제목',
                            verification: unverified(),
                        })
                    );
                    await repo.saveBrief(issue.id, {
                        titleKo: '브리프 제목',
                        summaryKo: '브리프 요약이에요.',
                        verification: verified(),
                        indexable: false,
                    });

                    // 판정 단계(`persistDecision`)는 읽어 둔 제목을 다시 넘기고 요약은 null로 보낸다.
                    await repo.upsertIssue(
                        published('keeps-20261210', {
                            titleKo: '브리프 제목',
                            summaryKo: null,
                            lastSeen: hoursAgo(0.5),
                            articleCount: 9,
                            verification: verified(),
                        })
                    );

                    await expect(
                        repo.findBySlug('keeps-20261210')
                    ).resolves.toMatchObject({
                        titleKo: '브리프 제목',
                        summaryKo: '브리프 요약이에요.',
                        articleCount: 9,
                    });
                });
            });

            describe('saveBriefAttempt', () => {
                it('검증 기록만 쓰고 제목·요약은 그대로 둔다', async () => {
                    const issue = await repo.upsertIssue(
                        published('attempt-20261210', {
                            verification: unverified(),
                        })
                    );

                    const written = await repo.saveBriefAttempt(
                        issue.id,
                        unverified({
                            brief: {
                                rejections: 1,
                                lastAttemptAt: NOW.toISOString(),
                                promptVersions: null,
                                problems: ['number: 3.2%'],
                            },
                        })
                    );

                    expect(written).toBe(true);
                    const after = await repo.findBySlug('attempt-20261210');
                    expect(after?.verification.brief?.rejections).toBe(1);
                    expect(after?.verification.briefVerified).toBe(false);
                    expect(after?.summaryKo).toBeNull();
                });

                it('이미 검증된 이슈의 검증 기록은 덮지 않는다', async () => {
                    const issue = await repo.upsertIssue(
                        published('done-attempt-20261210', {
                            summaryKo: '요약이에요.',
                            verification: verified(),
                        })
                    );

                    const written = await repo.saveBriefAttempt(
                        issue.id,
                        unverified()
                    );

                    expect(written).toBe(false);
                    await expect(
                        repo.findBySlug('done-attempt-20261210')
                    ).resolves.toMatchObject({
                        verification: verified(),
                    });
                });
            });

            describe('해설: listNeedingExplainer · saveExplainerResult', () => {
                const EXPLAINER = {
                    titleKo: '거래 시간 변경 해설',
                    summaryKo: '거래소가 거래 시간을 바꿨어요.',
                    sections: [
                        {
                            heading: '무엇이 바뀌나요',
                            body: '정규장 시간이 달라져요.',
                            sourceIds: ['s1'],
                        },
                    ],
                    sources: [
                        {
                            id: 's1',
                            publisher: '미국 증권거래위원회',
                            url: 'https://www.sec.gov/a',
                            title: '공지',
                        },
                    ],
                    generatedAt: NOW.toISOString(),
                    model: 'deepseek-v4.1-pro',
                    promptVersions: 'w1/v1',
                };
                const ATTEMPT = {
                    attempts: 1,
                    lastAttemptAt: NOW.toISOString(),
                    outcome: 'verified' as const,
                };

                it('해설이 없고 브리프가 검증된 발행 이슈 중 주제가 맞는 것만, 최근 순으로 읽는다', async () => {
                    await repo.upsertIssue(
                        published('structure-old-20261210', {
                            topic: 'market_structure',
                            lastSeen: hoursAgo(30),
                            summaryKo: '요약이에요.',
                            verification: verified(),
                        })
                    );
                    await repo.upsertIssue(
                        published('policy-new-20261210', {
                            topic: 'monetary_policy',
                            lastSeen: hoursAgo(2),
                            summaryKo: '요약이에요.',
                            verification: verified(),
                        })
                    );
                    await repo.upsertIssue(
                        published('macro-20261210', {
                            topic: 'macro_surprise',
                            summaryKo: '요약이에요.',
                            verification: verified(),
                        })
                    );
                    await repo.upsertIssue(
                        published('unbriefed-20261210', {
                            topic: 'monetary_policy',
                            verification: unverified(),
                        })
                    );
                    await repo.upsertIssue(
                        published('too-old-20261201', {
                            topic: 'monetary_policy',
                            lastSeen: hoursAgo(24 * 10),
                            summaryKo: '요약이에요.',
                            verification: verified(),
                        })
                    );

                    const rows = await repo.listNeedingExplainer(
                        'us',
                        ['market_structure', 'monetary_policy'],
                        10,
                        NOW
                    );

                    expect(rows.map(row => row.slug)).toEqual([
                        'policy-new-20261210',
                        'structure-old-20261210',
                    ]);
                });

                it('시도 상한에 닿았거나 재시도 간격 안인 최근 이슈가 limit을 채워도 오래된 대상이 읽힌다', async () => {
                    const maxed = await repo.upsertIssue(
                        published('maxed-20261210', {
                            topic: 'market_structure',
                            lastSeen: hoursAgo(1),
                            summaryKo: '요약이에요.',
                            verification: verified(),
                        })
                    );
                    const recent = await repo.upsertIssue(
                        published('recent-attempt-20261210', {
                            topic: 'market_structure',
                            lastSeen: hoursAgo(2),
                            summaryKo: '요약이에요.',
                            verification: verified(),
                        })
                    );
                    const gap = await repo.upsertIssue(
                        published('gap-passed-20261210', {
                            topic: 'market_structure',
                            lastSeen: hoursAgo(3),
                            summaryKo: '요약이에요.',
                            verification: verified(),
                        })
                    );
                    await repo.upsertIssue(
                        published('old-eligible-20261210', {
                            topic: 'market_structure',
                            lastSeen: hoursAgo(40),
                            summaryKo: '요약이에요.',
                            verification: verified(),
                        })
                    );
                    await repo.saveExplainerResult(maxed.id, {
                        explainerAttempt: {
                            attempts: 3,
                            lastAttemptAt: hoursAgo(48).toISOString(),
                            outcome: 'rejected',
                        },
                    });
                    await repo.saveExplainerResult(recent.id, {
                        explainerAttempt: {
                            attempts: 1,
                            lastAttemptAt: hoursAgo(1).toISOString(),
                            outcome: 'rejected',
                        },
                    });
                    await repo.saveExplainerResult(gap.id, {
                        explainerAttempt: {
                            attempts: 2,
                            lastAttemptAt: hoursAgo(24).toISOString(),
                            outcome: 'rejected',
                        },
                    });

                    const rows = await repo.listNeedingExplainer(
                        'us',
                        ['market_structure'],
                        2,
                        NOW
                    );

                    expect(rows.map(row => row.slug)).toEqual([
                        'gap-passed-20261210',
                        'old-eligible-20261210',
                    ]);
                });

                it('시도 기록의 값이 깨진 행이 있어도 쿼리가 실패하지 않고 그 행은 시도 기록이 없는 것처럼 대상이 된다', async () => {
                    const badTime = await repo.upsertIssue(
                        published('bad-time-20261210', {
                            topic: 'market_structure',
                            lastSeen: hoursAgo(1),
                            summaryKo: '요약이에요.',
                            verification: verified(),
                        })
                    );
                    const badCount = await repo.upsertIssue(
                        published('bad-count-20261210', {
                            topic: 'market_structure',
                            lastSeen: hoursAgo(2),
                            summaryKo: '요약이에요.',
                            verification: verified(),
                        })
                    );
                    const blocked = await repo.upsertIssue(
                        published('blocked-20261210', {
                            topic: 'market_structure',
                            lastSeen: hoursAgo(3),
                            summaryKo: '요약이에요.',
                            verification: verified(),
                        })
                    );
                    await repo.saveExplainerResult(badTime.id, {
                        explainerAttempt: {
                            attempts: 1,
                            lastAttemptAt: 'not-a-date',
                            outcome: 'rejected',
                        },
                    });
                    await repo.saveExplainerResult(badCount.id, {
                        explainerAttempt: {
                            attempts: 'many',
                            lastAttemptAt: hoursAgo(1).toISOString(),
                            outcome: 'rejected',
                        } as never,
                    });
                    await repo.saveExplainerResult(blocked.id, {
                        explainerAttempt: {
                            attempts: 3,
                            lastAttemptAt: hoursAgo(48).toISOString(),
                            outcome: 'rejected',
                        },
                    });

                    const rows = await repo.listNeedingExplainer(
                        'us',
                        ['market_structure'],
                        10,
                        NOW
                    );

                    expect(rows.map(row => row.slug)).toEqual([
                        'bad-time-20261210',
                        'bad-count-20261210',
                    ]);
                });

                it('해설을 저장하면 다른 검증 기록은 그대로 두고 해설과 시도 기록을 합친다', async () => {
                    const issue = await repo.upsertIssue(
                        published('save-explainer-20261210', {
                            topic: 'market_structure',
                            summaryKo: '요약이에요.',
                            verification: verified(),
                        })
                    );

                    const written = await repo.saveExplainerResult(issue.id, {
                        explainer: EXPLAINER,
                        explainerAttempt: ATTEMPT,
                    });

                    expect(written).toBe(true);
                    const after = await repo.findBySlug(
                        'save-explainer-20261210'
                    );
                    expect(after?.verification).toMatchObject({
                        ...verified(),
                        explainer: EXPLAINER,
                        explainerAttempt: ATTEMPT,
                    });
                    await expect(
                        repo.listNeedingExplainer(
                            'us',
                            ['market_structure'],
                            10,
                            NOW
                        )
                    ).resolves.toEqual([]);
                });

                it('실패한 시도는 시도 기록만 남기고 해설이 없어 다시 후보가 된다', async () => {
                    const issue = await repo.upsertIssue(
                        published('failed-explainer-20261210', {
                            topic: 'market_structure',
                            summaryKo: '요약이에요.',
                            verification: verified(),
                        })
                    );

                    await repo.saveExplainerResult(issue.id, {
                        explainerAttempt: {
                            ...ATTEMPT,
                            // 재시도 간격이 지난 시도여야 다시 후보다.
                            lastAttemptAt: hoursAgo(24).toISOString(),
                            outcome: 'rejected',
                        },
                    });

                    const [again] = await repo.listNeedingExplainer(
                        'us',
                        ['market_structure'],
                        10,
                        NOW
                    );
                    expect(again?.verification.explainerAttempt?.outcome).toBe(
                        'rejected'
                    );
                    expect(again?.verification.explainer).toBeUndefined();
                });

                it('이미 해설이 있으면 덮지 않는다', async () => {
                    const issue = await repo.upsertIssue(
                        published('keep-explainer-20261210', {
                            topic: 'market_structure',
                            summaryKo: '요약이에요.',
                            verification: verified(),
                        })
                    );
                    await repo.saveExplainerResult(issue.id, {
                        explainer: EXPLAINER,
                        explainerAttempt: ATTEMPT,
                    });

                    const written = await repo.saveExplainerResult(issue.id, {
                        explainer: { ...EXPLAINER, titleKo: '다른 제목' },
                        explainerAttempt: { ...ATTEMPT, attempts: 2 },
                    });

                    expect(written).toBe(false);
                    const after = await repo.findBySlug(
                        'keep-explainer-20261210'
                    );
                    expect(after?.verification.explainer?.titleKo).toBe(
                        EXPLAINER.titleKo
                    );
                });
            });

            describe('listPublicSlugs', () => {
                it('발행됐거나 내려간 검증 이슈의 슬러그만, 기간 제한 없이 최근 순으로 읽는다', async () => {
                    await repo.upsertIssue(
                        published('recent-20261210', {
                            lastSeen: hoursAgo(2),
                            summaryKo: '최근이에요.',
                            verification: verified(),
                        })
                    );
                    await repo.upsertIssue(
                        published('ancient-retired-20260101', {
                            status: 'retired',
                            lastSeen: hoursAgo(24 * 300),
                            summaryKo: '아주 오래됐어요.',
                            verification: verified(),
                        })
                    );
                    await repo.upsertIssue(
                        issueInput({
                            slug: 'candidate-20261210',
                            status: 'candidate',
                            summaryKo: '후보예요.',
                            verification: verified(),
                        })
                    );

                    await expect(
                        repo.listPublicSlugs('us', 10)
                    ).resolves.toEqual([
                        'recent-20261210',
                        'ancient-retired-20260101',
                    ]);
                });

                it('limit를 지킨다', async () => {
                    for (const n of [1, 2, 3]) {
                        await repo.upsertIssue(
                            published(`s-${n}-20261210`, {
                                lastSeen: hoursAgo(n),
                                summaryKo: '요약이에요.',
                                verification: verified(),
                            })
                        );
                    }

                    await expect(
                        repo.listPublicSlugs('us', 2)
                    ).resolves.toEqual(['s-1-20261210', 's-2-20261210']);
                });
            });

            describe('listPublicSince', () => {
                it('발행됐거나 발행 뒤 내려간 검증 이슈를 마지막 기사 최근 순으로 읽는다', async () => {
                    await repo.upsertIssue(
                        published('recent-20261210', {
                            lastSeen: hoursAgo(2),
                            summaryKo: '최근이에요.',
                            verification: verified(),
                        })
                    );
                    await repo.upsertIssue(
                        published('old-retired-20261210', {
                            status: 'retired',
                            lastSeen: hoursAgo(24 * 30),
                            summaryKo: '한 달 전이에요.',
                            verification: verified(),
                        })
                    );

                    const items = await repo.listPublicSince(
                        'us',
                        hoursAgo(24 * 90),
                        10
                    );

                    expect(items.map(issue => issue.slug)).toEqual([
                        'recent-20261210',
                        'old-retired-20261210',
                    ]);
                });

                it('기준 시각 이전, 후보, 미검증, 요약 없음은 읽지 않는다', async () => {
                    await repo.upsertIssue(
                        published('too-old-20261210', {
                            status: 'retired',
                            lastSeen: hoursAgo(24 * 91),
                            summaryKo: '너무 오래됐어요.',
                            verification: verified(),
                        })
                    );
                    await repo.upsertIssue(
                        issueInput({
                            slug: 'candidate-20261210',
                            status: 'candidate',
                            summaryKo: '후보예요.',
                            verification: verified(),
                        })
                    );
                    await repo.upsertIssue(
                        published('unverified-20261210', {
                            summaryKo: '미검증이에요.',
                            verification: unverified(),
                        })
                    );
                    await repo.upsertIssue(
                        published('no-summary-20261210', {
                            verification: verified(),
                        })
                    );

                    await expect(
                        repo.listPublicSince('us', hoursAgo(24 * 90), 10)
                    ).resolves.toEqual([]);
                });

                it('limit를 지킨다', async () => {
                    for (const n of [1, 2, 3]) {
                        await repo.upsertIssue(
                            published(`p-${n}-20261210`, {
                                lastSeen: hoursAgo(n),
                                summaryKo: '요약이에요.',
                                verification: verified(),
                            })
                        );
                    }

                    const items = await repo.listPublicSince(
                        'us',
                        hoursAgo(24 * 90),
                        2
                    );

                    expect(items.map(issue => issue.slug)).toEqual([
                        'p-1-20261210',
                        'p-2-20261210',
                    ]);
                });
            });

            describe('listPublicFirstSeenBetween', () => {
                const at = (iso: string) => new Date(iso);
                const seed = (
                    slug: string,
                    firstSeen: string,
                    overrides: Partial<MarketIssueUpsertInput> = {}
                ) =>
                    repo.upsertIssue(
                        published(slug, {
                            firstSeen: at(firstSeen),
                            lastSeen: at('2026-12-10T08:00:00Z'),
                            summaryKo: '요약이에요.',
                            verification: verified(),
                            ...overrides,
                        })
                    );

                it('처음 보도된 시각이 [start, end)인 이슈만 최근 순으로 읽는다(끝은 포함하지 않는다)', async () => {
                    await seed('before-20261130', '2026-11-30T23:59:59Z');
                    await seed('first-20261201', '2026-12-01T00:00:00Z');
                    await seed('mid-20261205', '2026-12-05T12:00:00Z');
                    await seed('next-20270101', '2027-01-01T00:00:00Z');

                    const items = await repo.listPublicFirstSeenBetween(
                        'us',
                        at('2026-12-01T00:00:00Z'),
                        at('2027-01-01T00:00:00Z'),
                        10
                    );

                    expect(items.map(issue => issue.slug)).toEqual([
                        'mid-20261205',
                        'first-20261201',
                    ]);
                });

                it('마지막 기사가 아니라 처음 보도된 달로 가른다(이어진 이슈는 처음 달에 남는다)', async () => {
                    await seed('carried-20261130', '2026-11-30T20:00:00Z', {
                        lastSeen: at('2026-12-02T08:00:00Z'),
                    });

                    await expect(
                        repo.listPublicFirstSeenBetween(
                            'us',
                            at('2026-12-01T00:00:00Z'),
                            at('2027-01-01T00:00:00Z'),
                            10
                        )
                    ).resolves.toEqual([]);
                });

                it('다른 시장 이슈, 후보, 미검증은 읽지 않고 limit를 지킨다', async () => {
                    await seed('kr-20261205', '2026-12-05T00:00:00Z', {
                        market: 'kr',
                    });
                    await seed('cand-20261205', '2026-12-05T00:00:00Z', {
                        status: 'candidate',
                    });
                    await seed('unver-20261205', '2026-12-05T00:00:00Z', {
                        verification: unverified(),
                    });
                    await seed('a-20261203', '2026-12-03T00:00:00Z');
                    await seed('b-20261204', '2026-12-04T00:00:00Z');

                    const items = await repo.listPublicFirstSeenBetween(
                        'us',
                        at('2026-12-01T00:00:00Z'),
                        at('2027-01-01T00:00:00Z'),
                        1
                    );

                    expect(items.map(issue => issue.slug)).toEqual([
                        'b-20261204',
                    ]);
                });
            });

            describe('listWeeklyActivity', () => {
                const statusOf = (
                    slug: string
                ): 'published' | 'retired' | 'candidate' => {
                    if (slug.includes('retired')) return 'retired';
                    if (slug.includes('candidate')) return 'candidate';
                    return 'published';
                };
                const setTimes = (
                    slug: string,
                    createdHoursAgo: number,
                    updatedHoursAgo: number
                ) =>
                    client.unsafe(
                        `UPDATE "market_issues" SET created_at = now() - interval '${createdHoursAgo} hours', updated_at = now() - interval '${updatedHoursAgo} hours' WHERE slug = '${slug}'`
                    );

                it('기간 안에 만들어진 공개 이슈만 읽고, 기간 안에 내려간 이슈를 센다', async () => {
                    for (const slug of [
                        'new-pub-20261210',
                        'new-retired-20261210',
                        'old-pub-20261210',
                        'new-unverified-20261210',
                        'new-candidate-20261210',
                    ]) {
                        await repo.upsertIssue(
                            published(slug, {
                                status: statusOf(slug),
                                summaryKo: '요약이에요.',
                                verification: slug.includes('unverified')
                                    ? unverified()
                                    : verified(),
                            })
                        );
                    }
                    await setTimes('new-pub-20261210', 24, 24);
                    await setTimes('new-retired-20261210', 48, 2);
                    await setTimes('old-pub-20261210', 24 * 10, 24 * 10);
                    await setTimes('new-unverified-20261210', 24, 24);
                    await setTimes('new-candidate-20261210', 24, 24);
                    const since = new Date(Date.now() - 24 * 7 * 3_600_000);

                    const result = await repo.listWeeklyActivity('us', since);

                    expect({
                        published: result.published.map(issue => issue.slug),
                        retiredCount: result.retiredCount,
                    }).toEqual({
                        published: ['new-pub-20261210', 'new-retired-20261210'],
                        retiredCount: 1,
                    });
                });

                it('오래전에 내려간 이슈는 내려간 수에 세지 않는다', async () => {
                    await repo.upsertIssue(
                        published('long-retired-20261210', {
                            status: 'retired',
                            summaryKo: '요약이에요.',
                            verification: verified(),
                        })
                    );
                    await setTimes('long-retired-20261210', 24 * 20, 24 * 15);

                    const result = await repo.listWeeklyActivity(
                        'us',
                        new Date(Date.now() - 24 * 7 * 3_600_000)
                    );

                    expect(result).toEqual({
                        published: [],
                        retiredCount: 0,
                    });
                });
            });
        });

        describe('시장 분리: 한국 행은 미국 읽기에 나오지 않고 그 반대도 같다', () => {
            const brief = {
                verdict: 'pass' as const,
                reasons: [],
                briefVerified: true,
            };
            const unbriefed = { ...brief, briefVerified: false };
            const seed = (market: 'us' | 'kr') =>
                Promise.all([
                    // 공개: 발행됐고 브리프가 검증됐다.
                    repo.upsertIssue(
                        issueInput({
                            slug: `${market}-pub`,
                            market,
                            status: 'published',
                            summaryKo: '요약이에요.',
                            verification: brief,
                            lastSeen: hoursAgo(1),
                        })
                    ),
                    // 브리프 대기: 발행됐고 요약이 없다.
                    repo.upsertIssue(
                        issueInput({
                            slug: `${market}-unbriefed`,
                            market,
                            status: 'published',
                            verification: unbriefed,
                            lastSeen: hoursAgo(2),
                        })
                    ),
                    // 후보: 열린 이슈지만 발행 전이다.
                    repo.upsertIssue(
                        issueInput({
                            slug: `${market}-cand`,
                            market,
                            status: 'candidate',
                            lastSeen: hoursAgo(3),
                        })
                    ),
                    // 내려간 공개 이슈(사이트맵·슬러그·주간 현황에 든다).
                    repo.upsertIssue(
                        issueInput({
                            slug: `${market}-retired`,
                            market,
                            status: 'retired',
                            summaryKo: '내려간 이슈예요.',
                            verification: brief,
                            lastSeen: hoursAgo(30),
                        })
                    ),
                    // 48시간 넘게 조용한 후보: 퇴장 대상.
                    repo.upsertIssue(
                        issueInput({
                            slug: `${market}-quiet`,
                            market,
                            status: 'candidate',
                            lastSeen: hoursAgo(60),
                        })
                    ),
                ]);

            beforeEach(async () => {
                await seed('us');
                await seed('kr');
            });

            const slugs = (records: readonly MarketIssueRecord[]) =>
                records.map(record => record.slug).toSorted();

            it.each(['us', 'kr'] as const)(
                'findOpen·listActive·listActivePublic은 %s 행만 읽는다',
                async market => {
                    expect(slugs(await repo.findOpen(market, NOW))).toEqual(
                        [
                            `${market}-cand`,
                            `${market}-pub`,
                            `${market}-unbriefed`,
                        ].toSorted()
                    );
                    expect(
                        slugs(await repo.listActive(market, 10, NOW))
                    ).toEqual(
                        [`${market}-pub`, `${market}-unbriefed`].toSorted()
                    );
                    expect(
                        slugs(await repo.listActivePublic(market, 10, NOW))
                    ).toEqual([`${market}-pub`]);
                }
            );

            it.each(['us', 'kr'] as const)(
                'listNeedingBrief는 %s의 브리프 대기만 읽는다',
                async market => {
                    expect(
                        slugs(await repo.listNeedingBrief(market, 10, NOW))
                    ).toEqual([`${market}-unbriefed`]);
                }
            );

            it.each(['us', 'kr'] as const)(
                'listNeedingExplainer는 %s의 해설 대상만 읽는다',
                async market => {
                    expect(
                        slugs(
                            await repo.listNeedingExplainer(
                                market,
                                ['monetary_policy'],
                                10,
                                NOW
                            )
                        )
                    ).toEqual([`${market}-pub`]);
                }
            );

            it.each(['us', 'kr'] as const)(
                'listPublicSince·listPublicSlugs는 %s의 공개 이슈만 읽는다',
                async market => {
                    const since = hoursAgo(24 * 7);
                    expect(
                        slugs(await repo.listPublicSince(market, since, 10))
                    ).toEqual(
                        [`${market}-pub`, `${market}-retired`].toSorted()
                    );
                    expect(
                        (await repo.listPublicSlugs(market, 10)).toSorted()
                    ).toEqual(
                        [`${market}-pub`, `${market}-retired`].toSorted()
                    );
                }
            );

            it.each(['us', 'kr'] as const)(
                'listWeeklyActivity는 %s의 공개 이슈와 내려간 수만 센다',
                async market => {
                    const result = await repo.listWeeklyActivity(
                        market,
                        new Date(Date.now() - 24 * 7 * 3_600_000)
                    );

                    expect(slugs(result.published)).toEqual(
                        [`${market}-pub`, `${market}-retired`].toSorted()
                    );
                    // 상태가 바뀐 시각(`updated_at`)은 방금이라 그 시장의 내려간 행 하나다(다른 시장 행은 세지 않는다).
                    expect(result.retiredCount).toBe(1);
                }
            );

            it('retireQuiet은 부른 시장의 조용한 이슈만 내리고 다른 시장 행은 그대로 둔다', async () => {
                await expect(repo.retireQuiet('kr', NOW)).resolves.toBe(1);

                const stored = await Promise.all([
                    repo.findBySlug('kr-quiet'),
                    repo.findBySlug('us-quiet'),
                ]);
                expect(stored.map(issue => issue?.status)).toEqual([
                    'retired',
                    'candidate',
                ]);

                await expect(repo.retireQuiet('us', NOW)).resolves.toBe(1);
                expect((await repo.findBySlug('us-quiet'))?.status).toBe(
                    'retired'
                );
            });
        });
    }
);
