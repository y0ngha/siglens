import type {
    MacroExplainerDraft,
    MacroExplainerInput,
} from '@y0ngha/siglens-core';
import { describe, expect, it } from 'vitest';
import {
    buildClaudeArticle,
    checkClaudeDraft,
    CLAUDE_BATCH_VERSION,
    CLAUDE_MODEL,
    parseClaudeBatchArgs,
    parseDraftJson,
    renderRulesMd,
    renderSourcesMd,
    truncatedIds,
} from '../claudeBatch';
import { GOOD_DRAFT, INPUT } from './claudeBatchFixtures';

const KEYS = ['cpi', 'fomc'];

describe('parseClaudeBatchArgs', () => {
    it('기본은 전체 주제, 쓰기, 기본 디렉터리다', () => {
        expect(parseClaudeBatchArgs([], KEYS)).toEqual({
            only: undefined,
            dryRun: false,
            dir: '.explainer-review/claude',
        });
    });

    it('--only·--dir·--dry-run을 읽는다', () => {
        expect(
            parseClaudeBatchArgs(
                ['--only', 'cpi', '--dir', 'out', '--dry-run'],
                KEYS
            )
        ).toEqual({ only: new Set(['cpi']), dryRun: true, dir: 'out' });
    });

    it('모르는 키·인자·값 없는 플래그는 던진다', () => {
        expect(() => parseClaudeBatchArgs(['--only', 'nope'], KEYS)).toThrow(
            'unknown topic key: nope'
        );
        expect(() => parseClaudeBatchArgs(['--wat'], KEYS)).toThrow(
            'unknown argument: --wat'
        );
        expect(() => parseClaudeBatchArgs(['--dir'], KEYS)).toThrow(
            '--dir needs a value'
        );
    });
});

describe('parseDraftJson', () => {
    it('올바른 모양은 그대로 돌려준다', () => {
        expect(parseDraftJson(JSON.stringify(GOOD_DRAFT))).toEqual(GOOD_DRAFT);
    });

    it.each([
        ['not json', 'draft is not valid JSON'],
        ['[]', 'draft.titleKo must be a string'],
        ['null', 'draft must be a JSON object'],
        [
            JSON.stringify({ ...GOOD_DRAFT, summaryKo: 1 }),
            'draft.summaryKo must be a string',
        ],
        [
            JSON.stringify({
                ...GOOD_DRAFT,
                sections: [{ heading: 'a', body: 'b' }],
            }),
            'draft.sections must be a list',
        ],
        [
            JSON.stringify({ ...GOOD_DRAFT, sourcesUsed: [1] }),
            'draft.sourcesUsed must be a list of strings',
        ],
    ])('깨진 입력 %#은 이유와 함께 던진다', (text, message) => {
        expect(() => parseDraftJson(text)).toThrow(message);
    });
});

describe('sourcesUsed 계산(checkClaudeDraft 경유)', () => {
    it('섹션이 인용한 문서만 입력 순서로 중복 없이 돌려준다', () => {
        const draft: MacroExplainerDraft = {
            ...GOOD_DRAFT,
            sections: [
                { heading: 'a', body: 'b', sourceIds: ['s2', 's1'] },
                { heading: 'c', body: 'd', sourceIds: ['s1', 'zz'] },
            ],
            sourcesUsed: ['zz'],
        };
        expect(checkClaudeDraft(draft, INPUT).draft.sourcesUsed).toEqual([
            's1',
            's2',
        ]);
    });
});

