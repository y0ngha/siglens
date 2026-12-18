const { repo, RepoCtor, logActionError, logActive } = vi.hoisted(() => {
    const repo = { listConversation: vi.fn() };
    return {
        repo,
        RepoCtor: vi.fn(function () {
            return repo;
        }),
        logActionError: vi.fn(),
        logActive: vi.fn(() => true),
    };
});
vi.mock('@/shared/db/client', () => ({
    getDatabaseClient: () => ({ db: {} }),
}));
vi.mock('@/entities/guest-chat-log/api', () => ({
    DrizzleGuestChatLogRepository: RepoCtor,
}));
vi.mock('@/shared/lib/logActionError', () => ({ logActionError }));
vi.mock('@/shared/api/guestChatLogEnabled', () => ({
    isGuestChatLogActive: logActive,
}));

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getGuestConversationAction } from '@/entities/guest-chat-log/actions/getGuestConversationAction';
import { GUEST_CHAT_RESUME_EFFECTIVE_AT } from '@/shared/config/guestChatResume';

const KEY = 'aFgkjQtGu3POUTZx8_nD_Q';
const START = Date.parse(GUEST_CHAT_RESUME_EFFECTIVE_AT);

describe('getGuestConversationAction', () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'], now: START + 1_000 });
        logActive.mockReturnValue(true);
        repo.listConversation.mockReset().mockResolvedValue([
            {
                id: 'r1',
                seq: 0,
                role: 'user',
                content: 'q',
                toolCalls: null,
                status: 'complete',
                createdAt: new Date(START),
            },
        ]);
    });
    afterEach(() => vi.useRealTimers());

    it('키로 최근 200행을 읽어 화면 행으로 바꾼다', async () => {
        expect(await getGuestConversationAction(KEY)).toEqual([
            expect.objectContaining({ id: 'r1', role: 'user', content: 'q' }),
        ]);
        expect(repo.listConversation).toHaveBeenCalledWith(KEY, 200);
    });

    it('방침 v18 시행 전이거나 저장 스위치가 꺼졌으면 읽지 않고 null', async () => {
        vi.setSystemTime(START - 1);
        expect(await getGuestConversationAction(KEY)).toBeNull();
        vi.setSystemTime(START + 1_000);
        logActive.mockReturnValue(false);
        expect(await getGuestConversationAction(KEY)).toBeNull();
        expect(repo.listConversation).not.toHaveBeenCalled();
    });

    it('키 모양이 틀리면 읽지 않고 null', async () => {
        expect(await getGuestConversationAction('short')).toBeNull();
        expect(
            await getGuestConversationAction(42 as unknown as string)
        ).toBeNull();
        expect(repo.listConversation).not.toHaveBeenCalled();
    });

    it('DB가 실패하면 기록하고 null', async () => {
        repo.listConversation.mockRejectedValue(new Error('db down'));
        expect(await getGuestConversationAction(KEY)).toBeNull();
        expect(logActionError).toHaveBeenCalledWith(
            '[getGuestConversationAction] read failed',
            expect.any(Error)
        );
    });
});
