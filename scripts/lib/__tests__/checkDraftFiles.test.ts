import { describe, expect, it } from 'vitest';
import { checkDraftFiles, readDumpedInput } from '../checkDraftFiles';
import type { DumpedInput } from '../claudeBatch';
import { GOOD_DRAFT, INPUT } from './claudeBatchFixtures';

const DUMPED: DumpedInput = {
    key: 'cpi',
    input: INPUT,
    truncatedSourceIds: [],
};

describe('readDumpedInput', () => {
    it('없으면 null, 올바르면 값, 모양이 틀리면 던진다', () => {
        expect(readDumpedInput(null)).toBeNull();
        expect(readDumpedInput(JSON.stringify(DUMPED))).toEqual(DUMPED);
        expect(() => readDumpedInput('{"key":"x"}')).toThrow(
            'unexpected shape'
        );
    });
});

describe('checkDraftFiles', () => {
    const drafts: Record<string, string> = {
        cpi: JSON.stringify(GOOD_DRAFT),
        bad: JSON.stringify({
            ...GOOD_DRAFT,
            sections: [
                {
                    ...GOOD_DRAFT.sections[0],
                    body: '전년 대비 3.7퍼센트 올랐다고 밝혔어요.',
                },
                GOOD_DRAFT.sections[1],
            ],
        }),
        garbage: 'not json',
        noinput: JSON.stringify(GOOD_DRAFT),
    };
    const deps = {
        readDraft: (key: string) => drafts[key] ?? null,
        readInput: (key: string) => (key === 'noinput' ? null : DUMPED),
    };

    it('통과만 있으면 ok이고 초안 없는 주제는 건너뛴다', () => {
        const report = checkDraftFiles(['cpi', 'fomc'], deps);
        expect(report.ok).toBe(true);
        expect(report.lines).toEqual([
            'PASS    cpi (0 blocking, 0 soft)',
            'SKIP    fomc (no draft)',
        ]);
        expect(report.summary).toBe('pass 1, blocked 0, broken 0, no draft 1');
    });

    it('막는 이슈가 있으면 이슈 줄과 함께 ok가 아니다', () => {
        const report = checkDraftFiles(['bad'], deps);
        expect(report.ok).toBe(false);
        expect(report.lines[0]).toMatch(/^BLOCKED bad \(\d+ blocking/);
        expect(
            report.lines.some(line => line.includes('ungrounded_number'))
        ).toBe(true);
        expect(report.summary).toContain('blocked 1');
    });

    it('깨진 초안과 덤프 없는 주제는 BROKEN이고 ok가 아니다', () => {
        const report = checkDraftFiles(['garbage', 'noinput'], deps);
        expect(report.ok).toBe(false);
        expect(report.lines).toEqual([
            'BROKEN  garbage (draft is not valid JSON)',
            'BROKEN  noinput (no dumped input; run dumpSources)',
        ]);
        expect(report.summary).toContain('broken 2');
    });

    it('덤프 파일 읽기가 던지면 BROKEN이다', () => {
        const report = checkDraftFiles(['cpi'], {
            ...deps,
            readInput: () => {
                throw new Error('boom');
            },
        });
        expect(report.lines).toEqual(['BROKEN  cpi (input: boom)']);
        expect(report.ok).toBe(false);
    });
});
