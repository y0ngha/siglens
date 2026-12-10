import { describe, expect, it } from 'vitest';
import { TOOL_SUMMARY_MAX_CHARS } from '../lib/boundedToolRecord';
import {
    buildGuestChatTurns,
    GUEST_CHAT_CONTENT_MAX_CHARS,
} from '../lib/buildGuestChatTurns';

const CTX = { question: '애플 어때?', locale: 'ko' as const, model: 'm-1' };

describe('buildGuestChatTurns', () => {
    it('도구 없는 성공 턴: 질문 행과 답 행', () => {
        const rows = buildGuestChatTurns(CTX, {
            kind: 'answered',
            answer: '괜찮아요',
            intermediate: [],
            toolEnds: [],
            usage: { steps: 1 },
        });

        expect(rows.map(r => [r.role, r.content, r.status])).toEqual([
            ['user', '애플 어때?', 'complete'],
            ['assistant', '괜찮아요', 'complete'],
        ]);
        expect(rows[0]).toMatchObject({ model: null, usage: null });
        expect(rows[1]).toMatchObject({
            model: 'm-1',
            usage: { steps: 1 },
            locale: 'ko',
        });
    });

    it('도구 턴: 호출은 이름과 인자, 결과는 tool_end 요약만 담고 원문 content는 비운다', () => {
        const raw = JSON.stringify({
            secret: 'RAW-PAYLOAD',
            bars: 'x'.repeat(4_000),
        });
        const rows = buildGuestChatTurns(CTX, {
            kind: 'answered',
            answer: '답',
            intermediate: [
                {
                    role: 'assistant',
                    toolCalls: [
                        { name: 'get_quote', args: { symbol: 'AAPL' } },
                    ],
                },
                {
                    role: 'tool',
                    toolCallId: 't1',
                    toolName: 'get_quote',
                },
            ].map(m => ({ ...m, content: raw })),
            toolEnds: [
                { id: 't1', status: 'ok', ms: 30, summary: 'AAPL 190.1' },
            ],
            usage: {},
        });

        expect(rows.map(r => r.role)).toEqual([
            'user',
            'assistant',
            'tool',
            'assistant',
        ]);
        expect(rows[1]).toMatchObject({
            content: '',
            toolCalls: [{ name: 'get_quote', args: { symbol: 'AAPL' } }],
        });
        expect(rows[2]).toMatchObject({
            content: '',
            toolResultSummary: {
                name: 'get_quote',
                status: 'ok',
                ms: 30,
                summary: 'AAPL 190.1',
            },
        });
        expect(JSON.stringify(rows)).not.toContain('RAW-PAYLOAD');
    });

    it('요약은 크기 상한을 넘지 않는다', () => {
        const rows = buildGuestChatTurns(CTX, {
            kind: 'answered',
            answer: '답',
            intermediate: [
                { role: 'tool', content: '', toolCallId: 't1', toolName: 'x' },
            ],
            toolEnds: [
                {
                    id: 't1',
                    status: 'error',
                    ms: 1,
                    summary: 'e'.repeat(50_000),
                },
            ],
            usage: {},
        });
        expect(rows[1]?.toolResultSummary?.summary).toHaveLength(
            TOOL_SUMMARY_MAX_CHARS
        );
        expect(rows[1]?.toolResultSummary?.status).toBe('error');
    });

    it('tool_end가 없는 도구 행은 unknown으로 남는다', () => {
        const rows = buildGuestChatTurns(CTX, {
            kind: 'answered',
            answer: '답',
            intermediate: [
                { role: 'tool', content: '', toolCallId: 'zz', toolName: 'x' },
            ],
            toolEnds: [],
            usage: {},
        });
        expect(rows[1]?.toolResultSummary?.status).toBe('unknown');
    });

    it('질문·답 본문은 상한에서 자른다', () => {
        const rows = buildGuestChatTurns(
            { ...CTX, question: 'q'.repeat(100_000) },
            {
                kind: 'answered',
                answer: 'a'.repeat(100_000),
                intermediate: [],
                toolEnds: [],
                usage: {},
            }
        );
        expect(rows[0]?.content).toHaveLength(GUEST_CHAT_CONTENT_MAX_CHARS);
        expect(rows[2 - 1]?.content).toHaveLength(GUEST_CHAT_CONTENT_MAX_CHARS);
    });

    it('user·assistant·tool이 아닌 중간 메시지는 버린다', () => {
        const rows = buildGuestChatTurns(CTX, {
            kind: 'answered',
            answer: '답',
            intermediate: [{ role: 'system', content: 'hidden' }],
            toolEnds: [],
            usage: {},
        });
        expect(rows).toHaveLength(2);
    });

    it('실패 턴: 질문과 부분 글, 상태, 사유(usage.error)', () => {
        const rows = buildGuestChatTurns(CTX, {
            kind: 'failed',
            partialText: '절반',
            status: 'aborted',
            errorCode: 'aborted',
        });
        expect(rows[1]).toMatchObject({
            role: 'assistant',
            content: '절반',
            status: 'aborted',
            usage: { error: 'aborted' },
            model: 'm-1',
        });
    });

    it('이미지가 있던 질문이어도 행에는 글만 있다(이미지 필드가 없다)', () => {
        const rows = buildGuestChatTurns(CTX, {
            kind: 'failed',
            partialText: '',
            status: 'error',
            errorCode: 'turn_limit',
        });
        rows.forEach(row =>
            expect(Object.keys(row).toSorted()).toEqual(
                [
                    'content',
                    'locale',
                    'model',
                    'role',
                    'status',
                    'toolCalls',
                    'toolResultSummary',
                    'usage',
                ].toSorted()
            )
        );
    });
});
