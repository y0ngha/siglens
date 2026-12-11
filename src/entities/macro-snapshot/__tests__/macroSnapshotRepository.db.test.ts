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
import { describeTarget } from '../../../../db/scripts/lib/dbTarget';
import migrationSql from '../../../../drizzle/0072_macro_snapshots.sql?raw';
import { DrizzleMacroSnapshotRepository } from '../api/macroSnapshotRepository';
import type { MacroSnapshotRow } from '../model';

vi.mock('server-only', () => ({}));

/**
 * 거시 스냅샷 저장소(`macro_snapshots`)를 진짜 Postgres에서 본다(TESTING.md#TE-55). 복합 PK 충돌 무시, 반열린 범위,
 * 절대 거리 정렬, numeric 왕복은 모킹된 DB로는 보이지 않는다. `TEST_DATABASE_URL`이 없으면 건너뛴다. 로컬 실행:
 *   yarn db:dev:up
 *   TEST_DATABASE_URL=postgres://siglens:siglens@localhost:5435/siglens_dev yarn test macroSnapshotRepository.db.test.ts
 * 접속 대상이 로컬이 아니면 거부하고, 임시 스키마에 `0072_macro_snapshots.sql`을 적용한 뒤 끝나면 스키마를 지운다.
 */
const URL = process.env.TEST_DATABASE_URL;
const SCHEMA = `macro_snapshots_test_${process.pid}`;

const MIGRATION_STATEMENTS = migrationSql.split('--> statement-breakpoint');

const row = (
    slot: string,
    instrument: string,
    price: number,
    overrides: Partial<MacroSnapshotRow> = {}
): MacroSnapshotRow => ({
    slotAt: new Date(slot),
    instrument,
    price,
    changePct: null,
    quoteAt: null,
    source: 'fmp',
    ...overrides,
});

