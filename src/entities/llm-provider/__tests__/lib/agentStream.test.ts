import {
    AGENT_NARRATION_HOLD_CHARS,
    accumulateToolCallDeltas,
    buildToolCalls,
    createToolCallAccumulator,
    holdNarration,
    mapStopReason,
    parseToolCallArgs,
    type PartialToolCall,
} from '@/entities/llm-provider/lib/agentStream';

describe('holdNarration', () => {
    it('보류가 풀린 스텝(null)은 delta를 그대로 내보낸다', () => {
        expect(holdNarration(null, 'abc')).toEqual({ held: null, emit: 'abc' });
    });

    it('한도 미만이면 내보내지 않고 누적한다', () => {
        expect(holdNarration('ab', 'cd')).toEqual({ held: 'abcd', emit: '' });
    });

    it('누적이 한도에 닿으면 전부 내보내고 보류를 푼다', () => {
        const held = 'a'.repeat(AGENT_NARRATION_HOLD_CHARS - 1);

        expect(holdNarration(held, 'b')).toEqual({
            held: null,
            emit: `${held}b`,
        });
    });
});

describe('mapStopReason', () => {
    it('tool_calls는 tool_use', () => {
        expect(mapStopReason('tool_calls', true)).toBe('tool_use');
    });

    it('stop은 도구 호출이 있으면 tool_use (Gemini 호환 엔드포인트)', () => {
        expect(mapStopReason('stop', true)).toBe('tool_use');
    });

    it('stop은 도구 호출이 없으면 end', () => {
        expect(mapStopReason('stop', false)).toBe('end');
    });

    it('length는 max_tokens', () => {
        expect(mapStopReason('length', false)).toBe('max_tokens');
    });

    it.each([null, undefined, 'content_filter'])('%s는 other', reason => {
        expect(mapStopReason(reason, false)).toBe('other');
    });
});

describe('parseToolCallArgs', () => {
    it('빈 문자열은 빈 객체', () => {
        expect(parseToolCallArgs('')).toEqual({});
    });

    it('JSON 객체를 읽는다', () => {
        expect(parseToolCallArgs('{"symbols":["AAPL"]}')).toEqual({
            symbols: ['AAPL'],
        });
    });

    it('깨진 JSON은 빈 객체', () => {
        expect(parseToolCallArgs('{"a":')).toEqual({});
    });

    it.each(['null', '3', '"s"'])('객체가 아닌 JSON(%s)은 빈 객체', raw => {
        expect(parseToolCallArgs(raw)).toEqual({});
    });
});

describe('accumulateToolCallDeltas', () => {
    it('인자 조각을 index별로 이어 붙이고 id·name은 한 번 받으면 유지한다', () => {
        const acc = createToolCallAccumulator();

        accumulateToolCallDeltas(acc, [
            { index: 0, id: 'c0', function: { name: 'get_quote' } },
        ]);
        accumulateToolCallDeltas(acc, [
            { index: 0, function: { arguments: '{"symb' } },
            { index: 1, id: 'c1', function: { name: 'x', arguments: '{}' } },
        ]);
        accumulateToolCallDeltas(acc, [
            { index: 0, function: { arguments: 'ols":[]}' } },
        ]);

        expect([...acc.calls.entries()]).toEqual([
            [0, { id: 'c0', name: 'get_quote', args: '{"symbols":[]}' }],
            [1, { id: 'c1', name: 'x', args: '{}' }],
        ]);
    });
});

describe('accumulateToolCallDeltas — index 없는 delta', () => {
    it('index 없이 id만 다른 병렬 호출을 별개 호출로 둔다(Gemini 실측: 합쳐져 인자가 {}가 되던 버그)', () => {
        const acc = createToolCallAccumulator();

        accumulateToolCallDeltas(acc, [
            {
                id: 'function-call-a',
                function: { name: 'get_quote', arguments: '{"symbol":"A"}' },
            },
        ]);
        accumulateToolCallDeltas(acc, [
            {
                id: 'function-call-b',
                function: { name: 'get_bars', arguments: '{"symbol":"B"}' },
            },
        ]);

        expect(buildToolCalls(acc.calls)).toEqual([
            { id: 'function-call-a', name: 'get_quote', args: { symbol: 'A' } },
            { id: 'function-call-b', name: 'get_bars', args: { symbol: 'B' } },
        ]);
    });

    it('같은 id가 다시 오면 같은 호출에 이어 붙인다', () => {
        const acc = createToolCallAccumulator();

        accumulateToolCallDeltas(acc, [
            { id: 'x', function: { name: 'n', arguments: '{"a":' } },
            { id: 'y', function: { name: 'm', arguments: '{}' } },
        ]);
        accumulateToolCallDeltas(acc, [
            { id: 'x', function: { arguments: '1}' } },
        ]);

        expect(buildToolCalls(acc.calls)).toEqual([
            { id: 'x', name: 'n', args: { a: 1 } },
            { id: 'y', name: 'm', args: {} },
        ]);
    });

    it('index도 id도 없는 조각은 직전에 조각을 받은 호출에 이어 붙인다', () => {
        const acc = createToolCallAccumulator();

        accumulateToolCallDeltas(acc, [
            { id: 'x', function: { name: 'n', arguments: '{"a":' } },
        ]);
        accumulateToolCallDeltas(acc, [{ function: { arguments: '1}' } }]);

        expect(buildToolCalls(acc.calls)).toEqual([
            { id: 'x', name: 'n', args: { a: 1 } },
        ]);
    });

    it('id가 있는 호출이 둘 뒤에 오는 익명 조각은 마지막(두 번째) 호출에 붙는다', () => {
        const acc = createToolCallAccumulator();

        accumulateToolCallDeltas(acc, [
            { id: 'a', function: { name: 'n', arguments: '{"a":1}' } },
            { id: 'b', function: { name: 'm', arguments: '{"b":' } },
        ]);
        accumulateToolCallDeltas(acc, [{ function: { arguments: '2}' } }]);

        expect(buildToolCalls(acc.calls)).toEqual([
            { id: 'a', name: 'n', args: { a: 1 } },
            { id: 'b', name: 'm', args: { b: 2 } },
        ]);
    });
});

describe('buildToolCalls', () => {
    it('index 순으로 정렬하고 인자를 파싱한다', () => {
        const partial = new Map<number, PartialToolCall>([
            [1, { id: 'b', name: 'n2', args: '{"k":1}' }],
            [0, { id: 'a', name: 'n1', args: '' }],
        ]);

        expect(buildToolCalls(partial)).toEqual([
            { id: 'a', name: 'n1', args: {} },
            { id: 'b', name: 'n2', args: { k: 1 } },
        ]);
    });

    it('id가 없는 호출에는 call_<index>를 부여한다', () => {
        const partial = new Map<number, PartialToolCall>([
            [2, { id: '', name: 'n', args: '{}' }],
        ]);

        expect(buildToolCalls(partial)).toEqual([
            { id: 'call_2', name: 'n', args: {} },
        ]);
    });
});
