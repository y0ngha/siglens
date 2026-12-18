import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { unzipEntries } from '../unzipEntries';
import { UnzipSingleError } from '../unzipSingle';

const decode = (data: Uint8Array): string => new TextDecoder().decode(data);

describe('unzipEntries', () => {
    it('파일을 모두 풀고 디렉터리 엔트리는 뺀다', () => {
        const zip = zipSync({
            '20261211800123.xml': strToU8('<DOC>본문</DOC>'),
            'attach/': new Uint8Array(),
            'attach/note.htm': strToU8('<html>첨부</html>'),
        });

        const entries = unzipEntries(zip, {
            maxBytesPerEntry: 1_000,
            maxEntries: 5,
        });

        expect(entries.map(entry => entry.name)).toEqual([
            '20261211800123.xml',
            'attach/note.htm',
        ]);
        expect(decode(entries[0].data)).toBe('<DOC>본문</DOC>');
    });

    it('pick이 거짓인 엔트리는 풀지 않고 수에도 세지 않는다', () => {
        const zip = zipSync({
            'a.xml': strToU8('<A/>'),
            'b.jpg': strToU8('binary'),
            'c.jpg': strToU8('binary'),
        });

        const entries = unzipEntries(zip, {
            maxBytesPerEntry: 1_000,
            maxEntries: 1,
            pick: name => name.endsWith('.xml'),
        });

        expect(entries.map(entry => entry.name)).toEqual(['a.xml']);
    });

    it('파일 수가 상한을 넘으면 풀기 전에 던진다', () => {
        const zip = zipSync({
            'a.xml': strToU8('<A/>'),
            'b.xml': strToU8('<B/>'),
        });

        expect(() =>
            unzipEntries(zip, { maxBytesPerEntry: 1_000, maxEntries: 1 })
        ).toThrow(new UnzipSingleError('zip has more than 1 files'));
    });

    it('엔트리 하나가 크기 상한을 넘으면 던진다', () => {
        const zip = zipSync({ 'a.xml': strToU8('x'.repeat(50)) });

        expect(() =>
            unzipEntries(zip, { maxBytesPerEntry: 10, maxEntries: 5 })
        ).toThrow(
            new UnzipSingleError('zip entry a.xml is 50 bytes (limit 10)')
        );
    });
});
