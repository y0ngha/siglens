import { describe, expect, it } from 'vitest';
import { classifyToolResult } from '@/app/api/ai/chat/stream/_lib/toolOutcome';

const json = (value: unknown): string => JSON.stringify(value);

describe('classifyToolResult', () => {
    it('맨 위 found:false는 empty, reason을 함께 싣는다', () => {
        expect(
            classifyToolResult(json({ found: false, reason: 'unavailable' }))
        ).toEqual({ outcome: 'empty', reason: 'unavailable' });
    });

    it('reason 없는 found:false는 outcome만', () => {
        expect(classifyToolResult(json({ found: false }))).toEqual({
            outcome: 'empty',
        });
    });

    it.each(['results', 'items', 'articles', 'hits'])(
        '맨 위 %s가 빈 목록이면 empty(no_results)',
        key => {
            expect(
                classifyToolResult(json({ asOf: 'x', [key]: [] }))
            ).toEqual({ outcome: 'empty', reason: 'no_results' });
        }
    );

    it('목록이 차 있으면 표시하지 않는다', () => {
        expect(classifyToolResult(json({ results: [{ title: 'a' }] }))).toBe(
            null
        );
    });

    it('found:true면 빈 목록이 있어도 표시하지 않는다', () => {
        expect(classifyToolResult(json({ found: true, articles: [] }))).toBe(
            null
        );
    });

    it('여러 종목 중 하나가 found:false면 partial', () => {
        expect(
            classifyToolResult(
                json({
                    quotes: [
                        { symbol: 'AAPL', price: 1 },
                        { symbol: 'ZZZZ', found: false, reason: 'not_found' },
                    ],
                })
            )
        ).toEqual({ outcome: 'partial', reason: 'not_found' });
    });

    it('error 문자열을 돌려준 결과는 error_result', () => {
        expect(
            classifyToolResult(json({ error: 'invalid_args', issues: [] }))
        ).toEqual({ outcome: 'error_result', reason: 'invalid_args' });
    });

    it('정상 결과·JSON이 아닌 결과·객체가 아닌 JSON은 null', () => {
        expect(classifyToolResult(json({ price: 1, change: -2 }))).toBe(null);
        expect(classifyToolResult('not json')).toBe(null);
        expect(classifyToolResult(json([1, 2]))).toBe(null);
    });

    it('너무 깊이 묻힌 found:false는 보지 않는다', () => {
        const deep = { a: { b: { c: { d: { e: { found: false } } } } } };
        expect(classifyToolResult(json(deep))).toBe(null);
    });
});
