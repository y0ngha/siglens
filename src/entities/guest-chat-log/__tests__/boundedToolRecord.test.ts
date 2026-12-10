import { describe, expect, it } from 'vitest';
import {
    clipToolArgs,
    clipToolCall,
    clipToolSummary,
    TOOL_ARG_MAX_KEYS,
    TOOL_ARG_VALUE_MAX_CHARS,
    TOOL_NAME_MAX_CHARS,
    TOOL_SUMMARY_MAX_CHARS,
} from '../lib/boundedToolRecord';

describe('clipToolArgs', () => {
    it('짧은 문자열·숫자·불린은 그대로 둔다', () => {
        expect(
            clipToolArgs({ symbol: 'AAPL', limit: 5, adjusted: true })
        ).toEqual({ symbol: 'AAPL', limit: 5, adjusted: true });
    });

    it('긴 문자열은 값 상한에서 자른다', () => {
        const out = clipToolArgs({ query: 'x'.repeat(5_000) });
        expect(String(out.query)).toHaveLength(TOOL_ARG_VALUE_MAX_CHARS);
    });

    it('중첩 값은 JSON 문자열로 펴서 자른다(구조를 통째로 싣지 않는다)', () => {
        const out = clipToolArgs({
            symbols: Array.from({ length: 500 }, (_, i) => `SYM${i}`),
        });
        expect(typeof out.symbols).toBe('string');
        expect(String(out.symbols).length).toBeLessThanOrEqual(
            TOOL_ARG_VALUE_MAX_CHARS
        );
    });

    it('키 수와 키 길이를 막는다', () => {
        const args = Object.fromEntries(
            Array.from({ length: 100 }, (_, i) => [`${'k'.repeat(200)}${i}`, i])
        );
        const out = clipToolArgs(args);
        expect(Object.keys(out).length).toBeLessThanOrEqual(TOOL_ARG_MAX_KEYS);
        Object.keys(out).forEach(key =>
            expect(key.length).toBeLessThanOrEqual(TOOL_NAME_MAX_CHARS)
        );
    });

    it('null·undefined는 null로 둔다', () => {
        expect(clipToolArgs({ a: null, b: undefined })).toEqual({
            a: null,
            b: null,
        });
    });

    it('어떤 입력이어도 직렬화 크기가 상한 안이다', () => {
        const out = clipToolArgs(
            Object.fromEntries(
                Array.from({ length: 50 }, (_, i) => [
                    `k${i}`,
                    'y'.repeat(10_000),
                ])
            )
        );
        expect(JSON.stringify(out).length).toBeLessThanOrEqual(
            TOOL_ARG_MAX_KEYS *
                (TOOL_ARG_VALUE_MAX_CHARS + TOOL_NAME_MAX_CHARS + 8)
        );
    });
});

describe('clipToolCall', () => {
    it('이름도 자른다', () => {
        expect(
            clipToolCall({ name: 'n'.repeat(500), args: {} }).name
        ).toHaveLength(TOOL_NAME_MAX_CHARS);
    });
});

describe('clipToolSummary', () => {
    it('결과 원문 크기가 와도 요약 상한에서 자른다', () => {
        const out = clipToolSummary('get_quote', {
            status: 'ok',
            ms: 12.6,
            summary: 'z'.repeat(100_000),
        });
        expect(out.summary).toHaveLength(TOOL_SUMMARY_MAX_CHARS);
        expect(out.ms).toBe(13);
        expect(out.status).toBe('ok');
    });

    it('tool_end를 받지 못한 호출은 unknown과 빈 요약이다', () => {
        expect(clipToolSummary('get_quote', undefined)).toEqual({
            name: 'get_quote',
            status: 'unknown',
            ms: null,
            summary: '',
        });
    });

    it('음수 시간은 0으로 둔다', () => {
        expect(
            clipToolSummary('t', { status: 'error', ms: -5, summary: '' }).ms
        ).toBe(0);
    });
});
