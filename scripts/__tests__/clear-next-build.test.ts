import { execFileSync } from 'node:child_process';
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { clearNextBuild, keepCacheFromEnv } from '../clear-next-build.mjs';

const SCRIPT = path.resolve(__dirname, '../clear-next-build.mjs');
/** node 하위 프로세스를 띄운다. */
const SPAWN_TEST_TIMEOUT_MS = 30_000;

let root: string;

beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'clear-next-'));
    for (const dir of [
        '.next/cache/turbopack',
        '.next/cache/fetch-cache',
        '.next/cache/images',
        '.next/server',
        '.next/static',
    ])
        mkdirSync(path.join(root, dir), { recursive: true });
    writeFileSync(path.join(root, '.next/BUILD_ID'), 'x');
});

afterEach(() => {
    rmSync(root, { recursive: true, force: true });
});

describe('clearNextBuild', () => {
    it('기본은 .next 전체를 지운다', () => {
        clearNextBuild({ root });
        expect(existsSync(path.join(root, '.next'))).toBe(false);
    });

    it('keepCache면 Turbopack 컴파일 캐시만 남기고 데이터·이미지 캐시와 산출물을 지운다', () => {
        clearNextBuild({ root, keepCache: true });
        expect(existsSync(path.join(root, '.next/cache/turbopack'))).toBe(true);
        for (const gone of [
            '.next/cache/fetch-cache',
            '.next/cache/images',
            '.next/server',
            '.next/static',
            '.next/BUILD_ID',
        ])
            expect(existsSync(path.join(root, gone))).toBe(false);
    });

    it('.next가 없어도 실패하지 않는다', () => {
        rmSync(path.join(root, '.next'), { recursive: true });
        expect(() => clearNextBuild({ root, keepCache: true })).not.toThrow();
        expect(() => clearNextBuild({ root })).not.toThrow();
    });
});

describe('keepCacheFromEnv', () => {
    it('값이 정확히 1일 때만 남긴다', () => {
        expect(keepCacheFromEnv({ SIGLENS_KEEP_NEXT_CACHE: '1' })).toBe(true);
        expect(keepCacheFromEnv({ SIGLENS_KEEP_NEXT_CACHE: 'true' })).toBe(
            false
        );
        expect(keepCacheFromEnv({})).toBe(false);
    });
});

describe('CLI', () => {
    const run = (env: Record<string, string>): void => {
        execFileSync(process.execPath, [SCRIPT], {
            cwd: root,
            env: { ...process.env, SIGLENS_KEEP_NEXT_CACHE: '', ...env },
        });
    };

    it(
        'SIGLENS_KEEP_NEXT_CACHE=1이면 Turbopack 캐시를 남기고, 아니면 .next를 통째로 지운다',
        { timeout: SPAWN_TEST_TIMEOUT_MS },
        () => {
            run({ SIGLENS_KEEP_NEXT_CACHE: '1' });
            expect(existsSync(path.join(root, '.next/cache/turbopack'))).toBe(
                true
            );
            expect(existsSync(path.join(root, '.next/cache/fetch-cache'))).toBe(
                false
            );
            expect(existsSync(path.join(root, '.next/server'))).toBe(false);
            run({});
            expect(existsSync(path.join(root, '.next'))).toBe(false);
        }
    );
});
