import 'server-only';
import { and, count, countDistinct, eq, gte, lt, max, sql } from 'drizzle-orm';
import { DB_TRANSIENT_RETRY } from '@/shared/db/isTransientDbError';
import { guestChatTurns } from '@/shared/db/schema';
import type { SiglensDatabase } from '@/shared/db/types';
import { withRetry } from '@/shared/lib/withRetry';
import type {
    GuestChatStatus,
    GuestChatToolStat,
    GuestChatVolume,
    NewGuestChatTurn,
} from './model';

/**
 * 비회원 대화 기록의 저장·정리·집계. 사용자나 쿠키, IP와 연결되는 열이 없다 — `conversationKey`는 서버가 만든 무작위 값이다.
 */
export interface GuestChatLogRepository {
    /**
     * `conversationKey` 대화에 `rows`를 순서대로 이어 붙인다. `seq`는 그 키의 기존 최대값 다음부터 매기고,
     * 읽기와 쓰기는 한 트랜잭션이다. 빈 목록이면 아무것도 하지 않는다.
     */
    insertTurns(
        conversationKey: string,
        rows: readonly NewGuestChatTurn[]
    ): Promise<void>;
    /** `cutoff`보다 먼저 저장된 행을 지운다. 지운 행 수를 돌려준다. 보존 크론이 부른다. */
    pruneBefore(cutoff: Date): Promise<number>;
    /** `[since, until)` 안의 질문 수, 대화 수, 답변 상태별 수. 지금 읽는 곳은 없고, 운영자가 대화 품질 점검을 다시 요청하면 쓴다. */
    volumeBetween(since: Date, until: Date): Promise<GuestChatVolume>;
    /** `[since, until)` 안의 도구별 호출 수와 오류 수. 호출이 많은 순. */
    toolStatsBetween(since: Date, until: Date): Promise<GuestChatToolStat[]>;
}

const EMPTY_STATUS_COUNTS: Record<GuestChatStatus, number> = {
    complete: 0,
    aborted: 0,
    error: 0,
};

const isStatus = (value: string): value is GuestChatStatus =>
    value === 'complete' || value === 'aborted' || value === 'error';

export class DrizzleGuestChatLogRepository implements GuestChatLogRepository {
    constructor(private readonly db: SiglensDatabase) {}

    async insertTurns(
        conversationKey: string,
        rows: readonly NewGuestChatTurn[]
    ): Promise<void> {
        if (rows.length === 0) return;
        await this.db.transaction(async tx => {
            const [last] = await tx
                .select({ seq: max(guestChatTurns.seq) })
                .from(guestChatTurns)
                .where(eq(guestChatTurns.conversationKey, conversationKey));
            const first = (last?.seq ?? -1) + 1;
            await tx.insert(guestChatTurns).values(
                rows.map((row, index) => ({
                    conversationKey,
                    seq: first + index,
                    role: row.role,
                    content: row.content,
                    toolCalls: row.toolCalls,
                    toolResultSummary: row.toolResultSummary,
                    model: row.model,
                    usage: row.usage,
                    status: row.status,
                    locale: row.locale,
                }))
            );
        });
    }

    async pruneBefore(cutoff: Date): Promise<number> {
        const deleted = await withRetry(
            () =>
                this.db
                    .delete(guestChatTurns)
                    .where(lt(guestChatTurns.createdAt, cutoff))
                    .returning({ id: guestChatTurns.id }),
            DB_TRANSIENT_RETRY
        );
        return deleted.length;
    }

    async volumeBetween(since: Date, until: Date): Promise<GuestChatVolume> {
        const inWindow = and(
            gte(guestChatTurns.createdAt, since),
            lt(guestChatTurns.createdAt, until)
        );
        const [totals] = await this.db
            .select({
                conversations: countDistinct(guestChatTurns.conversationKey),
                questions: count(
                    sql`CASE WHEN ${guestChatTurns.role} = 'user' THEN 1 END`
                ),
            })
            .from(guestChatTurns)
            .where(inWindow);
        const byStatus = await this.db
            .select({ status: guestChatTurns.status, n: count() })
            .from(guestChatTurns)
            .where(and(inWindow, eq(guestChatTurns.role, 'assistant')))
            .groupBy(guestChatTurns.status);
        const answersByStatus = { ...EMPTY_STATUS_COUNTS };
        byStatus.forEach(({ status, n }) => {
            if (isStatus(status)) answersByStatus[status] = n;
        });
        return {
            questions: totals?.questions ?? 0,
            conversations: totals?.conversations ?? 0,
            answersByStatus,
        };
    }

    async toolStatsBetween(
        since: Date,
        until: Date
    ): Promise<GuestChatToolStat[]> {
        const name = sql<string>`${guestChatTurns.toolResultSummary}->>'name'`;
        const rows = await this.db
            .select({
                name,
                calls: count(),
                errors: count(
                    sql`CASE WHEN ${guestChatTurns.toolResultSummary}->>'status' = 'error' THEN 1 END`
                ),
            })
            .from(guestChatTurns)
            .where(
                and(
                    gte(guestChatTurns.createdAt, since),
                    lt(guestChatTurns.createdAt, until),
                    eq(guestChatTurns.role, 'tool')
                )
            )
            .groupBy(name)
            .orderBy(sql`count(*) DESC`, name);
        return rows.map(row => ({
            name: row.name,
            calls: row.calls,
            errors: row.errors,
        }));
    }
}
