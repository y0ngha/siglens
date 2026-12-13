import 'server-only';
import {
    and,
    asc,
    eq,
    gte,
    inArray,
    isNull,
    lt,
    ne,
    sql,
    type SQL,
} from 'drizzle-orm';
import {
    MAIL_UNSUBSCRIBE_RETENTION_DAYS,
    type MailAlertEditionValue,
    type MailAlertTopicOptionsRecord,
    type MailUnsubscribeKind,
} from '@/shared/db/constants';
import { DB_TRANSIENT_RETRY } from '@/shared/db/isTransientDbError';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import {
    mailAlertDeliveries,
    mailAlertSubscribers,
    mailAlertTopics,
    mailUnsubscribeEvents,
    priceAlerts,
    users,
} from '@/shared/db/schema';
import type {
    AddMailAlertTopicOutcome,
    MailAlertDeliveryOutcome,
    MailAlertDeliveryRepository,
    MailAlertDeliveryTarget,
    MailAlertOwner,
    MailAlertSubscriberRecord,
    MailAlertSubscriberRepository,
    MailAlertTopicOptionsChange,
    MailAlertTopicRecord,
    CancelPriceAlertOutcome,
    CreatePriceAlertInput,
    CreatePriceAlertOutcome,
    FiredPriceAlert,
    MailAlertClaim,
    PriceAlertConditionRecord,
    PriceAlertRecord,
    PriceAlertRepository,
    PruneExpiredPriceAlertsResult,
    RemoveMailAlertTopicOutcome,
    SiglensDatabase,
    UpsertVerifiedMailAlertSubscriberInput,
    UpdateMailAlertTopicOutcome,
} from '@/shared/db/types';
import { withRetry } from '@/shared/lib/withRetry';
import { PRICE_ALERT_FIRED_RETENTION_DAYS } from './lib/priceAlertConstants';
import { priceAlertAsOf, type PriceAlertAsOf } from './lib/priceAlertExpiry';

/** 구독자 행의 select 컬럼 — 조회·갱신 반환이 같은 `MailAlertSubscriberRecord` 모양을 쓴다. */
const subscriberColumns = {
    id: mailAlertSubscribers.id,
    email: mailAlertSubscribers.email,
    userId: mailAlertSubscribers.userId,
    locale: mailAlertSubscribers.locale,
    includePortfolio: mailAlertSubscribers.includePortfolio,
    consentedAt: mailAlertSubscribers.consentedAt,
    consentSource: mailAlertSubscribers.consentSource,
    createdAt: mailAlertSubscribers.createdAt,
    updatedAt: mailAlertSubscribers.updatedAt,
};

/**
 * 인증한 주소의 주인 — 그 주소를 가진 인증된 회원 중 아직 구독자 행이 없는 회원의 id(없으면 null).
 * 호출자가 회원을 넘기지 않고 DB가 주소로 정한다: 세션의 회원이 남의 주소 행을 가져가지 못하고,
 * 주소를 바꾼 회원이 옛 주소 행으로 `user_id` 유니크에 걸리지도 않는다.
 */
function ownerOfAddress(email: string) {
    return sql`(select ${users.id} from ${users} where ${users.email} = ${email} and ${users.emailVerified} and not exists (select 1 from ${mailAlertSubscribers} where ${mailAlertSubscribers.userId} = ${users.id}))`;
}

/**
 * 구독자 행의 소유자 조건. 회원은 `user_id`로, 비회원은 서명된 쿠키가 담은 구독자 id로 **그리고**
 * `user_id`가 비어 있을 때만 행을 가리킨다 — id를 알아도 연결된(회원) 행은 건드릴 수 없고, 회원은 자기
 * `user_id`가 아닌 행(비회원 행 포함)을 id로 가리킬 길이 없다(DB-12). 서명된 메일 링크(`link`)만 id로 행을
 * 가리키며(비회원·연결된 행 모두), 그 권한은 호출자가 먼저 확인한 HMAC 서명이 준다.
 */
function ownerCondition(owner: MailAlertOwner): SQL {
    switch (owner.kind) {
        case 'member':
            return sql`${mailAlertSubscribers.userId} = ${owner.userId}`;
        case 'guest':
            return sql`${mailAlertSubscribers.id} = ${owner.subscriberId} and ${mailAlertSubscribers.userId} is null`;
        case 'link':
            return sql`${mailAlertSubscribers.id} = ${owner.subscriberId}`;
    }
}

/** 회원 본인의 인증된 주소(인증되지 않았으면 null) — 비회원 때 만든 행을 가져오거나 지울 때만 쓴다. */
function verifiedAddressOf(userId: string) {
    return sql`(select ${users.email} from ${users} where ${users.id} = ${userId} and ${users.emailVerified})`;
}

/**
 * 살아 있는 알림: 진행 중이고 만료 세션(`expires_on`, 마지막으로 종가를 판정하는 세션)이 그 시장의 기대 세션
 * 이상이다(`priceAlertExpiry.ts`의 한 정의). 지워지기 전의 만료 행은 세지 않는다. `asOf`를 주지 않으면 지금
 * 시각의 기대 세션이다.
 */
function liveAlertCondition(
    asOf: PriceAlertAsOf = priceAlertAsOf(new Date())
): SQL {
    return sql`${priceAlerts.status} = 'active' and ((${priceAlerts.market} = 'us' and ${priceAlerts.expiresOn} >= ${asOf.us}) or (${priceAlerts.market} = 'kr' and ${priceAlerts.expiresOn} >= ${asOf.kr}))`;
}

/** 구독자에게 살아 있는 가격대 알림이 하나라도 있는지 — 받을 것이 있다는 증거다(항목·보유 스위치와 같은 급). */
function hasLivePriceAlert(
    subscriberId: SQL | typeof mailAlertSubscribers.id,
    asOf?: PriceAlertAsOf
): SQL {
    return sql`exists (select 1 from ${priceAlerts} where ${priceAlerts.subscriberId} = ${subscriberId} and ${liveAlertCondition(asOf)})`;
}

/** 소유자의 구독자 id — 알림 읽기가 소유자 조건을 같은 문장 안에서 풀 때 쓴다(DB-12). */
function ownedSubscriberIds(db: SiglensDatabase, owner: MailAlertOwner) {
    return db
        .select({ id: mailAlertSubscribers.id })
        .from(mailAlertSubscribers)
        .where(ownerCondition(owner));
}

/**
 * 수신 거부 집계(`mail_unsubscribe_events`)에 한 줄씩 남긴다. **집계는 부가 기록이라 실패해도 던지지 않는다**: 이미
 * 끝난 수신 거부를 되돌리거나 막아서는 안 된다(실패는 로그만 남긴다). 개인정보는 넣지 않는다(항목 종류와 방식뿐).
 *
 * 집계는 best-effort라 드물게 실제보다 적게 잡힐 수 있다: 수신 거부 처리 뒤 이 기록 전에 프로세스가 죽거나,
 * 같은 항목을 지우는 요청이 동시에 겹치면 한 줄이 빠진다. 정확한 장부가 아니라 추세용 수치다.
 */