describe.skipIf(!URL)(
    '거시 스냅샷 저장소가 진짜 Postgres에서 규칙대로 동작한다',
    () => {
        const admin = postgres(URL as string, { max: 1 });
        const client = postgres(URL as string, {
            max: 2,
            connection: { search_path: SCHEMA },
        });
        const repo = new DrizzleMacroSnapshotRepository(
            drizzle(client, { schema })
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
            await client.unsafe('TRUNCATE "macro_snapshots"');
        });

        afterAll(async () => {
            await admin?.unsafe(`DROP SCHEMA IF EXISTS "${SCHEMA}" CASCADE`);
            await client?.end();
            await admin?.end();
        });

        describe('insertSlot', () => {
            it('행을 쓰고 numeric과 null을 같은 값으로 읽는다', async () => {
                const written = await repo.insertSlot([
                    row('2026-12-10T10:00:00Z', '^GSPC', 6012.345678, {
                        changePct: -0.4321,
                        quoteAt: new Date('2026-12-10T09:59:41Z'),
                    }),
                    row('2026-12-10T10:00:00Z', '^TNX', 4.123456, {
                        source: 'yahoo',
                    }),
                ]);
                expect(written).toBe(2);
                const [spx] = await repo.readRange(
                    '^GSPC',
                    new Date('2026-12-10T10:00:00Z'),
                    new Date('2026-12-10T10:15:00Z')
                );
                expect(spx).toEqual({
                    slotAt: new Date('2026-12-10T10:00:00Z'),
                    instrument: '^GSPC',
                    price: 6012.345678,
                    changePct: -0.4321,
                    quoteAt: new Date('2026-12-10T09:59:41Z'),
                    source: 'fmp',
                });
                const [tnx] = await repo.readRange(
                    '^TNX',
                    new Date('2026-12-10T10:00:00Z'),
                    new Date('2026-12-10T10:15:00Z')
                );
                expect(tnx).toMatchObject({
                    changePct: null,
                    quoteAt: null,
                    source: 'yahoo',
                });
            });

            it('price가 유한하지 않은 행은 건너뛰고 changePct가 유한하지 않으면 null로 쓴다', async () => {
                const written = await repo.insertSlot([
                    row('2026-12-10T10:00:00Z', 'NANX', NaN),
                    row('2026-12-10T10:00:00Z', 'INFX', Infinity),
                    row('2026-12-10T10:00:00Z', 'OKX', 5, {
                        changePct: Infinity,
                    }),
                ]);
                expect(written).toBe(1);
                const from = new Date('2026-12-10T10:00:00Z');
                const to = new Date('2026-12-10T10:15:00Z');
                expect(await repo.readRange('NANX', from, to)).toEqual([]);
                expect(await repo.readRange('INFX', from, to)).toEqual([]);
                const [ok] = await repo.readRange('OKX', from, to);
                expect(ok).toMatchObject({ price: 5, changePct: null });
            });

            it('아주 작은 값은 지수 표기로 넘어가도 쓰이고 컬럼 정밀도(소수 6자리)로 읽힌다', async () => {
                await repo.insertSlot([
                    row('2026-12-10T10:00:00Z', 'TINY6', 1e-6),
                    row('2026-12-10T10:00:00Z', 'TINY7', 1e-7),
                ]);
                const from = new Date('2026-12-10T10:00:00Z');
                const to = new Date('2026-12-10T10:15:00Z');
                const [six] = await repo.readRange('TINY6', from, to);
                const [seven] = await repo.readRange('TINY7', from, to);
                expect(six?.price).toBe(1e-6);
                expect(seven?.price).toBe(0);
            });

            it('같은 키를 다시 넣으면 첫 값이 남고 0행을 쓴다(멱등)', async () => {
                await repo.insertSlot([
                    row('2026-12-10T10:00:00Z', 'GCUSD', 1),
                ]);
                const again = await repo.insertSlot([
                    row('2026-12-10T10:00:00Z', 'GCUSD', 2),
                    row('2026-12-10T10:00:00Z', 'BTCUSD', 3),
                ]);
                expect(again).toBe(1);
                const [gold] = await repo.readRange(
                    'GCUSD',
                    new Date('2026-12-10T10:00:00Z'),
                    new Date('2026-12-10T10:15:00Z')
                );
                expect(gold?.price).toBe(1);
            });

            it('한 입력 안의 중복 키도 실패하지 않고 첫 행만 남긴다', async () => {
                const written = await repo.insertSlot([
                    row('2026-12-10T10:00:00Z', 'CL=F', 70, {
                        source: 'yahoo',
                    }),
                    row('2026-12-10T10:00:00Z', 'CL=F', 71, {
                        source: 'yahoo',
                    }),
                ]);
                expect(written).toBe(1);
                const [oil] = await repo.readRange(
                    'CL=F',
                    new Date('2026-12-10T10:00:00Z'),
                    new Date('2026-12-10T10:15:00Z')
                );
                expect(oil?.price).toBe(70);
            });

            it('빈 입력은 쿼리 없이 0이다', async () => {
                await expect(repo.insertSlot([])).resolves.toBe(0);
            });
        });

        describe('readRange', () => {
            it('[from, to) 반열린 범위·해당 종목·슬롯 오름차순만 돌려준다', async () => {
                await repo.insertSlot([
                    row('2026-12-10T10:30:00Z', '^VIX', 3),
                    row('2026-12-10T10:00:00Z', '^VIX', 1),
                    row('2026-12-10T10:15:00Z', '^VIX', 2),
                    row('2026-12-10T10:45:00Z', '^VIX', 4),
                    row('2026-12-10T10:15:00Z', '^DJI', 99),
                ]);
                const rows = await repo.readRange(
                    '^VIX',
                    new Date('2026-12-10T10:00:00Z'),
                    new Date('2026-12-10T10:45:00Z')
                );
                expect(rows.map(r => r.price)).toEqual([1, 2, 3]);
            });
        });

        describe('readAllInstruments', () => {
            it('[from, to) 반열린 범위의 모든 종목을 슬롯·종목 오름차순으로 돌려준다', async () => {
                await repo.insertSlot([
                    row('2026-12-10T10:30:00Z', '^VIX', 3),
                    row('2026-12-10T10:15:00Z', '^VIX', 2),
                    row('2026-12-10T10:15:00Z', '^DJI', 99),
                    row('2026-12-10T10:00:00Z', '^VIX', 1),
                    row('2026-12-10T10:45:00Z', '^VIX', 4),
                ]);
                const rows = await repo.readAllInstruments(
                    new Date('2026-12-10T10:15:00Z'),
                    new Date('2026-12-10T10:45:00Z')
                );
                expect(
                    rows.map(r => `${r.slotAt.toISOString()}|${r.instrument}`)
                ).toEqual([
                    '2026-12-10T10:15:00.000Z|^DJI',
                    '2026-12-10T10:15:00.000Z|^VIX',
                    '2026-12-10T10:30:00.000Z|^VIX',
                ]);
            });
        });

        describe('readNearest', () => {
            const seed = () =>
                repo.insertSlot([
                    row('2026-12-10T10:00:00Z', '^NDX', 10, {
                        source: 'yahoo',
                    }),
                    row('2026-12-10T10:15:00Z', '^NDX', 15, {
                        source: 'yahoo',
                    }),
                    row('2026-12-10T10:15:00Z', 'ES=F', 99, {
                        source: 'yahoo',
                    }),
                ]);

            it('가장 가까운 슬롯을 고른다(뒤쪽이 더 가까운 경우)', async () => {
                await seed();
                const near = await repo.readNearest(
                    '^NDX',
                    new Date('2026-12-10T10:09:00Z'),
                    10
                );
                expect(near?.price).toBe(15);
            });

            it('같은 거리면 이른 슬롯이다', async () => {
                await seed();
                const near = await repo.readNearest(
                    '^NDX',
                    new Date('2026-12-10T10:07:30Z'),
                    10
                );
                expect(near?.price).toBe(10);
            });

            it('오차 경계는 포함이고 밖이면 null이다', async () => {
                await seed();
                await expect(
                    repo.readNearest(
                        '^NDX',
                        new Date('2026-12-10T10:25:00Z'),
                        10
                    )
                ).resolves.toMatchObject({ price: 15 });
                await expect(
                    repo.readNearest(
                        '^NDX',
                        new Date('2026-12-10T10:25:01Z'),
                        10
                    )
                ).resolves.toBeNull();
            });

            it('다른 종목 행은 보지 않는다', async () => {
                await seed();
                await expect(
                    repo.readNearest(
                        'KRW=X',
                        new Date('2026-12-10T10:15:00Z'),
                        10
                    )
                ).resolves.toBeNull();
            });
        });

        describe('pruneBefore', () => {
            it('기준 시각보다 앞선 슬롯만 지우고 지운 수를 돌려준다(기준 슬롯은 남는다)', async () => {
                await repo.insertSlot([
                    row('2026-11-09T23:45:00Z', '^GSPC', 1),
                    row('2026-11-10T00:00:00Z', '^GSPC', 2),
                    row('2026-11-09T23:45:00Z', '^DJI', 3),
                    row('2026-12-10T10:00:00Z', '^GSPC', 4),
                ]);
                const deleted = await repo.pruneBefore(
                    new Date('2026-11-10T00:00:00Z')
                );
                expect(deleted).toBe(2);
                const left = await repo.readRange(
                    '^GSPC',
                    new Date('2026-01-01T00:00:00Z'),
                    new Date('2027-01-01T00:00:00Z')
                );
                expect(left.map(r => r.price)).toEqual([2, 4]);
            });

            it('지울 행이 없으면 0이다', async () => {
                await expect(
                    repo.pruneBefore(new Date('2020-01-01T00:00:00Z'))
                ).resolves.toBe(0);
            });
        });
    }
);
