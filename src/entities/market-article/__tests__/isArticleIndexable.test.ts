import { describe, expect, it } from 'vitest';
import {
    hasIndexableArticle,
    isArticleIndexable,
    marketArticleSitemapSinceDate,
} from '../lib/isArticleIndexable';

describe('isArticleIndexable', () => {
    it.each([
        ['published', true, true],
        ['published', false, false],
        ['data_only', true, false],
        ['data_only', false, false],
        ['failed', true, false],
    ] as const)('%s·indexable=%s이면 %s다', (status, indexable, expected) => {
        expect(isArticleIndexable({ status, indexable })).toBe(expected);
    });
});

const NOW = new Date('2026-12-10T00:00:00Z');
// 60일 전은 2026-10-11이다(창은 그날을 포함한다).
const IN_WINDOW = '2026-12-09';
const WINDOW_START = '2026-10-11';
const BEFORE_WINDOW = '2026-10-10';

describe('marketArticleSitemapSinceDate', () => {
    it('사이트맵 창의 시작 날짜를 YYYY-MM-DD로 낸다', () => {
        expect(marketArticleSitemapSinceDate(NOW)).toBe(WINDOW_START);
    });
});

describe('hasIndexableArticle', () => {
    it('비어 있으면 false다', () => {
        expect(hasIndexableArticle([], NOW)).toBe(false);
    });

    it('창 안에 색인 대상이 하나라도 있으면 true다', () => {
        expect(
            hasIndexableArticle(
                [
                    {
                        status: 'data_only',
                        indexable: false,
                        sessionDate: IN_WINDOW,
                    },
                    {
                        status: 'published',
                        indexable: true,
                        sessionDate: IN_WINDOW,
                    },
                ],
                NOW
            )
        ).toBe(true);
    });

    it('발행됐지만 점검에 걸린 글만 있으면 false다', () => {
        expect(
            hasIndexableArticle(
                [
                    {
                        status: 'published',
                        indexable: false,
                        sessionDate: IN_WINDOW,
                    },
                ],
                NOW
            )
        ).toBe(false);
    });

    it('창의 첫날은 포함하고, 창 밖의 옛 글만 색인 대상이면 false다(사이트맵과 같은 창)', () => {
        const published = { status: 'published', indexable: true } as const;

        expect(
            hasIndexableArticle(
                [{ ...published, sessionDate: WINDOW_START }],
                NOW
            )
        ).toBe(true);
        expect(
            hasIndexableArticle(
                [{ ...published, sessionDate: BEFORE_WINDOW }],
                NOW
            )
        ).toBe(false);
    });
});