async function recordUnsubscribeEvents(
    db: SiglensDatabase,
    topic: string,
    kind: MailUnsubscribeKind,
    count: number
): Promise<void> {
    if (count <= 0) return;
    try {
        await db
            .insert(mailUnsubscribeEvents)
            .values(Array.from({ length: count }, () => ({ topic, kind })));
    } catch (error) {
        console.error(
            '[mail-alert] unsubscribe event insert failed:',
            redactDbErrorForLog(error)
        );
    }
}

/**
 * 조건에 맞는 구독자 중 `market_wrap` 항목을 가진 수. 지우기 전에 읽는다(지우면 항목도 함께 사라진다). 읽기에 실패하면 0이다
 * — 집계가 수신 거부를 막지 않는다. 읽기와 삭제는 한 트랜잭션이 아니라서 그 사이 경쟁이나 크래시가 있으면
 * 실제 삭제 수와 어긋날 수 있다(best-effort, 드물게 적게 잡힌다).
 */
async function countMarketWrapSubscribers(
    db: SiglensDatabase,
    condition: SQL
): Promise<number> {
    try {
        const rows = await db
            .select({ id: mailAlertSubscribers.id })
            .from(mailAlertSubscribers)
            .where(
                and(
                    condition,
                    sql`exists (select 1 from ${mailAlertTopics} where ${mailAlertTopics.subscriberId} = ${mailAlertSubscribers.id} and ${mailAlertTopics.kind} = 'market_wrap')`
                )
            );
        return rows.length;
    } catch (error) {
        console.error(
            '[mail-alert] unsubscribe event lookup failed:',
            redactDbErrorForLog(error)
        );
        return 0;
    }
}

/**
 * {@link MailAlertSubscriberRepository}의 Drizzle 구현. 이메일 주소당 한 행(`email` 유니크)이고,
 * 행을 지우는 것이 곧 수신 거부다(받을 항목·발송 기록·가격대 알림은 FK 연쇄로 사라진다). 모든 쿼리는 일시적 DB
 * 오류에 한해 `withRetry`로 재시도한다.
 *
 * 항목 추가·제거와 `include_portfolio` 변경은 구독자 행을 `FOR NO KEY UPDATE`로 잠근 트랜잭션에서
 * 한다 — "개수 조회 → 삽입"과 "남은 항목 조회 → 구독자 삭제"를 따로 하면 두 요청이 같은 상태를 보고
 * 상한을 넘기거나, 방금 추가된 항목이 있는 구독자를 지운다(메일 리포트 `excludeSymbol`과 같은 이유).
 */
export class DrizzleMailAlertSubscriberRepository implements MailAlertSubscriberRepository {
    constructor(private readonly db: SiglensDatabase) {}

    /**
     * 같은 주소가 이미 있으면 그 행을 쓴다. `consented_at`·`consent_source`는 처음 값을 지키고(이미
     * 동의가 기록된 행이다), `user_id`는 비어 있을 때만 {@link ownerOfAddress}로 채운다. `xmax = 0`은 이번 문장이 새로 넣은 행일
     * 때만 참이다.
     */
    async upsertVerified(
        input: UpsertVerifiedMailAlertSubscriberInput
    ): Promise<{ id: string; created: boolean }> {
        const [row] = await withRetry(
            () =>
                this.db
                    .insert(mailAlertSubscribers)
                    .values({
                        email: input.email,
                        userId: ownerOfAddress(input.email),
                        locale: input.locale,
                        consentSource: input.consentSource,
                    })
                    .onConflictDoUpdate({
                        target: mailAlertSubscribers.email,
                        set: {
                            userId: sql`coalesce(${mailAlertSubscribers.userId}, excluded.user_id)`,
                            updatedAt: sql`now()`,
                        },
                    })
                    .returning({
                        id: mailAlertSubscribers.id,
                        created: sql<boolean>`(xmax = 0)`,
                    }),
            DB_TRANSIENT_RETRY
        );
        if (row === undefined) {
            throw new Error('Failed to upsert mail alert subscriber');
        }
        return row;
    }

    /** 소유자의 구독자 행. 소유자 조건은 {@link ownerCondition}. */
    async findByOwner(
        owner: MailAlertOwner
    ): Promise<MailAlertSubscriberRecord | null> {
        const [row] = await withRetry(
            () =>
                this.db
                    .select(subscriberColumns)
                    .from(mailAlertSubscribers)
                    .where(ownerCondition(owner))
                    .limit(1),
            DB_TRANSIENT_RETRY
        );
        return row ?? null;
    }

    /**
     * 회원의 구독자 행. `user_id`로 먼저 찾고, 없으면 회원 본인의 **인증된** 주소(`users`에서 읽는다)로
     * 비회원 때 만든 행(`user_id`가 비어 있음)을 이 회원에게 연결해 돌려준다. 호출자가 주소를 넘기지
     * 않고 인증 전 계정은 아무것도 가져오지 못한다.
     */
    async findForMember(
        userId: string
    ): Promise<MailAlertSubscriberRecord | null> {
        const [linked] = await withRetry(
            () =>
                this.db
                    .select(subscriberColumns)
                    .from(mailAlertSubscribers)
                    .where(eq(mailAlertSubscribers.userId, userId))
                    .limit(1),
            DB_TRANSIENT_RETRY
        );
        if (linked !== undefined) return linked;
        const [adopted] = await withRetry(
            () =>
                this.db
                    .update(mailAlertSubscribers)
                    .set({ userId, updatedAt: sql`now()` })
                    .where(
                        and(
                            sql`${mailAlertSubscribers.email} = ${verifiedAddressOf(userId)}`,
                            isNull(mailAlertSubscribers.userId)
                        )
                    )
                    .returning(subscriberColumns),
            DB_TRANSIENT_RETRY
        );
        return adopted ?? null;
    }

    /** 소유자의 항목. 구독자 id는 소유자 조건으로 같은 문장 안에서 고른다. */
    async listTopics(owner: MailAlertOwner): Promise<MailAlertTopicRecord[]> {
        return withRetry(
            () =>
                this.db
                    .select({
                        kind: mailAlertTopics.kind,
                        key: mailAlertTopics.key,
                        options: mailAlertTopics.options,
                    })
                    .from(mailAlertTopics)
                    .where(
                        inArray(
                            mailAlertTopics.subscriberId,
                            this.db
                                .select({ id: mailAlertSubscribers.id })
                                .from(mailAlertSubscribers)
                                .where(ownerCondition(owner))
                        )
                    )
                    .orderBy(mailAlertTopics.createdAt, mailAlertTopics.key),
            DB_TRANSIENT_RETRY
        );
    }

