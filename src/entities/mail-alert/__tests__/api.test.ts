import type { SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import {
    DrizzleMailAlertDeliveryRepository,
    DrizzleMailAlertSubscriberRepository,
    DrizzlePriceAlertRepository,
} from '@/entities/mail-alert/api';
import { MAIL_UNSUBSCRIBE_RETENTION_DAYS } from '@/shared/db/constants';
import type { SiglensDatabase } from '@/shared/db/types';

vi.mock('server-only', () => ({}));
vi.mock('@/shared/lib/sleep', () => ({
    sleep: vi.fn().mockResolvedValue(undefined),
}));

const dialect = new PgDialect();

function render(condition: unknown): { sql: string; params: unknown[] } {
    const query = dialect.sqlToQuery(condition as SQL);
    return { sql: query.sql, params: query.params };
}

/** 이 목이 받은 단 하나의 호출 인자. 호출 수까지 함께 고정한다(인덱스로 집으면 다른 호출이 끼어도 모른다). */
function onlyCallArg(fn: { mock: { calls: unknown[][] } }): unknown {
    expect(fn.mock.calls).toHaveLength(1);
    return fn.mock.calls.find(Boolean)?.[0];
}

describe('DrizzleMailAlertSubscriberRepository', () => {
    it('upsertVerified: 새 행이면 created=true, 주소 충돌 시 user_id는 비어 있을 때만 채운다', async () => {
        const returning = vi
            .fn()
            .mockResolvedValue([{ id: 'sub-1', created: true }]);
        const onConflictDoUpdate = vi.fn((_config: unknown) => ({
            returning,
        }));
        const values = vi.fn((_row: unknown) => ({ onConflictDoUpdate }));
        const db = {
            insert: () => ({ values }),
        } as unknown as SiglensDatabase;

        const result = await new DrizzleMailAlertSubscriberRepository(
            db
        ).upsertVerified({
            email: 'a@x.io',
            locale: 'ko',
            consentSource: 'symbol',
        });

        expect(result).toEqual({ id: 'sub-1', created: true });
        const row = onlyCallArg(values) as Record<string, unknown>;
        // 호출자는 회원을 넘기지 않는다: user_id는 DB가 주소로 정한다(인증된 회원, 구독자 행 없음).
        expect(Object.keys(row).sort()).toEqual([
            'consentSource',
            'email',
            'locale',
            'userId',
        ]);
        expect(row['email']).toBe('a@x.io');
        const owner = render(row['userId']);
        expect(owner.sql).toBe(
            '(select "users"."id" from "users" where "users"."email" = $1 and "users"."email_verified" and not exists (select 1 from "mail_alert_subscribers" where "mail_alert_subscribers"."user_id" = "users"."id"))'
        );
        expect(owner.params).toEqual(['a@x.io']);
        const config = onlyCallArg(onConflictDoUpdate) as {
            set: Record<string, unknown>;
        };
        // 처음 동의 값은 충돌 갱신 대상이 아니다.
        expect(Object.keys(config.set).sort()).toEqual(['updatedAt', 'userId']);
        expect(render(config.set['userId']).sql).toBe(
            'coalesce("mail_alert_subscribers"."user_id", excluded.user_id)'
        );
    });

    it('upsertVerified: 반환 행이 없으면 던진다', async () => {
        const db = {
            insert: () => ({
                values: () => ({
                    onConflictDoUpdate: () => ({
                        returning: vi.fn().mockResolvedValue([]),
                    }),
                }),
            }),
        } as unknown as SiglensDatabase;

        await expect(
            new DrizzleMailAlertSubscriberRepository(db).upsertVerified({
                email: 'a@x.io',
                locale: 'ko',
                consentSource: 'symbol',
            })
        ).rejects.toThrow('Failed to upsert mail alert subscriber');
    });

    it('findByOwner: 회원은 user_id로, 비회원은 id와 user_id null로 행을 가리킨다', async () => {
        const where = vi.fn((_condition: unknown) => ({
            limit: vi.fn().mockResolvedValue([]),
        }));
        const db = {
            select: () => ({ from: () => ({ where }) }),
        } as unknown as SiglensDatabase;
        const repo = new DrizzleMailAlertSubscriberRepository(db);

        await repo.findByOwner({ kind: 'member', userId: 'u-1' });
        await repo.findByOwner({ kind: 'guest', subscriberId: 's-1' });
        await repo.findByOwner({ kind: 'link', subscriberId: 's-2' });

        const rendered = where.mock.calls.map(call => render(call[0]));
        expect(rendered).toContainEqual({
            sql: '"mail_alert_subscribers"."user_id" = $1',
            params: ['u-1'],
        });
        expect(rendered).toContainEqual({
            sql: '"mail_alert_subscribers"."id" = $1 and "mail_alert_subscribers"."user_id" is null',
            params: ['s-1'],
        });
        // 서명된 링크가 증명한 소유자는 id만으로 가리킨다(user_id 조건 없음).
        expect(rendered).toContainEqual({
            sql: '"mail_alert_subscribers"."id" = $1',
            params: ['s-2'],
        });
    });

    it.each([
        { kind: 'guest', subscriberId: 's-1' },
        { kind: 'link', subscriberId: 's-1' },
    ] as const)(
        'setIncludePortfolio: %j 소유자는 DB를 열지 않고 거절한다(포트폴리오는 회원 것)',
        async owner => {
            const transaction = vi.fn();
            const db = { transaction } as unknown as SiglensDatabase;

            await expect(
                new DrizzleMailAlertSubscriberRepository(
                    db
                ).setIncludePortfolio(owner, true)
            ).resolves.toEqual({ found: false, subscriberDeleted: false });
            expect(transaction).not.toHaveBeenCalled();
        }
    );

    it('findAllForDelivery: 항목이 있거나 보유·관심종목 함께 받기가 켜졌거나 살아 있는 가격대 알림이 있는 구독자만 묶는다', async () => {
        const orderBy = vi.fn().mockResolvedValue([]);
        const having = vi.fn((_condition: unknown) => ({ orderBy }));
        const db = {
            select: () => ({
                from: () => ({
                    leftJoin: () => ({
                        groupBy: () => ({ having }),
                    }),
                }),
            }),
        } as unknown as SiglensDatabase;

        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-11-24T22:05:00Z'));
        try {
            await new DrizzleMailAlertSubscriberRepository(
                db
            ).findAllForDelivery();
        } finally {
            vi.useRealTimers();
        }

        const { sql, params } = render(onlyCallArg(having));
        expect(sql).toBe(
            '"mail_alert_subscribers"."include_portfolio" or count("mail_alert_topics"."kind") > 0 or exists (select 1 from "price_alerts" where "price_alerts"."subscriber_id" = "mail_alert_subscribers"."id" and "price_alerts"."status" = \'active\' and (("price_alerts"."market" = \'us\' and "price_alerts"."expires_on" >= $1) or ("price_alerts"."market" = \'kr\' and "price_alerts"."expires_on" >= $2)))'
        );
        // 주지 않으면 지금 시각의 시장별 기대 세션이다.
        expect(params).toEqual(['2026-11-24', '2026-11-24']);
    });
});

describe('findAllForDelivery asOf', () => {
    it('시장별 기대 세션을 주면 시장마다 그 값을 바인딩한다', async () => {
        const orderBy = vi.fn().mockResolvedValue([]);
        const having = vi.fn((_condition: unknown) => ({ orderBy }));
        const db = {
            select: () => ({
                from: () => ({
                    leftJoin: () => ({ groupBy: () => ({ having }) }),
                }),
            }),
        } as unknown as SiglensDatabase;

        await new DrizzleMailAlertSubscriberRepository(db).findAllForDelivery({
            us: '2026-11-23',
            kr: '2026-11-24',
        });

        const { sql, params } = render(onlyCallArg(having));
        expect(sql).toBe(
            '"mail_alert_subscribers"."include_portfolio" or count("mail_alert_topics"."kind") > 0 or exists (select 1 from "price_alerts" where "price_alerts"."subscriber_id" = "mail_alert_subscribers"."id" and "price_alerts"."status" = \'active\' and (("price_alerts"."market" = \'us\' and "price_alerts"."expires_on" >= $1) or ("price_alerts"."market" = \'kr\' and "price_alerts"."expires_on" >= $2)))'
        );
        expect(params).toEqual(['2026-11-23', '2026-11-24']);
    });
});

describe('DrizzleMailAlertDeliveryRepository', () => {
    /** 트랜잭션 콜백에 `tx`를 그대로 넘기는 DB 대역. */
    const lockSubscriber = vi.fn().mockResolvedValue([{ id: 'sub-1' }]);
    const inTransaction = (tx: Record<string, unknown>) =>
        ({
            transaction: async (run: (tx: unknown) => Promise<unknown>) =>
                run({
                    select: () => ({
                        from: () => ({
                            where: () => ({ for: lockSubscriber }),
                        }),
                    }),
                    ...tx,
                }),
        }) as unknown as SiglensDatabase;

    it('claim: 유니크 충돌로 진 쪽은 null이다', async () => {
        const returning = vi.fn().mockResolvedValue([]);
        const db = inTransaction({
            insert: () => ({
                values: () => ({
                    onConflictDoNothing: () => ({ returning }),
                }),
            }),
        });

        await expect(
            new DrizzleMailAlertDeliveryRepository(db).claim(
                'sub-1',
                '2026-11-24',
                [],
                [],
                'morning'
            )
        ).resolves.toBeNull();
    });

    it('claim: 이긴 쪽은 pending 행을 넣고 id를 받는다', async () => {
        const values = vi.fn((_row: unknown) => ({
            onConflictDoNothing: () => ({
                returning: vi.fn().mockResolvedValue([{ id: 'del-1' }]),
            }),
        }));
        const db = inTransaction({ insert: () => ({ values }) });

        await expect(
            new DrizzleMailAlertDeliveryRepository(db).claim(
                'sub-1',
                '2026-11-24',
                [],
                [],
                'morning'
            )
        ).resolves.toEqual({ id: 'del-1', firedAlertIds: [] });
        expect(onlyCallArg(values)).toEqual({
            subscriberId: 'sub-1',
            alertDate: '2026-11-24',
            edition: 'morning',
            status: 'pending',
            itemKeys: [],
        });
    });

    it('claim: 넘긴 항목 키를 pending 행과 함께 저장한다', async () => {
        const values = vi.fn((_row: unknown) => ({
            onConflictDoNothing: () => ({
                returning: vi.fn().mockResolvedValue([{ id: 'del-1' }]),
            }),
        }));
        const db = inTransaction({ insert: () => ({ values }) });

        await new DrizzleMailAlertDeliveryRepository(db).claim(
            'sub-1',
            '2026-11-24',
            ['a', 'b'],
            [],
            'morning'
        );

        expect(onlyCallArg(values)).toEqual({
            subscriberId: 'sub-1',
            alertDate: '2026-11-24',
            edition: 'morning',
            status: 'pending',
            itemKeys: ['a', 'b'],
        });
    });

    it('claim: 회차를 넘기면 그 회차의 행을 선점한다(같은 날 아침 회차와 따로 센다)', async () => {
        const values = vi.fn((_row: unknown) => ({
            onConflictDoNothing: () => ({
                returning: vi.fn().mockResolvedValue([{ id: 'del-2' }]),
            }),
        }));
        const db = inTransaction({ insert: () => ({ values }) });

        await new DrizzleMailAlertDeliveryRepository(db).claim(
            'sub-1',
            '2026-11-24',
            ['a'],
            [],
            'kr_close'
        );

        expect(onlyCallArg(values)).toEqual({
            subscriberId: 'sub-1',
            alertDate: '2026-11-24',
            edition: 'kr_close',
            status: 'pending',
            itemKeys: ['a'],
        });
    });

    describe('claim과 함께 알림을 알린 것으로 표시한다', () => {
        /**
         * `stillActive`: 선점 시점에도 `active`로 남아 UPDATE가 실제로 바꾸는 알림 id. 기본은 전부. UPDATE는 넘긴
         * 알림 순서대로 하나씩 일어나므로 n번째 `set` 호출이 `FIRED[n]`이다.
         */
        function fakeTransaction(
            winner: boolean,
            stillActive: (id: string) => boolean = () => true
        ) {
            const set = vi.fn((_values: unknown) => ({
                where: vi.fn(() => ({
                    returning: vi.fn(async () => {
                        const id = FIRED[set.mock.calls.length - 1]?.id ?? '';
                        return stillActive(id) ? [{ id }] : [];
                    }),
                })),
            }));
            const update = vi.fn((_table: unknown) => ({ set }));
            const tx = {
                insert: () => ({
                    values: () => ({
                        onConflictDoNothing: () => ({
                            returning: vi
                                .fn()
                                .mockResolvedValue(
                                    winner ? [{ id: 'del-1' }] : []
                                ),
                        }),
                    }),
                }),
                update,
            };
            return { tx, update, set };
        }

        const FIRED = [
            { id: 'alert-1', session: '2026-11-24', close: 179.5 },
            { id: 'alert-2', session: '2026-11-23', close: 12 },
        ];

        it('선점이 이기면 알림마다 같은 트랜잭션 안에서 UPDATE한다(세션과 종가를 고정 6자리 문자열로)', async () => {
            const { tx, update, set } = fakeTransaction(true);

            await new DrizzleMailAlertDeliveryRepository(
                inTransaction(tx)
            ).claim(
                'sub-1',
                '2026-11-25',
                ['p:alert-1', 'p:alert-2'],
                FIRED,
                'morning'
            );

            expect(update).toHaveBeenCalledTimes(2);
            const written = set.mock.calls.map(
                ([values]) => values as Record<string, unknown>
            );
            expect(written.map(values => values['status'])).toEqual([
                'fired',
                'fired',
            ]);
            expect(written.map(values => values['firedSession'])).toEqual([
                '2026-11-24',
                '2026-11-23',
            ]);
            expect(written.map(values => values['firedClose'])).toEqual([
                '179.500000',
                '12.000000',
            ]);
            expect(render(written[0]?.['firedAt']).sql).toBe('now()');
        });

        it('실제로 fired로 바뀐 알림 id만 돌려준다(판정 뒤 지워진 알림은 빠진다)', async () => {
            const { tx } = fakeTransaction(true, id => id !== 'alert-2');

            await expect(
                new DrizzleMailAlertDeliveryRepository(inTransaction(tx)).claim(
                    'sub-1',
                    '2026-11-25',
                    ['p:alert-1', 'p:alert-2'],
                    FIRED,
                    'morning'
                )
            ).resolves.toEqual({ id: 'del-1', firedAlertIds: ['alert-1'] });
        });

        it('claim은 끝낸 알림을 지우지 않는다(삭제는 메일이 나간 뒤 finish가 한다)', async () => {
            const { tx } = fakeTransaction(true);
            const del = vi.fn();

            await new DrizzleMailAlertDeliveryRepository(
                inTransaction({ ...tx, delete: del })
            ).claim('sub-1', '2026-11-25', ['v:x'], [], 'morning');

            expect(del).not.toHaveBeenCalled();
        });

        it('선점에서 지면 알림을 건드리지 않는다', async () => {
            const { tx, update } = fakeTransaction(false);

            await expect(
                new DrizzleMailAlertDeliveryRepository(inTransaction(tx)).claim(
                    'sub-1',
                    '2026-11-25',
                    ['p:alert-1'],
                    FIRED,
                    'morning'
                )
            ).resolves.toBeNull();

            expect(update).not.toHaveBeenCalled();
        });

        it('알림이 없으면 UPDATE를 하지 않는다', async () => {
            const { tx, update } = fakeTransaction(true);

            await new DrizzleMailAlertDeliveryRepository(
                inTransaction(tx)
            ).claim('sub-1', '2026-11-25', ['a'], [], 'morning');

            expect(update).not.toHaveBeenCalled();
        });
    });

    describe('finish와 알림 정리', () => {
        function finishTx(
            deliverySubscriber: string | null,
            deliveryWritten = true
        ) {
            // 발송 기록 UPDATE는 `.returning()`으로 덮었는지 확인하고, 알림 UPDATE는 `where`를 그대로 기다린다.
            const returning = vi
                .fn()
                .mockResolvedValue(deliveryWritten ? [{ id: 'del-1' }] : []);
            const updateWhere = vi.fn((_condition: unknown) =>
                Object.assign(Promise.resolve(undefined), { returning })
            );
            const set = vi.fn((_values: unknown) => ({ where: updateWhere }));
            const update = vi.fn((_table: unknown) => ({ set }));
            const deleteWhere = vi.fn().mockResolvedValue(undefined);
            const del = vi.fn((_table: unknown) => ({ where: deleteWhere }));
            const selectDelivery = vi
                .fn()
                .mockResolvedValue(
                    deliverySubscriber === null
                        ? []
                        : [{ subscriberId: deliverySubscriber }]
                );
            const tx = {
                select: () => ({
                    from: () => ({
                        where: () =>
                            Object.assign(selectDelivery(), {
                                for: lockSubscriber,
                            }),
                    }),
                }),
                update,
                delete: del,
            };
            return { tx, update, set, del, deleteWhere, updateWhere };
        }

        it('받아 준 메일이면 끝낸 알림(v:)을 지우고 알린 알림은 건드리지 않는다', async () => {
            const { tx, update, del } = finishTx('sub-1');

            await new DrizzleMailAlertDeliveryRepository(
                inTransaction(tx)
            ).finish('del-1', 'sent', ['p:a', 'v:b'], null, false);

            expect(del).toHaveBeenCalledTimes(1);
            // 발송 기록 UPDATE 하나뿐이다(알림 되살리기 UPDATE는 없다).
            expect(update).toHaveBeenCalledTimes(1);
        });

        it('확정적 거절이면 알린 알림(p:)을 되살리고 끝낸 알림은 지우지 않는다', async () => {
            const { tx, update, set, del } = finishTx('sub-1');

            await new DrizzleMailAlertDeliveryRepository(
                inTransaction(tx)
            ).finish('del-1', 'failed', ['p:a', 'v:b'], 'rejected', true);

            expect(del).not.toHaveBeenCalled();
            expect(update).toHaveBeenCalledTimes(2);
            const rearm = set.mock.calls
                .map(([values]) => values as Record<string, unknown>)
                .find(values => values['status'] === 'active');
            expect(rearm).toMatchObject({
                status: 'active',
                firedSession: null,
                firedClose: null,
                firedAt: null,
            });
        });

        it('기록이 이미 sent면 덮지 않고(DB-11) 알림도 되살리지 않는다(메일은 이미 나갔다)', async () => {
            const { tx, update, del, updateWhere } = finishTx('sub-1', false);

            await new DrizzleMailAlertDeliveryRepository(
                inTransaction(tx)
            ).finish('del-1', 'failed', ['p:a', 'v:b'], 'late', true);

            expect(update).toHaveBeenCalledTimes(1);
            expect(del).not.toHaveBeenCalled();
            const { sql, params } = render(onlyCallArg(updateWhere));
            expect(sql).toBe(
                '("mail_alert_deliveries"."id" = $1 and "mail_alert_deliveries"."status" <> $2)'
            );
            expect(params).toEqual(['del-1', 'sent']);
        });

        it('알림 키가 없는 기록은 구독자를 잠그지도 알림을 만지지도 않는다', async () => {
            const { tx, update, del } = finishTx('sub-1');
            lockSubscriber.mockClear();

            await new DrizzleMailAlertDeliveryRepository(
                inTransaction(tx)
            ).finish('del-1', 'sent', ['s:us:AAPL:golden_cross'], null);

            expect(lockSubscriber).not.toHaveBeenCalled();
            expect(del).not.toHaveBeenCalled();
            expect(update).toHaveBeenCalledTimes(1);
        });
    });

    it('recentItemKeys: sent·pending 행만 알림 날짜 하한(이상)으로 읽고 구독자별 집합으로 합친다', async () => {
        const where = vi.fn((_condition: unknown) =>
            Promise.resolve([
                { subscriberId: 's1', itemKeys: ['a', 'b'] },
                { subscriberId: 's1', itemKeys: ['b', 'c'] },
                { subscriberId: 's2', itemKeys: [] },
            ])
        );
        const db = {
            select: () => ({ from: () => ({ where }) }),
        } as unknown as SiglensDatabase;

        const keys = await new DrizzleMailAlertDeliveryRepository(
            db
        ).recentItemKeys('2026-11-17');

        expect(keys.get('s1')).toEqual(new Set(['a', 'b', 'c']));
        expect(keys.get('s2')).toEqual(new Set());
        const { sql, params } = render(onlyCallArg(where));
        expect(sql).toBe(
            '("mail_alert_deliveries"."status" in ($1, $2) and "mail_alert_deliveries"."alert_date" >= $3)'
        );
        expect(params).toEqual(['sent', 'pending', '2026-11-17']);
    });

    it('pruneBefore: 알림 날짜가 기준일보다 이른 행만 지우고 수를 센다', async () => {
        const where = vi.fn((_condition: unknown) => ({
            returning: vi.fn().mockResolvedValue([{ id: '1' }, { id: '2' }]),
        }));
        const db = {
            delete: () => ({ where }),
        } as unknown as SiglensDatabase;

        await expect(
            new DrizzleMailAlertDeliveryRepository(db).pruneBefore('2026-08-25')
        ).resolves.toBe(2);
        const [deliveries, unsubscribeEvents] = where.mock.calls.map(call =>
            render(call[0])
        );
        expect(deliveries?.sql).toBe(
            '"mail_alert_deliveries"."alert_date" < $1'
        );
        expect(deliveries?.params).toEqual(['2026-08-25']);
        // 같은 정리가 400일 지난 수신 거부 집계 행도 지운다(보관 기간은 상수 하나).
        expect(unsubscribeEvents?.sql).toBe(
            '"mail_unsubscribe_events"."created_at" < now() - make_interval(days => $1)'
        );
        expect(unsubscribeEvents?.params).toEqual([
            MAIL_UNSUBSCRIBE_RETENTION_DAYS,
        ]);
    });

    it('pruneBefore: 집계 행 삭제가 실패해도 발송 기록 정리의 결과는 그대로다', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const where = vi
            .fn()
            .mockReturnValueOnce({
                returning: vi.fn().mockResolvedValue([{ id: '1' }]),
            })
            .mockRejectedValueOnce(new Error('db down'));
        const db = {
            delete: () => ({ where }),
        } as unknown as SiglensDatabase;

        await expect(
            new DrizzleMailAlertDeliveryRepository(db).pruneBefore('2026-08-25')
        ).resolves.toBe(1);
    });
});

