import { describe, expect, it, vi } from 'vitest';
import { renderSql } from '@/__tests__/utils/renderSql';
import { DrizzleMailAlertSubscriberRepository } from '@/entities/mail-alert/api';
import type {
    MailAlertTopicOptionsChange,
    SiglensDatabase,
} from '@/shared/db/types';

/**
 * `updateTopicOptions`는 트랜잭션 안 문장 순서와 인자가 계약이다. 실제 Postgres 동작은 `mailAlert.db.test.ts`가
 * 보고, 여기서는 변형 검사(DB 없이 도는 단위 테스트만 본다)가 이 메서드의 분기를 잡도록 가짜 트랜잭션으로 문장을 연다.
 */

const SUB_ID = 'sub-1';
const OWNER = { kind: 'guest', subscriberId: SUB_ID } as const;
const AAPL = { kind: 'symbol', key: 'AAPL' } as const;

interface Recorded {
    wheres: unknown[];
    values: unknown[];
    sets: unknown[];
    forModes: unknown[];
    deletes: number;
    inserts: number;
    updates: number;
}

/** select는 큐에서 결과를 하나씩 꺼내고, delete/insert/update는 where/values/set 인자를 기록한다. */
function makeDb(selectResults: unknown[][]): {
    db: SiglensDatabase;
    rec: Recorded;
} {
    const queue = [...selectResults];
    const rec: Recorded = {
        wheres: [],
        values: [],
        sets: [],
        forModes: [],
        deletes: 0,
        inserts: 0,
        updates: 0,
    };
    const chain = (result: unknown): Record<string, unknown> => {
        const node: Record<string, unknown> = {
            from: () => node,
            where: (cond: unknown) => {
                rec.wheres.push(cond);
                return node;
            },
            limit: () => node,
            for: (mode: unknown) => {
                rec.forModes.push(mode);
                return node;
            },
            values: (v: unknown) => {
                rec.values.push(v);
                return node;
            },
            set: (v: unknown) => {
                rec.sets.push(v);
                return node;
            },
            onConflictDoNothing: () => node,
            then: (resolve: (v: unknown) => unknown) =>
                Promise.resolve(result).then(resolve),
        };
        return node;
    };
    const tx = {
        select: () => chain(queue.shift() ?? []),
        delete: () => {
            rec.deletes += 1;
            return chain(undefined);
        },
        insert: () => {
            rec.inserts += 1;
            return chain(undefined);
        },
        update: () => {
            rec.updates += 1;
            return chain(undefined);
        },
    };
    const db = {
        transaction: (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
    } as unknown as SiglensDatabase;
    return { db, rec };
}

const lock = (includePortfolio = false) => [{ id: SUB_ID, includePortfolio }];
const save = (
    categories: string[] | null
): (() => MailAlertTopicOptionsChange) => {
    return () => ({
        action: 'save',
        options: categories === null ? null : { categories },
    });
};

describe('DrizzleMailAlertSubscriberRepository.updateTopicOptions', () => {
    it('구독자를 no key update로 잠그고, 없으면 decide를 부르지 않고 subscriber_missing을 돌려준다', async () => {
        const { db, rec } = makeDb([[]]);
        const decide = vi.fn(save(null));

        const outcome = await new DrizzleMailAlertSubscriberRepository(
            db
        ).updateTopicOptions(OWNER, AAPL, decide, 30);

        expect(outcome).toEqual({
            status: 'subscriber_missing',
            subscriberDeleted: false,
        });
        expect(rec.forModes).toEqual(['no key update']);
        expect(decide).not.toHaveBeenCalled();
        expect(rec.inserts + rec.updates + rec.deletes).toBe(0);
    });

    it('항목이 없으면 decide에 undefined가 가고, save는 선택을 담아 새로 넣는다', async () => {
        const { db, rec } = makeDb([lock(), []]);
        const decide = vi.fn(save(null));
        const decideWithOptions = vi.fn((): MailAlertTopicOptionsChange => ({
            action: 'save',
            options: { categories: ['plan'] },
        }));

        const outcome = await new DrizzleMailAlertSubscriberRepository(
            db
        ).updateTopicOptions(OWNER, AAPL, decideWithOptions, 30);

        expect(outcome).toEqual({ status: 'saved', subscriberDeleted: false });
        expect(decideWithOptions).toHaveBeenCalledWith(undefined);
        expect(decide).not.toHaveBeenCalled();
        expect(rec.inserts).toBe(1);
        expect(rec.updates).toBe(0);
        expect(rec.values).toEqual([
            {
                subscriberId: SUB_ID,
                kind: 'symbol',
                key: 'AAPL',
                options: { categories: ['plan'] },
            },
        ]);
    });

    it('항목 수가 상한이면 limit_reached이고 아무것도 쓰지 않으며, 상한 미만이면 넣는다', async () => {
        const owned = [
            { kind: 'symbol', key: 'MSFT', options: null },
            { kind: 'symbol', key: 'NVDA', options: null },
        ];
        const full = makeDb([lock(), owned]);
        await expect(
            new DrizzleMailAlertSubscriberRepository(
                full.db
            ).updateTopicOptions(OWNER, AAPL, save(null), 2)
        ).resolves.toEqual({
            status: 'limit_reached',
            subscriberDeleted: false,
        });
        expect(full.rec.inserts).toBe(0);

        const room = makeDb([lock(), owned]);
        await expect(
            new DrizzleMailAlertSubscriberRepository(
                room.db
            ).updateTopicOptions(OWNER, AAPL, save(null), 3)
        ).resolves.toEqual({ status: 'saved', subscriberDeleted: false });
        expect(room.rec.inserts).toBe(1);
    });

    it('같은 kind와 key만 기존 항목으로 보고(다른 key는 새 항목), 있으면 현재 선택을 넘겨 update한다', async () => {
        const sameKeyOtherKind = makeDb([
            lock(),
            [{ kind: 'sector', key: 'AAPL', options: null }],
        ]);
        const seenOther = vi.fn(save(null));
        await new DrizzleMailAlertSubscriberRepository(
            sameKeyOtherKind.db
        ).updateTopicOptions(OWNER, AAPL, seenOther, 30);
        expect(seenOther).toHaveBeenCalledWith(undefined);
        expect(sameKeyOtherKind.rec.inserts).toBe(1);

        const sameKindOtherKey = makeDb([
            lock(),
            [{ kind: 'symbol', key: 'MSFT', options: null }],
        ]);
        const seenOtherKey = vi.fn(save(null));
        await new DrizzleMailAlertSubscriberRepository(
            sameKindOtherKey.db
        ).updateTopicOptions(OWNER, AAPL, seenOtherKey, 30);
        expect(seenOtherKey).toHaveBeenCalledWith(undefined);

        const existing = makeDb([
            lock(),
            [{ kind: 'symbol', key: 'AAPL', options: { categories: ['a'] } }],
        ]);
        const decide = vi.fn(save(['plan']));
        const outcome = await new DrizzleMailAlertSubscriberRepository(
            existing.db
        ).updateTopicOptions(OWNER, AAPL, decide, 1);
        expect(decide).toHaveBeenCalledWith({ categories: ['a'] });
        expect(outcome).toEqual({ status: 'saved', subscriberDeleted: false });
        expect(existing.rec.inserts).toBe(0);
        expect(existing.rec.updates).toBe(1);
        expect(existing.rec.sets).toEqual([
            { options: { categories: ['plan'] } },
        ]);
        const where = renderSql(existing.rec.wheres.at(-1));
        expect(where.params).toEqual(
            expect.arrayContaining([SUB_ID, 'symbol', 'AAPL'])
        );
    });

    it('옵션이 null인 기존 항목은 decide에 null이 간다', async () => {
        const { db } = makeDb([
            lock(),
            [{ kind: 'symbol', key: 'AAPL', options: null }],
        ]);
        const decide = vi.fn(save(null));
        await new DrizzleMailAlertSubscriberRepository(db).updateTopicOptions(
            OWNER,
            AAPL,
            decide,
            30
        );
        expect(decide).toHaveBeenCalledWith(null);
    });

    it('remove: 항목이 없으면 지우지 않고 구독자도 건드리지 않는다', async () => {
        const { db, rec } = makeDb([lock(), []]);
        const outcome = await new DrizzleMailAlertSubscriberRepository(
            db
        ).updateTopicOptions(OWNER, AAPL, () => ({ action: 'remove' }), 30);
        expect(outcome).toEqual({
            status: 'removed',
            subscriberDeleted: false,
        });
        expect(rec.deletes).toBe(0);
    });

    it('remove: 항목을 구독자와 kind와 key로 지우고, 받을 것이 남으면 구독자는 둔다', async () => {
        const { db, rec } = makeDb([
            lock(),
            [{ kind: 'symbol', key: 'AAPL', options: null }],
            [{ key: 'MSFT' }],
        ]);
        const outcome = await new DrizzleMailAlertSubscriberRepository(
            db
        ).updateTopicOptions(OWNER, AAPL, () => ({ action: 'remove' }), 30);
        expect(outcome).toEqual({
            status: 'removed',
            subscriberDeleted: false,
        });
        expect(rec.deletes).toBe(1);
        expect(renderSql(rec.wheres[2]).params).toEqual(
            expect.arrayContaining([SUB_ID, 'symbol', 'AAPL'])
        );
    });

    it('remove: 마지막 항목이고 포트폴리오도 가격대 알림도 없으면 구독자도 지운다', async () => {
        const { db, rec } = makeDb([
            lock(false),
            [{ kind: 'symbol', key: 'AAPL', options: null }],
            [],
            [],
        ]);
        const outcome = await new DrizzleMailAlertSubscriberRepository(
            db
        ).updateTopicOptions(OWNER, AAPL, () => ({ action: 'remove' }), 30);
        expect(outcome).toEqual({ status: 'removed', subscriberDeleted: true });
        expect(rec.deletes).toBe(2);
    });

    it('remove: 포트폴리오를 받으면 항목만 지우고 구독자는 둔다', async () => {
        const { db, rec } = makeDb([
            lock(true),
            [{ kind: 'symbol', key: 'AAPL', options: null }],
        ]);
        const outcome = await new DrizzleMailAlertSubscriberRepository(
            db
        ).updateTopicOptions(OWNER, AAPL, () => ({ action: 'remove' }), 30);
        expect(outcome).toEqual({
            status: 'removed',
            subscriberDeleted: false,
        });
        expect(rec.deletes).toBe(1);
    });

    it('remove: 살아 있는 가격대 알림이 있으면 구독자는 둔다', async () => {
        const { db, rec } = makeDb([
            lock(false),
            [{ kind: 'symbol', key: 'AAPL', options: null }],
            [],
            [{ id: 'alert-1' }],
        ]);
        const outcome = await new DrizzleMailAlertSubscriberRepository(
            db
        ).updateTopicOptions(OWNER, AAPL, () => ({ action: 'remove' }), 30);
        expect(outcome).toEqual({
            status: 'removed',
            subscriberDeleted: false,
        });
        expect(rec.deletes).toBe(1);
    });
});
