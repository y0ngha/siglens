import { describe, expect, it } from 'vitest';
import { classifyToolResult } from '@/app/api/ai/chat/stream/_lib/toolOutcome';

const json = (value: unknown): string => JSON.stringify(value);

describe('classifyToolResult', () => {
    it('맨 위 found:false는 empty, reason을 함께 싣는다', () => {
        const content = json({ found: false, reason: 'unavailable' });
        const expected = { outcome: 'empty', reason: 'unavailable' };
        expect(classifyToolResult(content)).toEqual(expected);
    });

    it('reason 없는 found:false는 outcome만', () => {
        const content = json({ found: false });
        expect(classifyToolResult(content)).toEqual({ outcome: 'empty' });
    });

    it('빈 문자열이나 문자열이 아닌 reason은 싣지 않는다', () => {
        const blank = json({ found: false, reason: '' });
        const numeric = json({ found: false, reason: 5 });
        expect(classifyToolResult(blank)).toEqual({ outcome: 'empty' });
        expect(classifyToolResult(numeric)).toEqual({ outcome: 'empty' });
    });

    it.each(['results', 'items', 'articles', 'hits'])(
        '맨 위 %s가 빈 목록이면 empty(no_results)',
        key => {
            const content = json({ asOf: 'x', [key]: [] });
            const expected = { outcome: 'empty', reason: 'no_results' };
            expect(classifyToolResult(content)).toEqual(expected);
        }
    );

    it('목록이 차 있으면 표시하지 않는다', () => {
        const content = json({ results: [{ title: 'a' }] });
        expect(classifyToolResult(content)).toBe(null);
    });

    it('found:true면 빈 목록이 있어도 표시하지 않는다', () => {
        const content = json({ found: true, articles: [] });
        expect(classifyToolResult(content)).toBe(null);
    });

    it('여러 종목 중 하나가 found:false면 partial', () => {
        const content = json({
            quotes: [
                { symbol: 'AAPL', price: 1 },
                { symbol: 'ZZZZ', found: false, reason: 'not_found' },
            ],
        });
        const expected = { outcome: 'partial', reason: 'not_found' };
        expect(classifyToolResult(content)).toEqual(expected);
    });

    it('reason 없이 중첩된 found:false는 partial만', () => {
        const content = json({ quotes: [{ symbol: 'ZZZZ', found: false }] });
        expect(classifyToolResult(content)).toEqual({ outcome: 'partial' });
    });

    it('error 문자열을 돌려준 결과는 error_result', () => {
        const content = json({ error: 'invalid_args', issues: [] });
        const expected = { outcome: 'error_result', reason: 'invalid_args' };
        expect(classifyToolResult(content)).toEqual(expected);
    });

    it('정상 결과·JSON이 아닌 결과·객체가 아닌 JSON은 null', () => {
        expect(classifyToolResult(json({ price: 1, change: -2 }))).toBe(null);
        expect(classifyToolResult('not json')).toBe(null);
        expect(classifyToolResult(json([1, 2]))).toBe(null);
        expect(classifyToolResult('null')).toBe(null);
    });

    it('4단계 안에 묻힌 found:false는 partial로 본다', () => {
        const content = json({ a: { b: { c: { found: false } } } });
        expect(classifyToolResult(content)).toEqual({ outcome: 'partial' });
    });

    it('너무 깊이 묻힌 found:false는 보지 않는다', () => {
        const deep = { a: { b: { c: { d: { e: { found: false } } } } } };
        expect(classifyToolResult(json(deep))).toBe(null);
    });
});