describe('DrizzlePriceAlertRepository', () => {
    const row = {
        id: 'a1',
        subscriberId: 's1',
        proposalId: 'p1',
        symbol: 'AAPL',
        market: 'us',
        condition: 'enter_zone',
        approach: 'from_above',
        zoneLow: '178.000000',
        zoneHigh: '181.500000',
        level: null,
        basis: 'analysis_entry_zone',
        analysisAt: new Date('2026-11-20T08:30:00Z'),
        referenceClose: '190.500000',
        startsAfterSession: '2026-11-20',
        expiresOn: '2026-12-21',
        status: 'active',
        firedSession: null,
        firedClose: null,
        firedAt: null,
        createdAt: new Date('2026-11-21T01:00:00Z'),
    } as const;

    function selectDb(rows: unknown[]) {
        const where = vi.fn((_condition: unknown) => ({
            orderBy: vi.fn().mockResolvedValue(rows),
            limit: vi.fn().mockResolvedValue(rows),
        }));
        const db = {
            select: () => ({ from: () => ({ where }) }),
        } as unknown as SiglensDatabase;
        return { db, where };
    }

    const owner = { kind: 'guest', subscriberId: 's1' } as const;

    it('listForSubscriber: numeric 문자열을 숫자로, 구간 열을 조건 유니온으로 되돌린다', async () => {
        const { db } = selectDb([row]);

        const [record] = await new DrizzlePriceAlertRepository(
            db
        ).listForSubscriber(owner);

        expect(record).toMatchObject({
            condition: {
                kind: 'enter_zone',
                low: 178,
                high: 181.5,
                approach: 'from_above',
            },
            referenceClose: 190.5,
            firedClose: null,
        });
    });

    it('단일 가격 행은 level만 가진 조건이 되고, 알린 종가는 숫자가 된다', async () => {
        const { db } = selectDb([
            {
                ...row,
                condition: 'close_above',
                approach: null,
                zoneLow: null,
                zoneHigh: null,
                level: '200.250000',
                status: 'fired',
                firedClose: '201.000000',
            },
        ]);

        const [record] = await new DrizzlePriceAlertRepository(
            db
        ).listForSubscriber(owner);

        expect(record?.condition).toEqual({
            kind: 'close_above',
            level: 200.25,
        });
        expect(record?.firedClose).toBe(201);
    });

    it('CHECK가 막는 모양이 새어 나오면 조용히 넘기지 않고 던진다', async () => {
        const { db } = selectDb([{ ...row, approach: null }]);

        await expect(
            new DrizzlePriceAlertRepository(db).listForSubscriber(owner)
        ).rejects.toThrow('Malformed enter_zone price alert a1');
    });

    it('findByProposal: 행이 없으면 null이다', async () => {
        const { db } = selectDb([]);

        await expect(
            new DrizzlePriceAlertRepository(db).findByProposal(owner, 'p1')
        ).resolves.toBeNull();
    });

    it('createWithinLimit: 유한한 양수가 아닌 값은 DB를 건드리지 않고 invalid다', async () => {
        const transaction = vi.fn();
        const db = { transaction } as unknown as SiglensDatabase;

        await expect(
            new DrizzlePriceAlertRepository(db).createWithinLimit(
                owner,
                {
                    proposalId: 'p1',
                    symbol: 'AAPL',
                    market: 'us',
                    condition: { kind: 'close_below', level: Number.NaN },
                    basis: 'price_level',
                    analysisAt: null,
                    referenceClose: 100,
                    startsAfterSession: '2026-11-20',
                    expiresOn: '2026-12-20',
                },
                10
            )
        ).resolves.toBe('invalid');
        expect(transaction).not.toHaveBeenCalled();
    });

    it('listActiveForDelivery: 진행 중이고 만료 세션이 그 시장의 기대 세션 이상인 알림을 구독자별로 묶는다', async () => {
        const { db, where } = selectDb([
            row,
            { ...row, id: 'a2', proposalId: 'p2' },
            { ...row, id: 'a3', subscriberId: 's2', proposalId: 'p3' },
        ]);

        const byId = await new DrizzlePriceAlertRepository(
            db
        ).listActiveForDelivery({ us: '2026-11-23', kr: '2026-11-24' });

        expect(byId.get('s1')?.map(a => a.id)).toEqual(['a1', 'a2']);
        expect(byId.get('s2')?.map(a => a.id)).toEqual(['a3']);
        const { sql, params } = render(onlyCallArg(where));
        expect(sql).toBe(
            '"price_alerts"."status" = \'active\' and (("price_alerts"."market" = \'us\' and "price_alerts"."expires_on" >= $1) or ("price_alerts"."market" = \'kr\' and "price_alerts"."expires_on" >= $2))'
        );
        expect(params).toEqual(['2026-11-23', '2026-11-24']);
    });

    it('pruneExpiredAndFired: 지울 알림을 가진 구독자가 없으면 알림도 구독자도 지우지 않는다', async () => {
        const lock = vi.fn().mockResolvedValue([]);
        const select = vi.fn(() => ({
            from: () => ({ where: () => ({ orderBy: () => ({ for: lock }) }) }),
        }));
        const del = vi.fn();
        const tx = { select, delete: del };
        const db = {
            transaction: async (fn: (t: typeof tx) => unknown) => fn(tx),
        } as unknown as SiglensDatabase;

        await expect(
            new DrizzlePriceAlertRepository(db).pruneExpiredAndFired(
                '2026-11-23',
                { us: '2026-11-23', kr: '2026-11-23' }
            )
        ).resolves.toEqual({ alertsDeleted: 0, subscribersDeleted: 0 });

        expect(lock).toHaveBeenCalledWith('no key update');
        expect(del).not.toHaveBeenCalled();
    });
});
