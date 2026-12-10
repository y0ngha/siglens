import { describe, expect, it } from 'vitest';
import {
    FIXTURE_NARRATIVE,
    FIXTURE_SOURCES,
} from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import { referencedSources } from '../lib/referencedSources';

describe('referencedSources', () => {
    it('서술이 인용한 기사만 처음 인용된 순서로 고른다', () => {
        expect(
            referencedSources(FIXTURE_NARRATIVE, [...FIXTURE_SOURCES].reverse())
        ).toEqual(FIXTURE_SOURCES);
    });

    it('같은 기사를 여러 단락이 인용해도 한 번만 싣는다', () => {
        expect(
            referencedSources(
                {
                    summary: '요약이에요.',
                    paragraphs: [
                        { topic: 'drivers', body: 'a', sourceIds: ['news-2'] },
                        {
                            topic: 'macro',
                            body: 'b',
                            sourceIds: ['news-2', 'news-1'],
                        },
                    ],
                },
                FIXTURE_SOURCES
            ).map(source => source.id)
        ).toEqual(['news-2', 'news-1']);
    });

    it('알 수 없는 id는 건너뛰고, 서술이 없으면(표만 있는 글) 비어 있다', () => {
        expect(
            referencedSources(
                {
                    summary: '요약이에요.',
                    paragraphs: [
                        { topic: 'drivers', body: 'a', sourceIds: ['ghost'] },
                    ],
                },
                FIXTURE_SOURCES
            )
        ).toEqual([]);
        expect(referencedSources(null, FIXTURE_SOURCES)).toEqual([]);
    });
});