    /** 이미 담은 항목은 상한과 무관하게 멱등 성공(`exists`)이다. */
    async addTopic(
        owner: MailAlertOwner,
        topic: MailAlertTopicRecord,
        max: number
    ): Promise<AddMailAlertTopicOutcome> {
        return withRetry(
            () =>
                this.db.transaction(async tx => {
                    const [locked] = await tx
                        .select({ id: mailAlertSubscribers.id })
                        .from(mailAlertSubscribers)
                        .where(ownerCondition(owner))
                        .for('no key update');
                    if (locked === undefined) {
                        return 'subscriber_missing' as const;
                    }
                    const subscriberId = locked.id;
                    const owned = await tx
                        .select({
                            kind: mailAlertTopics.kind,
                            key: mailAlertTopics.key,
                        })
                        .from(mailAlertTopics)
                        .where(eq(mailAlertTopics.subscriberId, subscriberId));
                    if (
                        owned.some(
                            row =>
                                row.kind === topic.kind && row.key === topic.key
                        )
                    ) {
                        return 'exists' as const;
                    }
                    if (owned.length >= max) return 'limit_reached' as const;
                    await tx
                        .insert(mailAlertTopics)
                        .values({
                            subscriberId,
                            kind: topic.kind,
                            key: topic.key,
                        })
                        .onConflictDoNothing();
                    return 'added' as const;
                }),
            DB_TRANSIENT_RETRY
        );
    }

    /**
     * 항목의 세부 선택을 구독자 행 잠금 아래에서 읽고(`addTopic`과 같은 잠금) `decide`가 고른 다음 상태로 바꾼다. 스위치를
     * 연달아 눌러도 요청끼리 서로를 덮지 못한다. 항목이 없으면 `current`가 `undefined`이고 `save`는 항목을 만든다(상한
     * `max`에 센다). `remove`는 `removeTopic`과 같은 규칙으로 받을 것이 남지 않으면 구독자도 지운다.
     */
    async updateTopicOptions(
        owner: MailAlertOwner,
        topic: { kind: MailAlertTopicRecord['kind']; key: string },
        decide: (
            current: MailAlertTopicOptionsRecord | null | undefined
        ) => MailAlertTopicOptionsChange,
        max: number
    ): Promise<UpdateMailAlertTopicOutcome> {
        return withRetry(
            () =>
                this.db.transaction(
                    async (tx): Promise<UpdateMailAlertTopicOutcome> => {
                        const [locked] = await tx
                            .select({
                                id: mailAlertSubscribers.id,
                                includePortfolio:
                                    mailAlertSubscribers.includePortfolio,
                            })
                            .from(mailAlertSubscribers)
                            .where(ownerCondition(owner))
                            .for('no key update');
                        if (locked === undefined) {
                            return {
                                status: 'subscriber_missing',
                                subscriberDeleted: false,
                            };
                        }
                        const owned = await tx
                            .select({
                                kind: mailAlertTopics.kind,
                                key: mailAlertTopics.key,
                                options: mailAlertTopics.options,
                            })
                            .from(mailAlertTopics)
                            .where(eq(mailAlertTopics.subscriberId, locked.id));
                        const existing = owned.find(
                            row =>
                                row.kind === topic.kind && row.key === topic.key
                        );
                        const change = decide(
                            existing === undefined
                                ? undefined
                                : (existing.options ?? null)
                        );
                        if (change.action === 'remove') {
                            if (existing === undefined) {
                                return {
                                    status: 'removed',
                                    subscriberDeleted: false,
                                };
                            }
                            await tx
                                .delete(mailAlertTopics)
                                .where(
                                    and(
                                        eq(
                                            mailAlertTopics.subscriberId,
                                            locked.id
                                        ),
                                        eq(mailAlertTopics.kind, topic.kind),
                                        eq(mailAlertTopics.key, topic.key)
                                    )
                                );
                            return {
                                status: 'removed',
                                subscriberDeleted:
                                    await deleteIfNothingToReceive(
                                        tx,
                                        owner,
                                        locked.id,
                                        locked.includePortfolio
                                    ),
                            };
                        }
                        if (existing === undefined) {
                            if (owned.length >= max) {
                                return {
                                    status: 'limit_reached',
                                    subscriberDeleted: false,
                                };
                            }
                            await tx
                                .insert(mailAlertTopics)
                                .values({
                                    subscriberId: locked.id,
                                    kind: topic.kind,
                                    key: topic.key,
                                    options: change.options,
                                })
                                .onConflictDoNothing();
                        } else {
                            await tx
                                .update(mailAlertTopics)
                                .set({ options: change.options })
                                .where(
                                    and(
                                        eq(
                                            mailAlertTopics.subscriberId,
                                            locked.id
                                        ),
                                        eq(mailAlertTopics.kind, topic.kind),
                                        eq(mailAlertTopics.key, topic.key)
                                    )
                                );
                        }
                        return { status: 'saved', subscriberDeleted: false };
                    }
                ),
            DB_TRANSIENT_RETRY
        );
    }

    /**
     * 항목을 지우고, 받을 것이 남지 않으면(항목 0개, `include_portfolio` 꺼짐, 살아 있는 가격대 알림 0개) 구독자도 지운다.
     * 지울 항목이 없었으면 구독자는 건드리지 않는다.
     */
    async removeTopic(
        owner: MailAlertOwner,
        topic: MailAlertTopicRecord
    ): Promise<RemoveMailAlertTopicOutcome> {
        const outcome = await this.removeTopicRow(owner, topic);
        if (outcome.deleted && topic.kind === 'market_wrap')
            await recordUnsubscribeEvents(this.db, 'market_wrap', 'topic', 1);
        return outcome;
    }

    private async removeTopicRow(
        owner: MailAlertOwner,
        topic: MailAlertTopicRecord
    ): Promise<RemoveMailAlertTopicOutcome> {
        return withRetry(
            () =>
                this.db.transaction(async tx => {
                    const [locked] = await tx
                        .select({
                            id: mailAlertSubscribers.id,
                            includePortfolio:
                                mailAlertSubscribers.includePortfolio,
                        })
                        .from(mailAlertSubscribers)
                        .where(ownerCondition(owner))
                        .for('no key update');
                    if (locked === undefined) {
                        return { deleted: false, subscriberDeleted: false };
                    }
                    const subscriberId = locked.id;
                    const removed = await tx
                        .delete(mailAlertTopics)
                        .where(
                            and(
                                eq(mailAlertTopics.subscriberId, subscriberId),
                                eq(mailAlertTopics.kind, topic.kind),
                                eq(mailAlertTopics.key, topic.key)
                            )
                        )
                        .returning({ key: mailAlertTopics.key });
                    if (removed.length === 0) {
                        return { deleted: false, subscriberDeleted: false };
                    }
                    const subscriberDeleted = await deleteIfNothingToReceive(
                        tx,
                        owner,
                        subscriberId,
                        locked.includePortfolio
                    );
                    return { deleted: true, subscriberDeleted };
                }),
            DB_TRANSIENT_RETRY
        );
    }

