import { describe, expect, it } from 'vitest';
import { narrativeText } from '../lib/narrativeSimilarity';
import type { MarketArticleNarrative } from '../model';
import { FIXTURE_NARRATIVE } from './fixtures/usCloseSnapshot';

describe('narrativeText', () => {
    it('요약과 모든 단락 본문을 이어 붙인다', () => {
        const text = narrativeText(FIXTURE_NARRATIVE);
        expect(text).toContain(FIXTURE_NARRATIVE.summary);
        for (const paragraph of FIXTURE_NARRATIVE.paragraphs)
            expect(text).toContain(paragraph.body);
    });

    it('단락이 없으면 요약만이다', () => {
        const narrative: MarketArticleNarrative = {
            summary: '요약만 있어요.',
            paragraphs: [],
        };
        expect(narrativeText(narrative)).toBe('요약만 있어요.');
    });
});
