import 'server-only';
import { and, asc, count, eq, gte, lt } from 'drizzle-orm';
import { DB_TRANSIENT_RETRY } from '@/shared/db/isTransientDbError';
import { feedback, guestChatTurns } from '@/shared/db/schema';
import type { SiglensDatabase } from '@/shared/db/types';
import { withRetry } from '@/shared/lib/withRetry';
import { classifyGuestTool } from './lib/classifyTool';
import type { QualityRow, QualityWindowData } from './model';

/** 한 기간에 읽는 비회원 대화 행 수 상한. 닿으면 `truncated`로 알리고 뒤쪽 대화는 집계에서 뺀다. */
export const QUALITY_ROW_LIMIT = 20_000;

/** 주간 품질 점검의 읽기 포트. 크론이 DB 구현 대신 이 인터페이스에 의존한다. */
export interface ChatQualityRepository {
    /** `[since, until)` 안의 비회원 대화 행과 시그렌즈 AI 👎 수(개수 하나). */
    loadWindow(since: Date, until: Date): Promise<QualityWindowData>;
}

type Usage = Readonly<Record<string, unknown>> | null;

const asUsage = (value: unknown): Usage =>
    value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;

const hasCalls = (value: unknown): boolean =>
    Array.isArray(value) && value.length > 0;

const asRole = (value: string): QualityRow['role'] | null =>
    value === 'user' || value === 'assistant' || value === 'tool'
        ? value
        : null;

interface GuestToolSummary {
    readonly name: string;
    readonly status: string;
    readonly summary: string;
}

function readGuestSummary(value: unknown): GuestToolSummary {
    const record = asUsage(value);
    const text = (key: string): string =>
        typeof record?.[key] === 'string' ? (record[key] as string) : '';
    return {
        name: text('name'),
        status: text('status'),
        summary: text('summary'),
    };
}

/**
 * 읽기 전용. 비회원 대화(`guest_chat_turns`)만 읽는다 — 처리방침 v17 §3이 점검 대상으로 알린 저장소다. 대화 키는 같은 대화를
 * 메모리에서 묶는 `conversationRef`로만 쓰고 메일에 싣지 않는다. `rowLimit`은 테스트가 작은 값으로 바꾸려고 받는다.
 */
export class DrizzleChatQualityRepository implements ChatQualityRepository {
    constructor(
        private readonly db: SiglensDatabase,
        private readonly rowLimit: number = QUALITY_ROW_LIMIT
    ) {}

    async loadWindow(since: Date, until: Date): Promise<QualityWindowData> {
        const [guest, dislikes] = await Promise.all([
            this.guestRows(since, until),
            this.countDislikes(since, until),
        ]);
        return {
            rows: guest,
            truncated: guest.length >= this.rowLimit,
            dislikes,
        };
    }

    private async guestRows(since: Date, until: Date): Promise<QualityRow[]> {
        const rows = await withRetry(
            () =>
                this.db
                    .select({
                        conversationKey: guestChatTurns.conversationKey,
                        seq: guestChatTurns.seq,
                        role: guestChatTurns.role,
                        content: guestChatTurns.content,
                        toolCalls: guestChatTurns.toolCalls,
                        toolResultSummary: guestChatTurns.toolResultSummary,
                        usage: guestChatTurns.usage,
                        status: guestChatTurns.status,
                    })
                    .from(guestChatTurns)
                    .where(
                        and(
                            gte(guestChatTurns.createdAt, since),
                            lt(guestChatTurns.createdAt, until)
                        )
                    )
                    // created_at 인덱스를 타는 순서. 상한에 닿으면 기간 뒤쪽이 빠진다.
                    .orderBy(
                        asc(guestChatTurns.createdAt),
                        asc(guestChatTurns.conversationKey),
                        asc(guestChatTurns.seq)
                    )
                    .limit(this.rowLimit),
            DB_TRANSIENT_RETRY
        );
        return rows.flatMap((row): QualityRow[] => {
            const role = asRole(row.role);
            if (role === null) return [];
            const summary = readGuestSummary(row.toolResultSummary);
            return [
                {
                    conversationRef: row.conversationKey,
                    seq: row.seq,
                    role,
                    content: row.content,
                    hasToolCalls: hasCalls(row.toolCalls),
                    status: row.status,
                    usage: asUsage(row.usage),
                    tool:
                        role === 'tool'
                            ? classifyGuestTool(
                                  summary.name,
                                  summary.status,
                                  summary.summary
                              )
                            : null,
                },
            ];
        });
    }

    private async countDislikes(since: Date, until: Date): Promise<number> {
        const [row] = await withRetry(
            () =>
                this.db
                    .select({ n: count() })
                    .from(feedback)
                    .where(
                        and(
                            eq(feedback.kind, 'ai_response'),
                            eq(feedback.surface, 'siglens_ai'),
                            eq(feedback.vote, 'down'),
                            gte(feedback.createdAt, since),
                            lt(feedback.createdAt, until)
                        )
                    ),
            DB_TRANSIENT_RETRY
        );
        return row?.n ?? 0;
    }
}