    /**
     * 끄면서 받을 것이 하나도 없으면(항목도 살아 있는 가격대 알림도 없음) 구독자를 지운다(`removeTopic`과 같은 규칙). 보유·관심종목은 회원
     * 것이라 회원이 아닌 소유자(비회원, 메일 링크)는 DB를 건드리지 않고 `found: false`로 거절한다 — 비회원
     * 행에는 이 스위치가 켜질 길이 없고, 켜져 있으면 발송이 존재하지 않는 포트폴리오를 읽는다.
     */
    async setIncludePortfolio(
        owner: MailAlertOwner,
        value: boolean
    ): Promise<{ found: boolean; subscriberDeleted: boolean }> {
        if (owner.kind !== 'member') {
            return { found: false, subscriberDeleted: false };
        }
        return withRetry(
            () =>
                this.db.transaction(async tx => {
                    const [locked] = await tx
                        .select({ id: mailAlertSubscribers.id })
                        .from(mailAlertSubscribers)
                        .where(ownerCondition(owner))
                        .for('no key update');
                    if (locked === undefined) {
                        return { found: false, subscriberDeleted: false };
                    }
                    const subscriberId = locked.id;
                    await tx
                        .update(mailAlertSubscribers)
                        .set({ includePortfolio: value, updatedAt: sql`now()` })
                        .where(
                            and(
                                eq(mailAlertSubscribers.id, subscriberId),
                                ownerCondition(owner)
                            )
                        );
                    const subscriberDeleted = await deleteIfNothingToReceive(
                        tx,
                        owner,
                        subscriberId,
                        value
                    );
                    return { found: true, subscriberDeleted };
                }),
            DB_TRANSIENT_RETRY
        );
    }

    /**
     * 회원 계정 주소와 같은 주소의 연결 안 된 행을 그 회원에게 연결한다. 주소 일치와 "회원에게 아직 행이
     * 없음"은 같은 문장 안에서 확인한다. 인증 전 계정은 `upsertVerified`가 연결하지 못하므로, 호출자(흐름)가
     * 같은 요청에서 그 주소의 코드 확인을 마친 뒤에만 부른다 — 그 확인이 이 호출의 증거다.
     */
    async linkVerifiedMember(
        userId: string,
        subscriberId: string
    ): Promise<boolean> {
        const linked = await withRetry(
            () =>
                this.db
                    .update(mailAlertSubscribers)
                    .set({ userId, updatedAt: sql`now()` })
                    .where(
                        and(
                            eq(mailAlertSubscribers.id, subscriberId),
                            isNull(mailAlertSubscribers.userId),
                            sql`${mailAlertSubscribers.email} = (select ${users.email} from ${users} where ${users.id} = ${userId})`,
                            sql`not exists (select 1 from ${mailAlertSubscribers} as other where other.user_id = ${userId})`
                        )
                    )
                    .returning({ id: mailAlertSubscribers.id }),
            DB_TRANSIENT_RETRY
        );
        return linked.length > 0;
    }

    /** 소유자의 구독자 행을 지운다(수신 거부). 항목·발송 기록·가격대 알림은 FK 연쇄로 사라진다. */
    async deleteByOwner(owner: MailAlertOwner): Promise<boolean> {
        const wrapSubscribers = await countMarketWrapSubscribers(
            this.db,
            ownerCondition(owner)
        );
        const deleted = await withRetry(
            () =>
                this.db
                    .delete(mailAlertSubscribers)
                    .where(ownerCondition(owner))
                    .returning({ id: mailAlertSubscribers.id }),
            DB_TRANSIENT_RETRY
        );
        if (deleted.length > 0)
            await recordUnsubscribeEvents(
                this.db,
                'market_wrap',
                'all',
                Math.min(wrapSubscribers, deleted.length)
            );
        return deleted.length > 0;
    }

    /**
     * 회원 탈퇴용. `user_id` FK의 연쇄 삭제는 회원 행이 지워질 때 연결된 행만 지우므로, 같은 주소로
     * 비회원 때 신청해 아직 연결되지 않은 행은 주소로 따로 지운다. 주소는 `users`에서 읽고(인증된
     * 계정만), 그래서 회원 행을 지우기 **전에** 불러야 한다. 인증 전 계정은 남의 신청을 지우지 못한다.
     */
    async deleteForAccount(userId: string): Promise<number> {
        const accountRows = sql`(${mailAlertSubscribers.userId} = ${userId} or (${mailAlertSubscribers.userId} is null and ${mailAlertSubscribers.email} = ${verifiedAddressOf(userId)}))`;
        const wrapSubscribers = await countMarketWrapSubscribers(
            this.db,
            accountRows
        );
        const deleted = await withRetry(
            () =>
                this.db
                    .delete(mailAlertSubscribers)
                    .where(accountRows)
                    .returning({ id: mailAlertSubscribers.id }),
            DB_TRANSIENT_RETRY
        );
        await recordUnsubscribeEvents(
            this.db,
            'market_wrap',
            'all',
            Math.min(wrapSubscribers, deleted.length)
        );
        return deleted.length;
    }

    /**
     * 발송 대상 — 항목이 있거나 보유·관심종목 함께 받기가 켜졌거나 살아 있는 가격대 알림이 있는 구독자.
     * 가격대 알림만 가진 구독자도 빠지면 알림이 영영 판정되지 않는다. 항목은 한 쿼리로 모은다.
     * `asOf`(발송기의 시장별 기대 세션)를 주면 만료 판정이 `listActiveForDelivery`와 같은 정의를 쓴다.
     */
    async findAllForDelivery(
        asOf?: PriceAlertAsOf
    ): Promise<MailAlertDeliveryTarget[]> {
        const rows = await withRetry(
            () =>
                this.db
                    .select({
                        id: mailAlertSubscribers.id,
                        email: mailAlertSubscribers.email,
                        locale: mailAlertSubscribers.locale,
                        userId: mailAlertSubscribers.userId,
                        includePortfolio: mailAlertSubscribers.includePortfolio,
                        topics: sql<
                            MailAlertTopicRecord[]
                        >`coalesce(json_agg(json_build_object('kind', ${mailAlertTopics.kind}, 'key', ${mailAlertTopics.key}, 'options', ${mailAlertTopics.options}) order by ${mailAlertTopics.createdAt}, ${mailAlertTopics.key}) filter (where ${mailAlertTopics.kind} is not null), '[]'::json)`,
                    })
                    .from(mailAlertSubscribers)
                    .leftJoin(
                        mailAlertTopics,
                        eq(
                            mailAlertTopics.subscriberId,
                            mailAlertSubscribers.id
                        )
                    )
                    .groupBy(mailAlertSubscribers.id)
                    .having(
                        sql`${mailAlertSubscribers.includePortfolio} or count(${mailAlertTopics.kind}) > 0 or ${hasLivePriceAlert(mailAlertSubscribers.id, asOf)}`
                    )
                    .orderBy(
                        mailAlertSubscribers.createdAt,
                        mailAlertSubscribers.id
                    ),
            DB_TRANSIENT_RETRY
        );
        return rows;
    }
}

/**
 * 잠긴 구독자 행에 대해: 항목이 0개이고 `include_portfolio`가 꺼져 있고 살아 있는 가격대 알림도 없으면
 * 지운다(알림만 가진 구독자를 지우면 연쇄로 알림이 사라진다). 지웠는지 돌려준다.
 * 호출자가 같은 트랜잭션에서 행을 잠근 상태여야 한다(남은 항목 수를 믿을 수 있다).
 */
