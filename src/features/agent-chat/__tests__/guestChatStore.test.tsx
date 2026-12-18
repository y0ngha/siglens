import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
    clearGuestChat,
    GUEST_CHAT_STORE_KEY,
    readGuestChat,
    writeGuestChat,
} from '@/features/agent-chat/lib/guestChatStore';
import {
    GUEST_CHAT_RESUME_EFFECTIVE_AT,
    GUEST_CHAT_RESUME_WINDOW_MS,
} from '@/shared/config/guestChatResume';

const START = Date.parse(GUEST_CHAT_RESUME_EFFECTIVE_AT);
const KEY = 'a'.repeat(22);

describe('guestChatStore', () => {
    beforeEach(() => localStorage.clear());
    afterEach(() => localStorage.clear());

    it('쓴 항목을 그대로 읽고, 새 대화가 지운다', () => {
        const entry = {
            key: KEY,
            updatedAt: START + 1,
            pending: { question: 'q', since: START },
        };
        writeGuestChat(entry);
        expect(readGuestChat(START + 2)).toEqual(entry);
        clearGuestChat();
        expect(localStorage.getItem(GUEST_CHAT_STORE_KEY)).toBeNull();
    });

    it('방침 v18 시행 전에는 쓰지도 읽지도 않는다', () => {
        writeGuestChat({ key: KEY, updatedAt: START - 1 });
        expect(localStorage.getItem(GUEST_CHAT_STORE_KEY)).toBeNull();
        localStorage.setItem(
            GUEST_CHAT_STORE_KEY,
            JSON.stringify({ key: KEY, updatedAt: START - 2 })
        );
        expect(readGuestChat(START - 1)).toBeNull();
    });

    it('24시간이 지났거나 모양이 틀린 항목은 지우고 null', () => {
        writeGuestChat({ key: KEY, updatedAt: START });
        expect(
            readGuestChat(START + GUEST_CHAT_RESUME_WINDOW_MS + 1)
        ).toBeNull();
        expect(localStorage.getItem(GUEST_CHAT_STORE_KEY)).toBeNull();
        localStorage.setItem(GUEST_CHAT_STORE_KEY, JSON.stringify({ key: 1 }));
        expect(readGuestChat(START + 1)).toBeNull();
        expect(localStorage.getItem(GUEST_CHAT_STORE_KEY)).toBeNull();
        localStorage.setItem(GUEST_CHAT_STORE_KEY, '{not json');
        expect(readGuestChat(START + 1)).toBeNull();
    });
});
