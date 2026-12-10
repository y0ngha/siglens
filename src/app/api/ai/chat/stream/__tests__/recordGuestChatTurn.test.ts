const { afterTasks, insertTurns, afterWithDrain, getDatabaseClient } =
    vi.hoisted(() => ({
        afterTasks: [] as Array<() => Promise<void>>,
        insertTurns: vi.fn(),
        afterWithDrain: vi.fn(),
        getDatabaseClient: vi.fn(() => ({ db: { marker: 'db' } })),
    }));

vi.mock('@/shared/lib/afterWithDrain', () => ({ afterWithDrain }));
vi.mock('@/shared/db/client', () => ({ getDatabaseClient }));
vi.mock('@/entities/guest-chat-log/api', () => ({
    DrizzleGuestChatLogRepository: function (db: unknown) {
        return { insertTurns, db };
    },
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { recordGuestChatTurn } from '@/app/api/ai/chat/stream/_lib/recordGuestChatTurn';

const PARAMS = {
    conversationKey: 'AAAAAAAAAAAAAAAAAAAAAA',
    question: '질문',
    locale: 'ko' as const,
    model: 'deepseek-chat',
    outcome: {
        kind: 'answered' as const,
        answer: '답',
        intermediate: [],
        toolEnds: [],
        usage: { steps: 1 },
    },
};

describe('recordGuestChatTurn', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        afterTasks.length = 0;
        afterWithDrain.mockImplementation((task: () => Promise<void>) => {
            afterTasks.push(task);
        });
        insertTurns.mockResolvedValue(undefined);
    });

    it('응답을 막지 않는다: 호출 시점에는 예약만 하고 DB는 after 작업에서 만진다', () => {
        recordGuestChatTurn(PARAMS);

        expect(afterTasks).toHaveLength(1);
        expect(getDatabaseClient).not.toHaveBeenCalled();
        expect(insertTurns).not.toHaveBeenCalled();
    });

    it('after 작업이 질문·답 행을 대화 키로 저장한다', async () => {
        const saved: Array<{ key: string; roles: string[] }> = [];
        insertTurns.mockImplementation(
            async (key: string, rows: Array<{ role: string }>) => {
                saved.push({ key, roles: rows.map(r => r.role) });
            }
        );

        recordGuestChatTurn(PARAMS);
        await afterTasks[0]?.();

        expect(saved).toEqual([
            {
                key: PARAMS.conversationKey,
                roles: ['user', 'assistant'],
            },
        ]);
    });

    it('저장이 실패해도 던지지 않고 로그만 남긴다(답변은 이미 나갔다)', async () => {
        insertTurns.mockRejectedValue(new Error('db down'));
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});

        recordGuestChatTurn(PARAMS);
        await expect(afterTasks[0]?.()).resolves.toBeUndefined();

        expect(error).toHaveBeenCalledWith(
            '[guest-chat-log] save failed:',
            expect.anything()
        );
    });

    it('DB 클라이언트를 못 얻어도 같다', async () => {
        getDatabaseClient.mockImplementationOnce(() => {
            throw new Error('no db');
        });
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});

        recordGuestChatTurn(PARAMS);
        await expect(afterTasks[0]?.()).resolves.toBeUndefined();

        expect(error).toHaveBeenCalledWith(
            '[guest-chat-log] save failed:',
            expect.anything()
        );
    });

    it('after 예약 자체가 던져도(요청 범위 밖) 호출자에게 번지지 않는다', () => {
        afterWithDrain.mockImplementation(() => {
            throw new Error('outside request scope');
        });
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});

        expect(() => recordGuestChatTurn(PARAMS)).not.toThrow();
        expect(error).toHaveBeenCalledWith(
            '[guest-chat-log] schedule failed:',
            expect.anything()
        );
    });
});