async function deleteIfNothingToReceive(
    tx: Pick<SiglensDatabase, 'select' | 'delete'>,
    owner: MailAlertOwner,
    subscriberId: string,
    includePortfolio: boolean
): Promise<boolean> {
    if (includePortfolio) return false;
    const remaining = await tx
        .select({ key: mailAlertTopics.key })
        .from(mailAlertTopics)
        .where(eq(mailAlertTopics.subscriberId, subscriberId))
        .limit(1);
    if (remaining.length > 0) return false;
    const liveAlerts = await tx
        .select({ id: priceAlerts.id })
        .from(priceAlerts)
        .where(
            and(
                eq(priceAlerts.subscriberId, subscriberId),
                liveAlertCondition()
            )
        )
        .limit(1);
    if (liveAlerts.length > 0) return false;
    await tx
        .delete(mailAlertSubscribers)
        .where(
            and(
                eq(mailAlertSubscribers.id, subscriberId),
                ownerCondition(owner)
            )
        );
    return true;
}

/**
 * {@link MailAlertDeliveryRepository}의 Drizzle 구현. `claim`은 먼저 삽입하고
 * `(subscriber_id, alert_date, edition)` 유니크 인덱스가 승자를 정한다 — 겹쳐 도는 두 실행이 같은 구독자의
 * 같은 날 같은 회차 메일을 함께 보낼 수 없다. 알림 날짜는 둘 다 앱이 구한 한국 날짜 문자열이다(DB 시간대 무관).
 */
export class DrizzleMailAlertDeliveryRepository implements MailAlertDeliveryRepository {
    constructor(private readonly db: SiglensDatabase) {}

    /**
     * 선점과 알림 표시가 한 트랜잭션이다(DB-6): 선점이 이기면 `firedAlerts`가 `fired`가 되고, 지면(겹친 실행·앞
     * 슬롯) 아무것도 바뀌지 않는다. UPDATE는 `status = 'active'`와 `subscriber_id`를 문장에 담는다 — 이미 알린
     * 알림은 두 번째로 알리지 않고(알림 하나는 메일 한 통에만 실린다), 다른 구독자의 알림 id는 가리키지 못한다
     * (DB-12). 알린 시각은 DB 시계(`now()`)다. 실제로 `fired`로 바뀐 알림 id만 돌려준다 — 판정과 선점 사이에
     * 지워진(또는 이미 알린) 알림은 빠지고, 호출자는 그 알림을 메일에 싣지 않는다. 끝낸 알림(`v:<id>` 항목)의
     * 삭제는 여기서 하지 않는다 — 메일이 나간 뒤 `finish`가 한다.
     */
    async claim(
        subscriberId: string,
        alertDate: string,
        itemKeys: readonly string[] = [],
        firedAlerts: readonly FiredPriceAlert[] = [],
        edition: MailAlertEditionValue = 'morning'
    ): Promise<MailAlertClaim | null> {
        return withRetry(
            () =>
                this.db.transaction(async tx => {
                    // 잠금 순서는 모든 경로가 구독자 → 알림이다(`cancel`·`removeTopic`·정리). 선점이 먼저 발송 기록을
                    // 넣고 알림 행을 하나씩 잡으면, 구독자를 잠근 채 알림 행을 지우는 쪽과 서로의 행을 기다려
                    // 교착한다. 구독자 행을 먼저 잠그면 그 쪽이 끝날 때까지 기다리기만 한다.
                    await tx
                        .select({ id: mailAlertSubscribers.id })
                        .from(mailAlertSubscribers)
                        .where(eq(mailAlertSubscribers.id, subscriberId))
                        .for('no key update');
                    const [row] = await tx
                        .insert(mailAlertDeliveries)
                        .values({
                            subscriberId,
                            alertDate,
                            edition,
                            status: 'pending',
                            itemKeys: [...itemKeys],
                        })
                        .onConflictDoNothing({
                            target: [
                                mailAlertDeliveries.subscriberId,
                                mailAlertDeliveries.alertDate,
                                mailAlertDeliveries.edition,
                            ],
                        })
                        .returning({ id: mailAlertDeliveries.id });
                    if (row === undefined) return null;
                    const firedAlertIds = await firedAlerts.reduce(
                        (previous, fired) =>
                            previous.then(async ids => {
                                const updated = await tx
                                    .update(priceAlerts)
                                    .set({
                                        status: 'fired',
                                        firedSession: fired.session,
                                        firedClose: toNumeric(fired.close),
                                        firedAt: sql`now()`,
                                        updatedAt: sql`now()`,
                                    })
                                    .where(
                                        and(
                                            eq(priceAlerts.id, fired.id),
                                            eq(
                                                priceAlerts.subscriberId,
                                                subscriberId
                                            ),
                                            eq(priceAlerts.status, 'active')
                                        )
                                    )
                                    .returning({ id: priceAlerts.id });
                                return [
                                    ...ids,
                                    ...updated.map(alert => alert.id),
                                ];
                            }),
                        Promise.resolve<string[]>([])
                    );
                    return { id: row.id, firedAlertIds };
                }),
            DB_TRANSIENT_RETRY
        );
    }

