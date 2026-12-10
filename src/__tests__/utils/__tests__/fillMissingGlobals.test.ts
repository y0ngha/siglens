import { describe, expect, it } from 'vitest';
import { fillMissingGlobals } from '../fillMissingGlobals';

describe('fillMissingGlobals', () => {
    it('없는 이름만 채우고 이미 있는 값은 그대로 둔다', () => {
        const existing = (): string => 'existing';
        const target: Record<string, unknown> = { ReadableStream: existing };
        const added = fillMissingGlobals(target, {
            ReadableStream: () => 'node',
            TextDecoderStream: 'node-tds',
        });
        expect(added).toEqual(['TextDecoderStream']);
        expect(target.ReadableStream).toBe(existing);
        expect(target.TextDecoderStream).toBe('node-tds');
    });

    it('ESM 네임스페이스의 default 키는 전역으로 만들지 않는다', async () => {
        const webStreams = await import('node:stream/web');
        const target: Record<string, unknown> = {};
        const added = fillMissingGlobals(target, webStreams);
        expect(added).not.toContain('default');
        expect(added).toContain('TextDecoderStream');
        expect('default' in target).toBe(false);
    });

    it('채운 값은 테스트가 다시 바꾸거나 지울 수 있다', () => {
        const target: Record<string, unknown> = {};
        fillMissingGlobals(target, { A: 1 });
        expect(Object.getOwnPropertyDescriptor(target, 'A')).toMatchObject({
            writable: true,
            configurable: true,
        });
    });
});
