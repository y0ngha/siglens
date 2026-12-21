const m = vi.hoisted(() => ({
    user: null as { id: string } | null,
    conversation: null as { id: string; messages: unknown[] } | null,
    redirect: vi.fn((url: string) => {
        throw new Error(`NEXT_REDIRECT:${url}`);
    }),
    notFound: vi.fn(() => {
        throw new Error('NEXT_NOT_FOUND');
    }),
}));
vi.mock('next/navigation', () => ({
    redirect: m.redirect,
    notFound: m.notFound,
}));
vi.mock('@/entities/auth/server/getCurrentUser', () => ({
    getCurrentUser: async () => m.user,
}));
vi.mock('@/entities/chat-conversation/actions/getConversationAction', () => ({
    getConversationAction: async () => m.conversation,
}));
vi.mock('@/entities/chat-conversation/actions/listConversationsAction', () => ({
    listConversationsAction: async () => [],
}));
vi.mock('@/app/ai/[locale]/_lib/handoffRedirect', () => ({
    maybeHandoffRedirect: vi.fn(async () => undefined),
}));
vi.mock('@/shared/lib/seo', () => ({ SITE_URL: 'https://siglens.io' }));
vi.mock('@/widgets/agent-chat/ChatShell', () => ({ ChatShell: () => null }));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import ConversationPage from '@/app/ai/[locale]/c/[id]/page';

const ID = 'c-guest-1';

function open(locale: string) {
    return ConversationPage({
        params: Promise.resolve({ locale, id: ID }),
        searchParams: Promise.resolve({}),
    });
}

describe('ai 대화 주소(/c/[id])', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        m.user = null;
        m.conversation = null;
    });

    it.each([
        ['ko', '/'],
        ['en', '/en'],
    ])(
        '비회원(%s)은 없는 페이지 대신 그 로케일의 첫 화면(%s)으로 보낸다',
        async (locale, home) => {
            await expect(open(locale)).rejects.toThrow(`NEXT_REDIRECT:${home}`);
            expect(m.redirect).toHaveBeenCalledWith(home);
            expect(m.notFound).not.toHaveBeenCalled();
        }
    );

    it('회원의 없는 대화는 첫 화면으로 보내지 않고 없는 페이지다', async () => {
        m.user = { id: 'u1' };
        await expect(open('ko')).rejects.toThrow('NEXT_NOT_FOUND');
        expect(m.redirect).not.toHaveBeenCalled();
    });

    it('회원의 대화는 그 대화를 연다', async () => {
        m.user = { id: 'u1' };
        m.conversation = { id: ID, messages: [] };
        const element = await open('ko');
        expect(element.props).toMatchObject({
            conversationId: ID,
            signedIn: true,
            currentPath: `/c/${ID}`,
        });
    });
});