    /**
     * 발송 결과를 기록하면서 이 메일이 말한 알림의 상태를 같은 트랜잭션에서 정리한다. 대상은 이 기록의 항목
     * 키(`p:<알림 id>`·`v:<알림 id>`)에 든 알림 중 이 기록의 구독자 것뿐이다(DB-12). 선점의 잠금 순서(구독자 →
     * 알림)를 따른다.
     *
     * - `mailNotSent`(제공자가 발송을 확정적으로 거절했거나 보내기 전에 실패해 메일이 나가지 않았다): 이 메일이
     *   알린 `fired` 알림(`p:`)을 다시 `active`로 돌리고, 끝낸 알림(`v:`)은 지우지 않는다 — 다음 실행이 다시
     *   판정해 다시 알린다.
     * - 그 밖에는(받아 줬거나, 보내다 던져 나갔는지 알 수 없다): 메일이 끝냈다고 말한 알림(`v:`)을 지운다.
     */
    async finish(
        id: string,
        outcome: MailAlertDeliveryOutcome,
        itemKeys: readonly string[],
        error: string | null,
        mailNotSent = false
    ): Promise<void> {
        const keyedIds = (prefix: string) =>
            itemKeys.flatMap(key =>
                key.startsWith(prefix) ? [key.slice(prefix.length)] : []
            );
        const rearmIds = mailNotSent ? keyedIds('p:') : [];
        const voidIds = mailNotSent ? [] : keyedIds('v:');
        await withRetry(
            () =>
                this.db.transaction(async tx => {
                    const [delivery] =
                        rearmIds.length + voidIds.length > 0
                            ? await tx
                                  .select({
                                      subscriberId:
                                          mailAlertDeliveries.subscriberId,
                                  })
                                  .from(mailAlertDeliveries)
                                  .where(eq(mailAlertDeliveries.id, id))
                            : [];
                    if (delivery !== undefined) {
                        await tx
                            .select({ id: mailAlertSubscribers.id })
                            .from(mailAlertSubscribers)
                            .where(
                                eq(
                                    mailAlertSubscribers.id,
                                    delivery.subscriberId
                                )
                            )
                            .for('no key update');
                    }
                    const written = await tx
                        .update(mailAlertDeliveries)
                        .set({
                            status: outcome,
                            itemKeys: [...itemKeys],
                            error,
                            updatedAt: sql`now()`,
                        })
                        // 끝난 기록이 이미 `sent`면 덮지 않는다(DB-11) — 늦게 도착한 실패 경로가 나간 메일을
                        // 실패로 바꾸면 그 항목이 다음 날 억제되지 않는다. 덮지 않았으면 알림 정리도 하지
                        // 않는다: 메일은 이미 나갔으므로 `fired` 알림을 되살리면 같은 알림이 두 번 간다.
                        .where(
                            and(
                                eq(mailAlertDeliveries.id, id),
                                ne(mailAlertDeliveries.status, 'sent')
                            )
                        )
                        .returning({ id: mailAlertDeliveries.id });
                    if (delivery === undefined || written.length === 0) return;
                    if (voidIds.length > 0) {
                        await tx
                            .delete(priceAlerts)
                            .where(
                                and(
                                    inArray(priceAlerts.id, voidIds),
                                    eq(
                                        priceAlerts.subscriberId,
                                        delivery.subscriberId
                                    ),
                                    eq(priceAlerts.status, 'active')
                                )
                            );
                    }
                    if (rearmIds.length > 0) {
                        await tx
                            .update(priceAlerts)
                            .set({
                                status: 'active',
                                firedSession: null,
                                firedClose: null,
                                firedAt: null,
                                updatedAt: sql`now()`,
                            })
                            .where(
                                and(
                                    inArray(priceAlerts.id, rearmIds),
                                    eq(
                                        priceAlerts.subscriberId,
                                        delivery.subscriberId
                                    ),
                                    eq(priceAlerts.status, 'fired')
                                )
                            );
                    }
                }),
            DB_TRANSIENT_RETRY
        );
    }

    /**
     * 보낸(`sent`) 행과 선점만 하고 끝나지 않은(`pending`) 행의 항목을 센다 — 보낸 뒤 기록 전에 죽은 행이 같은
     * 항목을 다음 날 다시 보내게 두지 않는다. 실패한 발송은 세지 않는다(그 항목은 받지 못했다).
     */
    async recentItemKeys(
        sinceAlertDate: string
    ): Promise<Map<string, Set<string>>> {
        const rows = await withRetry(
            () =>
                this.db
                    .select({
                        subscriberId: mailAlertDeliveries.subscriberId,
                        itemKeys: mailAlertDeliveries.itemKeys,
                    })
                    .from(mailAlertDeliveries)
                    .where(
                        and(
                            inArray(mailAlertDeliveries.status, [
                                'sent',
                                'pending',
                            ]),
                            gte(mailAlertDeliveries.alertDate, sinceAlertDate)
                        )
                    ),
            DB_TRANSIENT_RETRY
        );
        return rows.reduce((byId, row) => {
            const keys = byId.get(row.subscriberId) ?? new Set<string>();
            row.itemKeys.forEach(key => keys.add(key));
            return byId.set(row.subscriberId, keys);
        }, new Map<string, Set<string>>());
    }

    /**
     * 보관 기간이 지난 발송 기록을 지운다. 같은 정리 크론이 수신 거부 집계(`mail_unsubscribe_events`)의 400일 지난 행도
     * 함께 지운다(집계는 부가 기록이라 그 삭제가 실패해도 발송 기록 정리의 결과를 바꾸지 않는다).
     */
    async pruneBefore(alertDate: string): Promise<number> {
        const deleted = await withRetry(
            () =>
                this.db
                    .delete(mailAlertDeliveries)
                    .where(lt(mailAlertDeliveries.alertDate, alertDate))
                    .returning({ id: mailAlertDeliveries.id }),
            DB_TRANSIENT_RETRY
        );
        try {
            await this.db
                .delete(mailUnsubscribeEvents)
                .where(
                    sql`${mailUnsubscribeEvents.createdAt} < now() - make_interval(days => ${MAIL_UNSUBSCRIBE_RETENTION_DAYS})`
                );
        } catch (error) {
            console.error(
                '[mail-alert] unsubscribe event prune failed:',
                redactDbErrorForLog(error)
            );
        }
        return deleted.length;
    }
}

const priceAlertColumns = {
    id: priceAlerts.id,
    subscriberId: priceAlerts.subscriberId,
    proposalId: priceAlerts.proposalId,
    symbol: priceAlerts.symbol,
    market: priceAlerts.market,
    condition: priceAlerts.condition,
    approach: priceAlerts.approach,
    zoneLow: priceAlerts.zoneLow,
    zoneHigh: priceAlerts.zoneHigh,
    level: priceAlerts.level,
    basis: priceAlerts.basis,
    analysisAt: priceAlerts.analysisAt,
    referenceClose: priceAlerts.referenceClose,
    startsAfterSession: priceAlerts.startsAfterSession,
    expiresOn: priceAlerts.expiresOn,
    status: priceAlerts.status,
    firedSession: priceAlerts.firedSession,
    firedClose: priceAlerts.firedClose,
    firedAt: priceAlerts.firedAt,
    createdAt: priceAlerts.createdAt,
};

type PriceAlertRow = Pick<
    typeof priceAlerts.$inferSelect,
    keyof typeof priceAlertColumns
>;

/**
 * 저장된 모양(`numeric`은 문자열)을 조건 유니온으로 되돌린다. CHECK가 조건별 열 모양을 지키므로
 * 비어 있어야 할 열이 비어 있지 않은 행은 만들어질 수 없다 — 그래도 어긋난 행은 조용히 넘기지 않고 던진다.
 */
function toCondition(row: PriceAlertRow): PriceAlertConditionRecord {
    if (row.condition === 'enter_zone') {
        if (
            row.approach === null ||
            row.zoneLow === null ||
            row.zoneHigh === null
        ) {
            throw new Error(`Malformed enter_zone price alert ${row.id}`);
        }
        return {
            kind: 'enter_zone',
            low: Number(row.zoneLow),
            high: Number(row.zoneHigh),
            approach: row.approach,
        };
    }
    if (row.level === null) {
        throw new Error(`Malformed ${row.condition} price alert ${row.id}`);
    }
    return { kind: row.condition, level: Number(row.level) };
}

function toPriceAlertRecord(row: PriceAlertRow): PriceAlertRecord {
    return {
        id: row.id,
        subscriberId: row.subscriberId,
        proposalId: row.proposalId,
        symbol: row.symbol,
        market: row.market,
        condition: toCondition(row),
        basis: row.basis,
        analysisAt: row.analysisAt,
        referenceClose: Number(row.referenceClose),
        startsAfterSession: row.startsAfterSession,
        expiresOn: row.expiresOn,
        status: row.status,
        firedSession: row.firedSession,
        firedClose: row.firedClose === null ? null : Number(row.firedClose),
        firedAt: row.firedAt,
        createdAt: row.createdAt,
    };
}