describe('checkClaudeDraft', () => {
    it('근거에 있는 말만 쓴 해요체 초안은 통과하고 sourcesUsed를 채운다', () => {
        const checked = checkClaudeDraft(GOOD_DRAFT, INPUT);
        expect(checked.blocking).toEqual([]);
        expect(checked.ok).toBe(true);
        expect(checked.draft.sourcesUsed).toEqual(['s1', 's2']);
    });

    it('근거에 없는 수치는 막는다', () => {
        const draft: MacroExplainerDraft = {
            ...GOOD_DRAFT,
            sections: [
                {
                    ...GOOD_DRAFT.sections[0],
                    body: '소비자물가지수는 전년 대비 3.7퍼센트 올랐다고 밝혔어요.',
                },
                GOOD_DRAFT.sections[1],
            ],
        };
        const checked = checkClaudeDraft(draft, INPUT);
        expect(checked.ok).toBe(false);
        expect(checked.blocking.map(issue => issue.kind)).toContain(
            'ungrounded_number'
        );
    });

    it('입력에 없는 문서 id를 인용하면 막는다', () => {
        const draft: MacroExplainerDraft = {
            ...GOOD_DRAFT,
            sections: [
                { ...GOOD_DRAFT.sections[0], sourceIds: ['s9'] },
                GOOD_DRAFT.sections[1],
            ],
        };
        const checked = checkClaudeDraft(draft, INPUT);
        expect(checked.ok).toBe(false);
        expect(checked.blocking.map(issue => issue.kind)).toContain(
            'unknown_source'
        );
    });

    it('특정 시점 문구는 용어 글에서 막는다', () => {
        const draft: MacroExplainerDraft = {
            ...GOOD_DRAFT,
            sections: [
                {
                    ...GOOD_DRAFT.sections[0],
                    body: '미국 노동통계국은 소비자물가지수를 2025-01-15에 발표했다고 밝혔어요.',
                },
                GOOD_DRAFT.sections[1],
            ],
        };
        expect(checkClaudeDraft(draft, INPUT).ok).toBe(false);
    });

    it('writing 종류는 soft로만 나뉜다', () => {
        const long = Array.from({ length: 7 }, () => '발표해요.').join(' ');
        const draft: MacroExplainerDraft = {
            ...GOOD_DRAFT,
            sections: [
                {
                    ...GOOD_DRAFT.sections[0],
                    body: `미국 노동통계국은 소비자물가지수를 매월 ${long}`,
                },
                GOOD_DRAFT.sections[1],
            ],
        };
        const checked = checkClaudeDraft(draft, INPUT);
        expect(checked.soft.length).toBeGreaterThan(0);
        expect(checked.soft.every(issue => issue.kind === 'writing')).toBe(
            true
        );
        expect(checked.blocking.every(issue => issue.kind !== 'writing')).toBe(
            true
        );
    });
});

describe('truncatedIds', () => {
    it('2만 자를 넘는 문서만 id로 돌려준다', () => {
        const long: MacroExplainerInput = {
            ...INPUT,
            sources: [
                INPUT.sources[0],
                { ...INPUT.sources[1], text: `${'가나다라. '.repeat(5000)}` },
            ],
        };
        expect(truncatedIds(INPUT)).toEqual([]);
        expect(truncatedIds(long)).toEqual(['s2']);
    });
});

describe('buildClaudeArticle', () => {
    it('Claude 일괄 작업 표지와 감사 통과 기록을 만든다', () => {
        const checked = checkClaudeDraft(GOOD_DRAFT, INPUT);
        const article = buildClaudeArticle(checked, INPUT);
        expect(article.verified).toBe(true);
        expect(article.draft.sourcesUsed).toEqual(['s1', 's2']);
        expect(article.record).toMatchObject({
            model: CLAUDE_MODEL,
            promptVersions: {
                write: CLAUDE_BATCH_VERSION,
                verify: CLAUDE_BATCH_VERSION,
            },
            audit: { model: CLAUDE_MODEL, ok: true },
            truncatedSourceIds: [],
            softIssues: [],
        });
        expect(article.record.sources).toEqual([
            {
                id: 's1',
                publisher: '미국 노동통계국',
                url: 'https://www.bls.gov/cpi/',
                title: 'CPI home',
            },
            {
                id: 's2',
                publisher: '미국 노동통계국',
                url: 'https://www.bls.gov/cpi/faq',
                title: 'CPI FAQ',
            },
        ]);
        expect(CLAUDE_BATCH_VERSION).toBe('claude-batch-2026-12-11');
    });
});

describe('renderRulesMd', () => {
    it('규칙 원문·버전·초안 뼈대를 싣는다', () => {
        const md = renderRulesMd({
            promptVersion: 'V1',
            system: 'SYSTEM TEXT',
            termSectionPlan: 'PLAN TEXT',
        });
        expect(md).toContain('version V1');
        expect(md).toContain('SYSTEM TEXT');
        expect(md).toContain('PLAN TEXT');
        expect(md).toContain('"sourceIds"');
    });
});

describe('renderSourcesMd', () => {
    it('문서마다 id·발행처·주소·본문을 싣는다', () => {
        const md = renderSourcesMd({
            key: 'cpi',
            input: INPUT,
            truncatedSourceIds: ['s2'],
        });
        expect(md).toContain('## s1: 미국 노동통계국, CPI home');
        expect(md).toContain('url: https://www.bls.gov/cpi/faq');
        expect(md).toContain('truncated source ids (cut at 20000 chars): s2');
    });
});
