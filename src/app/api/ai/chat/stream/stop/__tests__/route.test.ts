const m = vi.hoisted(() => ({
    user: vi.fn(),
    guestId: vi.fn(),
    isBot: vi.fn(() => false),
    requestTurnStop: vi.fn(async () => true),
}));
vi.mock('@/entities/auth/server/getCurrentUser', () => ({
    getCurrentUser: m.user,
}));
vi.mock('@/shared/api/guestId', () => ({ readGuestId: m.guestId }));
vi.mock('@/shared/api/isBot', () => ({ isBot: m.isBot }));
vi.mock('@/app/api/ai/chat/turnStop', () => ({
    requestTurnStop: m.requestTurnStop,
}));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/ai/chat/stream/stop/route';
import { AI_SITE_URL } from '@/shared/config/aiHost';
import { guestSubject } from '@/shared/lib/guestSubject';

const ORIGIN = new URL(AI_SITE_URL).origin;

const post = (origin: string | null = ORIGIN): Request =>
    new Request(`${ORIGIN}/api/ai/chat/stream/stop`, {
        method: 'POST',
        headers: origin === null ? {} : { Origin: origin },
    });

describe('POST /api/ai/chat/stream/stop', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        m.isBot.mockReturnValue(false);
        m.user.mockResolvedValue(null);
        m.guestId.mockResolvedValue(null);
    });

    it('회원은 회원 id로 중지를 남기고 204', async () => {
        m.user.mockResolvedValue({ id: 'u1' });
        const res = await POST(post());
        expect(res.status).toBe(204);
        expect(m.requestTurnStop).toHaveBeenCalledWith(
            'u1',
            expect.any(Number)
        );
    });

    it('비회원은 쿠키 주체로 중지를 남긴다', async () => {
        m.guestId.mockResolvedValue('g1');
        const res = await POST(post());
        expect(res.status).toBe(204);
        expect(m.requestTurnStop).toHaveBeenCalledWith(
            guestSubject('g1'),
            expect.any(Number)
        );
    });

    it('쿠키도 세션도 없으면 401, 다른 출처나 봇은 403 — 어느 쪽도 중지를 남기지 않는다', async () => {
        expect((await POST(post())).status).toBe(401);
        expect((await POST(post('https://evil.example'))).status).toBe(403);
        m.isBot.mockReturnValue(true);
        expect((await POST(post())).status).toBe(403);
        expect(m.requestTurnStop).not.toHaveBeenCalled();
    });
});