/** `numeric(20,6)`에 들어가는 십진 문자열 — 지수 표기 없이 6자리로 맞춘다(중복 비교도 같은 값으로 한다). */
const toNumeric = (value: number): string => value.toFixed(6);

/** 가격은 모두 유한한 양수여야 하고 구간은 low <= high여야 한다 — 어긋나면 DB 오류가 아니라 결과로 거절한다. */
function isValidAlertInput(input: CreatePriceAlertInput): boolean {
    const isPrice = (value: number) => Number.isFinite(value) && value > 0;
    const { condition } = input;
    const levelsValid =
        condition.kind === 'enter_zone'
            ? isPrice(condition.low) &&
              isPrice(condition.high) &&
              condition.low <= condition.high
            : isPrice(condition.level);
    return levelsValid && isPrice(input.referenceClose);
}

/** 같은 종목·조건·가격인 알림의 열 값. 구간이 아니면 구간 열은 null이다. */
function conditionColumns(condition: PriceAlertConditionRecord) {
    return condition.kind === 'enter_zone'
        ? {
              condition: condition.kind,
              approach: condition.approach,
              zoneLow: toNumeric(condition.low),
              zoneHigh: toNumeric(condition.high),
              level: null,
          }
        : {
              condition: condition.kind,
              approach: null,
              zoneLow: null,
              zoneHigh: null,
              level: toNumeric(condition.level),
          };
}

/**
 * {@link PriceAlertRepository}의 Drizzle 구현. 알림은 구독자 행에 딸려 있어 구독자가 지워지면 함께
 * 사라진다. 모든 쿼리는 일시적 DB 오류에 한해 `withRetry`로 재시도한다.
 *
 * 만들기는 구독자 행을 `FOR NO KEY UPDATE`로 잠근 트랜잭션에서 한다 — "개수 조회 → 삽입"을 따로 하면
 * 동시에 들어온 두 요청이 같은 개수를 보고 상한을 넘긴다. 같은 제안 id는 `exists`로 멱등하게 끝나서
 * 재시도(`withRetry`)와 더블클릭이 두 번째 행을 만들지 못한다.
 */
export class DrizzlePriceAlertRepository implements PriceAlertRepository {
    constructor(private readonly db: SiglensDatabase) {}

    async createWithinLimit(
        owner: MailAlertOwner,
        input: CreatePriceAlertInput,
        max: number
    ): Promise<CreatePriceAlertOutcome> {
        if (!isValidAlertInput(input)) return 'invalid';
        const columns = conditionColumns(input.condition);
        return withRetry(
            () =>
                this.db.transaction(async tx => {
                    const [locked] = await tx
                        .select({ id: mailAlertSubscribers.id })
                        .from(mailAlertSubscribers)
                        .where(ownerCondition(owner))
                        .for('no key update');
                    if (locked === undefined) {
                        return 'subscriber_missing' as const;
                    }
                    const subscriberId = locked.id;
                    const [sameProposal] = await tx
                        .select({ id: priceAlerts.id })
                        .from(priceAlerts)
                        .where(
                            and(
                                eq(priceAlerts.subscriberId, subscriberId),
                                eq(priceAlerts.proposalId, input.proposalId)
                            )
                        )
                        .limit(1);
                    if (sameProposal !== undefined) return 'exists' as const;
                    const [sameLevels] = await tx
                        .select({ id: priceAlerts.id })
                        .from(priceAlerts)
                        .where(
                            and(
                                eq(priceAlerts.subscriberId, subscriberId),
                                liveAlertCondition(),
                                eq(priceAlerts.symbol, input.symbol),
                                eq(priceAlerts.condition, columns.condition),
                                sql`${priceAlerts.approach} is not distinct from ${columns.approach}`,
                                sql`${priceAlerts.zoneLow} is not distinct from ${columns.zoneLow}::numeric`,
                                sql`${priceAlerts.zoneHigh} is not distinct from ${columns.zoneHigh}::numeric`,
                                sql`${priceAlerts.level} is not distinct from ${columns.level}::numeric`
                            )
                        )
                        .limit(1);
                    if (sameLevels !== undefined) return 'duplicate' as const;
                    const [live] = await tx
                        .select({ n: sql<number>`count(*)::int` })
                        .from(priceAlerts)
                        .where(
                            and(
                                eq(priceAlerts.subscriberId, subscriberId),
                                liveAlertCondition()
                            )
                        );
                    if ((live?.n ?? 0) >= max) return 'limit_reached' as const;
                    await tx.insert(priceAlerts).values({
                        subscriberId,
                        proposalId: input.proposalId,
                        symbol: input.symbol,
                        market: input.market,
                        ...columns,
                        basis: input.basis,
                        analysisAt: input.analysisAt,
                        referenceClose: toNumeric(input.referenceClose),
                        startsAfterSession: input.startsAfterSession,
                        expiresOn: input.expiresOn,
                    });
                    return 'created' as const;
                }),
            DB_TRANSIENT_RETRY
        );
    }

    /**
     * 소유자의 알림 하나를 지운다. 구독자 행을 잠근 트랜잭션에서 지우고, 받을 것이 남지 않으면
     * (`removeTopic`과 같은 규칙) 구독자도 지운다 — 알림만 가진 구독자가 마지막 알림을 지운 뒤에도 남아
     * 메일 주소가 쓸모없이 저장되는 것을 막는다. 다른 소유자의 알림 id는 아무 행도 가리키지 못한다(DB-12).
     */
    async cancel(
        owner: MailAlertOwner,
        id: string
    ): Promise<CancelPriceAlertOutcome> {
        return withRetry(
            () =>
                this.db.transaction(async tx => {
                    const [locked] = await tx
                        .select({
                            id: mailAlertSubscribers.id,
                            includePortfolio:
                                mailAlertSubscribers.includePortfolio,
                        })
                        .from(mailAlertSubscribers)
                        .where(ownerCondition(owner))
                        .for('no key update');
                    if (locked === undefined) {
                        return { deleted: false, subscriberDeleted: false };
                    }
                    const removed = await tx
                        .delete(priceAlerts)
                        .where(
                            and(
                                eq(priceAlerts.id, id),
                                eq(priceAlerts.subscriberId, locked.id)
                            )
                        )
                        .returning({ id: priceAlerts.id });
                    if (removed.length === 0) {
                        return { deleted: false, subscriberDeleted: false };
                    }
                    const subscriberDeleted = await deleteIfNothingToReceive(
                        tx,
                        owner,
                        locked.id,
                        locked.includePortfolio
                    );
                    return { deleted: true, subscriberDeleted };
                }),
            DB_TRANSIENT_RETRY
        );
    }

