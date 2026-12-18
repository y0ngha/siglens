import { describe, expect, it } from 'vitest';
import type { ChatMessageView } from '@/entities/chat-conversation/model';
import {
    guestRestorePlan,
    isResumeSettled,
    latestSavedAt,
    memberResumeSince,
} from '@/features/agent-chat/lib/agentResume';
import { AGENT_RESUME_WAIT_MS } from '@/shared/config/guestChatResume';

const NOW = Date.parse('2026-12-20T03:00:00.000Z');

const view = (
    seq: number,
    role: ChatMessageView['role'],
    content: string,
    at = NOW
): ChatMessageView => ({
    id: `m${seq}`,
    seq,
    role,
    content,
    toolCalls: null,
    toolName: null,
    status: 'complete',
    createdAt: new Date(at).toISOString(),
});

describe('isResumeSettled', () => {
    it('마지막 행이 기준 시각 뒤에 저장된 답일 때만 끝난 것이다', () => {
        const baseline = NOW - 30_000;
        expect(
            isResumeSettled(
                [
                    view(1, 'user', 'a', NOW - 1_000),
                    view(2, 'assistant', 'b', NOW),
                ],
                baseline
            )
        ).toBe(true);
        // 이 턴의 답이 아직 없다(회원은 질문이 먼저 저장된다).
        expect(
            isResumeSettled([view(1, 'user', 'a', NOW - 40_000)], baseline)
        ).toBe(false);
    });

    it('비회원 재생성: 앞 답이 마지막 행이어도 기준 전에 저장됐으면 끝나지 않았다', () => {
        const baseline = NOW - 30_000;
        const before = [
            view(0, 'user', 'q', NOW - 120_000),
            view(1, 'assistant', 'old', NOW - 120_000),
        ];
        expect(isResumeSettled(before, baseline)).toBe(false);
        expect(
            isResumeSettled(
                [
                    ...before,
                    view(2, 'user', 'q', NOW),
                    view(3, 'assistant', 'new', NOW),
                ],
                baseline
            )
        ).toBe(true);
    });
});

describe('latestSavedAt', () => {
    it('가장 늦은 저장 시각, 비면 0', () => {
        expect(
            latestSavedAt([
                view(0, 'user', 'a', NOW - 5),
                view(1, 'assistant', 'b', NOW),
            ])
        ).toBe(NOW);
        expect(latestSavedAt([])).toBe(0);
    });
});

describe('memberResumeSince', () => {
    it('마지막이 기다릴 시간 안의 질문일 때만 그 시각을 준다', () => {
        const at = NOW - 60_000;
        expect(memberResumeSince([view(1, 'user', 'q', at)], NOW)).toBe(at);
        expect(
            memberResumeSince(
                [view(1, 'user', 'q', NOW - AGENT_RESUME_WAIT_MS)],
                NOW
            )
        ).toBeNull();
        expect(
            memberResumeSince(
                [view(1, 'user', 'q'), view(2, 'assistant', 'a')],
                NOW
            )
        ).toBeNull();
        expect(memberResumeSince([], NOW)).toBeNull();
    });
});

describe('guestRestorePlan', () => {
    const entry = { key: 'k'.repeat(22), updatedAt: NOW };

    it('기다리는 질문이 없으면 저장된 대화만 다시 그린다', () => {
        expect(guestRestorePlan([view(0, 'user', 'q')], entry, NOW)).toEqual({
            views: [view(0, 'user', 'q')],
            waiting: null,
            clearPending: false,
        });
        expect(guestRestorePlan([], entry, NOW)).toBeNull();
    });

    it('기다리던 질문이 아직 저장되지 않았고 시간 안이면 기다린다', () => {
        const pending = { question: '새 질문', since: NOW - 30_000 };
        expect(
            guestRestorePlan(
                [view(0, 'user', '앞 질문', NOW - 600_000)],
                { ...entry, pending },
                NOW
            )
        ).toMatchObject({ waiting: pending, clearPending: false });
        // 첫 질문이라 저장본이 비어 있어도 기다린다.
        expect(guestRestorePlan([], { ...entry, pending }, NOW)).toMatchObject({
            views: [],
            waiting: pending,
        });
    });

    it('같은 질문이 보낸 뒤에 저장됐으면 답도 저장된 것이라 기다리지 않고 대기 질문을 지운다', () => {
        const pending = { question: '새 질문', since: NOW - 30_000 };
        expect(
            guestRestorePlan(
                [
                    view(0, 'user', '새 질문', NOW - 10_000),
                    view(1, 'assistant', '답', NOW - 10_000),
                ],
                { ...entry, pending },
                NOW
            )
        ).toMatchObject({ waiting: null, clearPending: true });
    });

    it('같은 질문을 예전에 했거나 같은 글의 답이 있어도, 보낸 뒤 저장된 질문이 아니면 기다린다', () => {
        const pending = { question: '흐름 분석해줘', since: NOW - 30_000 };
        expect(
            guestRestorePlan(
                [
                    view(0, 'user', '흐름 분석해줘', NOW - 3_600_000),
                    view(1, 'assistant', '흐름 분석해줘', NOW - 10_000),
                ],
                { ...entry, pending },
                NOW
            )
        ).toMatchObject({ waiting: pending, clearPending: false });
    });

    it('기다릴 시간이 지난 질문은 버린다', () => {
        const pending = {
            question: 'q',
            since: NOW - AGENT_RESUME_WAIT_MS - 1,
        };
        expect(guestRestorePlan([], { ...entry, pending }, NOW)).toBeNull();
        expect(
            guestRestorePlan(
                [view(0, 'user', 'old')],
                { ...entry, pending },
                NOW
            )
        ).toMatchObject({ waiting: null, clearPending: true });
    });
});
