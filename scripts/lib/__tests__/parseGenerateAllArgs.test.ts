import { describe, expect, it } from 'vitest';
import {
    DEFAULT_REVIEW_DIR,
    parseGenerateAllArgs,
} from '../parseGenerateAllArgs';

const KEYS = ['cpi', 'fomc', 'vix'];

describe('parseGenerateAllArgs', () => {
    it('인자가 없으면 전체 주제와 기본 검토 디렉터리다', () => {
        expect(parseGenerateAllArgs([], KEYS)).toEqual({
            only: undefined,
            reviewDir: DEFAULT_REVIEW_DIR,
            dryRun: false,
            skipPost: false,
        });
    });

    it('--only는 쉼표로 나눈 키 집합이다', () => {
        expect(parseGenerateAllArgs(['--only', 'cpi,vix'], KEYS).only).toEqual(
            new Set(['cpi', 'vix'])
        );
    });

    it('--review-dir로 디렉터리를 바꾼다', () => {
        expect(
            parseGenerateAllArgs(['--review-dir', 'out'], KEYS).reviewDir
        ).toBe('out');
    });

    it('--dry-run·--skip-post는 값 없는 스위치다', () => {
        expect(parseGenerateAllArgs(['--dry-run'], KEYS)).toMatchObject({
            dryRun: true,
            skipPost: false,
        });
        expect(parseGenerateAllArgs(['--skip-post'], KEYS)).toMatchObject({
            dryRun: false,
            skipPost: true,
        });
    });

    it('모르는 키·모르는 인자·값 없는 플래그는 던진다', () => {
        expect(() => parseGenerateAllArgs(['--only', 'nope'], KEYS)).toThrow(
            'unknown topic key: nope'
        );
        expect(() => parseGenerateAllArgs(['--wat'], KEYS)).toThrow(
            'unknown argument: --wat'
        );
        expect(() => parseGenerateAllArgs(['--only'], KEYS)).toThrow(
            '--only needs a value'
        );
        expect(() =>
            parseGenerateAllArgs(['--review-dir', '--only'], KEYS)
        ).toThrow('--review-dir needs a value');
    });
});