    /** 잠금 순서는 `cancel`과 같다: 구독자 행을 먼저 잠근 뒤 받을 것을 센다. */
    async removeSubscriberIfNothingToReceive(
        subscriberId: string
    ): Promise<boolean> {
        const owner = { kind: 'link', subscriberId } as const;
        return withRetry(
            () =>
                this.db.transaction(async tx => {
                    const [locked] = await tx
                        .select({
                            id: mailAlertSubscribers.id,
                            includePortfolio:
                                mailAlertSubscribers.includePortfolio,
                        })
                        .from(mailAlertSubscribers)
                        .where(ownerCondition(owner))
                        .for('no key update');
                    if (locked === undefined) return false;
                    return deleteIfNothingToReceive(
                        tx,
                        owner,
                        locked.id,
                        locked.includePortfolio
                    );
                }),
            DB_TRANSIENT_RETRY
        );
    }

    async listForSubscriber(
        owner: MailAlertOwner
    ): Promise<PriceAlertRecord[]> {
        const rows = await withRetry(
            () =>
                this.db
                    .select(priceAlertColumns)
                    .from(priceAlerts)
                    .where(
                        inArray(
                            priceAlerts.subscriberId,
                            ownedSubscriberIds(this.db, owner)
                        )
                    )
                    .orderBy(asc(priceAlerts.createdAt), asc(priceAlerts.id)),
            DB_TRANSIENT_RETRY
        );
        return rows.map(toPriceAlertRecord);
    }

    async findByProposal(
        owner: MailAlertOwner,
        proposalId: string
    ): Promise<PriceAlertRecord | null> {
        const [row] = await withRetry(
            () =>
                this.db
                    .select(priceAlertColumns)
                    .from(priceAlerts)
                    .where(
                        and(
                            inArray(
                                priceAlerts.subscriberId,
                                ownedSubscriberIds(this.db, owner)
                            ),
                            eq(priceAlerts.proposalId, proposalId)
                        )
                    )
                    .limit(1),
            DB_TRANSIENT_RETRY
        );
        return row === undefined ? null : toPriceAlertRecord(row);
    }

    async countActive(owner: MailAlertOwner): Promise<number> {
        const [row] = await withRetry(
            () =>
                this.db
                    .select({ n: sql<number>`count(*)::int` })
                    .from(priceAlerts)
                    .where(
                        and(
                            inArray(
                                priceAlerts.subscriberId,
                                ownedSubscriberIds(this.db, owner)
                            ),
                            liveAlertCondition()
                        )
                    ),
            DB_TRANSIENT_RETRY
        );
        return row?.n ?? 0;
    }

    /** 만료 세션을 판정하는 실행(`expires_on = asOf[market]`)까지는 판정 대상이다. */
    async listActiveForDelivery(
        asOf: PriceAlertAsOf
    ): Promise<Map<string, PriceAlertRecord[]>> {
        const rows = await withRetry(
            () =>
                this.db
                    .select(priceAlertColumns)
                    .from(priceAlerts)
                    .where(liveAlertCondition(asOf))
                    .orderBy(asc(priceAlerts.createdAt), asc(priceAlerts.id)),
            DB_TRANSIENT_RETRY
        );
        return rows.reduce((bySubscriber, row) => {
            const record = toPriceAlertRecord(row);
            return bySubscriber.set(record.subscriberId, [
                ...(bySubscriber.get(record.subscriberId) ?? []),
                record,
            ]);
        }, new Map<string, PriceAlertRecord[]>());
    }

    /**
     * 만료 세션이 그 시장의 기대 세션(`asOf`) 전인 진행 중 알림 — 만료 세션을 판정하는 실행이 지난 알림 — 과, 알린 지 `PRICE_ALERT_FIRED_RETENTION_DAYS`일을 넘긴
     * 알림을 지운다. 알린 날은 `fired_at`의 한국 날짜로 센다(DB 시간대와 무관). 그 알림이 사라져 받을 것이
     * 없어진 구독자(항목 0개, 보유 스위치 꺼짐, `asOf` 기준 살아 있는 알림 0개)도 같은 트랜잭션에서
     * 지운다 — 이번 정리로 알림을 잃은 구독자만 본다(막 확인을 마치고 첫 항목을 담기 전의 구독자를 건드리지
     * 않는다).
     *
     * 잠금 순서: 모든 사용자 경로(`cancel`, `createWithinLimit`, `removeTopic`)는 구독자 행을 먼저 잠그고
     * 알림 행을 만진다. 정리도 같은 순서를 따라 — 지울 알림을 가진 구독자 행을 id 순으로 먼저 잠근 뒤,
     * 잠근 구독자의 알림만 지운다. 알림부터 지우면 구독자 행을 쥔 사용자 경로와 서로의 행을 기다려 교착한다.
     * 잠근 뒤의 구독자 판정은 동시에 들어온 알림 만들기와 엇갈리지 않는다.
     */
    async pruneExpiredAndFired(
        alertDate: string,
        asOf: PriceAlertAsOf
    ): Promise<PruneExpiredPriceAlertsResult> {
        const prunable = sql`((${priceAlerts.status} = 'active' and ((${priceAlerts.market} = 'us' and ${priceAlerts.expiresOn} < ${asOf.us}::date) or (${priceAlerts.market} = 'kr' and ${priceAlerts.expiresOn} < ${asOf.kr}::date))) or (${priceAlerts.status} = 'fired' and (${priceAlerts.firedAt} at time zone 'Asia/Seoul')::date < ${alertDate}::date - ${PRICE_ALERT_FIRED_RETENTION_DAYS}::int))`;
        return withRetry(
            () =>
                this.db.transaction(async tx => {
                    const lockedRows = await tx
                        .select({ id: mailAlertSubscribers.id })
                        .from(mailAlertSubscribers)
                        .where(
                            inArray(
                                mailAlertSubscribers.id,
                                tx
                                    .select({ id: priceAlerts.subscriberId })
                                    .from(priceAlerts)
                                    .where(prunable)
                            )
                        )
                        .orderBy(mailAlertSubscribers.id)
                        .for('no key update');
                    const lockedIds = lockedRows.map(row => row.id);
                    if (lockedIds.length === 0) {
                        return { alertsDeleted: 0, subscribersDeleted: 0 };
                    }
                    const deleted = await tx
                        .delete(priceAlerts)
                        .where(
                            and(
                                inArray(priceAlerts.subscriberId, lockedIds),
                                prunable
                            )
                        )
                        .returning({ id: priceAlerts.id });
                    const removed = await tx
                        .delete(mailAlertSubscribers)
                        .where(
                            and(
                                inArray(mailAlertSubscribers.id, lockedIds),
                                eq(
                                    mailAlertSubscribers.includePortfolio,
                                    false
                                ),
                                sql`not exists (select 1 from ${mailAlertTopics} where ${mailAlertTopics.subscriberId} = ${mailAlertSubscribers.id})`,
                                sql`not ${hasLivePriceAlert(mailAlertSubscribers.id, asOf)}`
                            )
                        )
                        .returning({ id: mailAlertSubscribers.id });
                    return {
                        alertsDeleted: deleted.length,
                        subscribersDeleted: removed.length,
                    };
                }),
            DB_TRANSIENT_RETRY
        );
    }
}
