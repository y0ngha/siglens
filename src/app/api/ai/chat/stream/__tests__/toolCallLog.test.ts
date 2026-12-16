import type { AgentMessage } from '@y0ngha/siglens-core';
import { describe, expect, it } from 'vitest';
import {
    countOutcome,
    describeToolCalls,
    type LoggedToolCall,
    type ToolTiming,
} from '@/app/api/ai/chat/stream/_lib/toolCallLog';

const NOT_FOUND = JSON.stringify({ found: false, reason: 'not_found' });

const timing = (id: string, status = 'ok'): ToolTiming => ({
    id,
    name: 'get_news',
    ms: 10,
    status,
});

const toolRow = (toolCallId: string | undefined): AgentMessage => ({
    role: 'tool',
    toolCallId,
    toolName: 'get_news',
    content: NOT_FOUND,
});

describe('describeToolCalls', () => {
    describe('결과 원문을 찾은 정상 호출이면', () => {
        it('빈 결과 표시를 붙이고 호출 id는 싣지 않는다', () => {
            const calls = describeToolCalls([timing('t1')], [toolRow('t1')]);
            expect(calls).toEqual([
                {
                    name: 'get_news',
                    ms: 10,
                    status: 'ok',
                    outcome: 'empty',
                    reason: 'not_found',
                },
            ]);
        });
    });

    describe('표시를 붙이지 않는 경우', () => {
        it('던진 호출은 결과가 있어도 분류하지 않는다', () => {
            const calls = describeToolCalls(
                [timing('t1', 'error')],
                [toolRow('t1')]
            );
            expect(calls).toEqual([
                { name: 'get_news', ms: 10, status: 'error' },
            ]);
        });

        it('같은 id의 도구 결과가 없으면 시간·상태만 싣는다', () => {
            const calls = describeToolCalls([timing('t1')], [toolRow('t2')]);
            expect(calls).toEqual([{ name: 'get_news', ms: 10, status: 'ok' }]);
        });

        it('toolCallId가 없는 도구 결과는 짝을 짓지 않는다', () => {
            const calls = describeToolCalls(
                [timing('t1')],
                [toolRow(undefined)]
            );
            expect(calls).toEqual([{ name: 'get_news', ms: 10, status: 'ok' }]);
        });
    });
});

describe('countOutcome', () => {
    describe('outcome별로 셀 때', () => {
        it('empty와 partial을 따로 센다', () => {
            const calls: LoggedToolCall[] = [
                { name: 'a', ms: 1, status: 'ok', outcome: 'empty' },
                { name: 'b', ms: 1, status: 'ok', outcome: 'partial' },
                { name: 'c', ms: 1, status: 'ok' },
            ];
            expect(countOutcome(calls, 'empty')).toBe(1);
            expect(countOutcome(calls, 'partial')).toBe(1);
            expect(countOutcome(calls, 'error_result')).toBe(0);
        });
    });
});
