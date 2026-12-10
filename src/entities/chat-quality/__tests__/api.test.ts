import { feedback, guestChatTurns } from '@/shared/db/schema';
import type { SiglensDatabase } from '@/shared/db/types';
import { DrizzleChatQualityRepository, QUALITY_ROW_LIMIT } from '../api';

vi.mock('server-only', () => ({}));

/** Drizzle 조건식 그래프의 모든 문자열(컬럼 이름·바인딩 값)을 모은다. */
function collectStrings(
    node: unknown,
    depth = 0,
    seen = new Set<unknown>()
): string[] {
    if (depth > 8 || node === null) return [];
    if (typeof node === 'string') return [node];
    if (typeof node !== 'object') return [];
    if (seen.has(node)) return [];
    seen.add(node);
    return Object.values(node as Record<string, unknown>).flatMap(v =>
        collectStrings(v, depth + 1, seen)
    );
}

interface Call {
    table: unknown;
    where: unknown;
    selected: Record<string, unknown>;
    limit: number | null;
}

/** 표마다 미리 정한 행을 돌려주는 select 체인. 호출 기록은 표 이름으로 찾는다(호출 순서에 기대지 않는다). */
function makeDb(rowsByTable: Map<unknown, unknown[]>) {
    const calls: Call[] = [];
    const select = vi.fn((selected: Record<string, unknown>) => ({
        from: (table: unknown) => ({
            where: (where: unknown) => {
                const call: Call = { table, where, selected, limit: null };
                calls.push(call);
                const rows = rowsByTable.get(table) ?? [];
                const result = Promise.resolve(rows);
                return Object.assign(result, {
                    orderBy: () => ({
                        limit: (n: number) => {
                            call.limit = n;
                            return Promise.resolve(rows);
                        },
                    }),
                });
            },
        }),
    }));
    return {
        db: { select } as unknown as SiglensDatabase,
        callFor: (table: unknown) => calls.find(c => c.table === table),
    };
}

const SINCE = new Date('2026-12-07T00:00:00Z');
const UNTIL = new Date('2026-12-14T00:00:00Z');

const guestRow = (over: Record<string, unknown> = {}) => ({
    conversationKey: 'key-1',
    seq: 0,
    role: 'user',
    content: '질문',
    toolCalls: null,
    toolResultSummary: null,
    usage: null,
    status: 'complete',
    ...over,
});

describe('DrizzleChatQualityRepository.loadWindow', () => {
    it('비회원 행만 읽고 대화 키를 대화 참조로 쓴다', async () => {
        const { db } = makeDb(
            new Map<unknown, unknown[]>([
                [guestChatTurns, [guestRow()]],
                [feedback, [{ n: 0 }]],
            ])
        );

        const data = await new DrizzleChatQualityRepository(db).loadWindow(
            SINCE,
            UNTIL
        );

        expect(data.rows.map(r => r.conversationRef)).toEqual(['key-1']);
        expect(data.rows).toHaveLength(1);
    });

    it('tool 행은 요약으로 분류한다', async () => {
        const { db } = makeDb(
            new Map<unknown, unknown[]>([
                [
                    guestChatTurns,
                    [
                        guestRow({
                            role: 'tool',
                            toolResultSummary: {
                                name: 'get_news',
                                status: 'error',
                                ms: 5,
                                summary: 'boom',
                            },
                        }),
                    ],
                ],
                [feedback, [{ n: 0 }]],
            ])
        );

        const [row] = (
            await new DrizzleChatQualityRepository(db).loadWindow(SINCE, UNTIL)
        ).rows;

        expect(row.tool).toMatchObject({ name: 'get_news', outcome: 'error' });
    });

    it('알 수 없는 role은 버리고 도구 호출 배열이 비면 답으로 본다', async () => {
        const { db } = makeDb(
            new Map<unknown, unknown[]>([
                [
                    guestChatTurns,
                    [
                        guestRow({ role: 'system' }),
                        guestRow({ role: 'assistant', toolCalls: [] }),
                        guestRow({
                            role: 'assistant',
                            toolCalls: [{ name: 'x', args: {} }],
                        }),
                    ],
                ],
                [feedback, [{ n: 0 }]],
            ])
        );

        const rows = (
            await new DrizzleChatQualityRepository(db).loadWindow(SINCE, UNTIL)
        ).rows;

        expect(rows.map(r => r.hasToolCalls)).toEqual([false, true]);
    });

    it('기간과 행 상한을 질의에 건다', async () => {
        const { db, callFor } = makeDb(
            new Map<unknown, unknown[]>([
                [guestChatTurns, []],
                [feedback, [{ n: 0 }]],
            ])
        );

        await new DrizzleChatQualityRepository(db).loadWindow(SINCE, UNTIL);

        const guest = callFor(guestChatTurns);
        expect(collectStrings(guest?.where)).toContain('created_at');
        expect(guest?.limit).toBe(QUALITY_ROW_LIMIT);
    });

    it('대화 소유자나 IP로 읽을 만한 열은 읽지 않는다', async () => {
        const { db, callFor } = makeDb(
            new Map<unknown, unknown[]>([
                [guestChatTurns, []],
                [feedback, [{ n: 0 }]],
            ])
        );

        await new DrizzleChatQualityRepository(db).loadWindow(SINCE, UNTIL);

        expect(Object.keys(callFor(guestChatTurns)?.selected ?? {})).toEqual(
            expect.not.arrayContaining(['userId', 'ip'])
        );
    });

    it('싫어요는 시그렌즈 AI 답변의 down 평가 개수만 센다', async () => {
        const { db, callFor } = makeDb(
            new Map<unknown, unknown[]>([
                [guestChatTurns, []],
                [feedback, [{ n: 6 }]],
            ])
        );

        const data = await new DrizzleChatQualityRepository(db).loadWindow(
            SINCE,
            UNTIL
        );

        expect(data.dislikes).toBe(6);
        expect(Object.keys(callFor(feedback)?.selected ?? {})).toEqual(['n']);
        expect(collectStrings(callFor(feedback)?.where)).toEqual(
            expect.arrayContaining([
                'kind',
                'ai_response',
                'siglens_ai',
                'down',
            ])
        );
    });

    it('상한만큼 읽혔으면 truncated다', async () => {
        const { db } = makeDb(
            new Map<unknown, unknown[]>([
                [guestChatTurns, [guestRow(), guestRow({ seq: 1 })]],
                [feedback, [{ n: 0 }]],
            ])
        );

        const data = await new DrizzleChatQualityRepository(db, 2).loadWindow(
            SINCE,
            UNTIL
        );

        expect(data.truncated).toBe(true);
    });

    it('상한 아래면 truncated가 아니다', async () => {
        const { db } = makeDb(
            new Map<unknown, unknown[]>([
                [guestChatTurns, [guestRow()]],
                [feedback, [{ n: 0 }]],
            ])
        );

        expect(
            (
                await new DrizzleChatQualityRepository(db).loadWindow(
                    SINCE,
                    UNTIL
                )
            ).truncated
        ).toBe(false);
    });
});
