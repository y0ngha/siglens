import { describe, expect, it } from 'vitest';
import { marketArticleListItem } from '@/__tests__/fixtures/marketArticleFixtures';
import { pickLeadArticle } from '../lib/pickLeadArticle';

const at = (slug: string, publishedAt: string | null) =>
    marketArticleListItem({
        slug,
        sessionDate: slug,
        publishedAt: publishedAt === null ? null : new Date(publishedAt),
    });

describe('pickLeadArticle', () => {
    it('세션 날짜가 앞서도 발행이 더 오래된 글이면 가장 최근에 발행된 글이 카드가 된다', () => {
        const earlierPublished = at('2026-12-11', '2026-12-10T13:00:00.000Z');
        const latestPublished = at('2026-12-10', '2026-12-10T21:41:00.000Z');

        const { lead, rest } = pickLeadArticle([
            earlierPublished,
            latestPublished,
        ]);

        expect(lead?.slug).toBe('2026-12-10');
        expect(rest.map(item => item.slug)).toEqual(['2026-12-11']);
    });

    it('나머지는 입력 순서를 지킨다', () => {
        const items = [
            at('2026-12-09', '2026-12-09T21:00:00.000Z'),
            at('2026-12-10', '2026-12-10T21:00:00.000Z'),
            at('2026-12-08', '2026-12-08T21:00:00.000Z'),
        ];

        expect(pickLeadArticle(items).rest.map(item => item.slug)).toEqual([
            '2026-12-09',
            '2026-12-08',
        ]);
    });

    it('발행 시각이 없는 글만 있으면 첫 글이 카드다', () => {
        const { lead } = pickLeadArticle([
            at('2026-12-10', null),
            at('2026-12-09', null),
        ]);

        expect(lead?.slug).toBe('2026-12-10');
    });

    it('발행 시각이 같으면 앞선 글이 카드다', () => {
        const same = '2026-12-10T21:00:00.000Z';

        expect(
            pickLeadArticle([at('2026-12-10', same), at('2026-12-09', same)])
                .lead?.slug
        ).toBe('2026-12-10');
    });

    it('비어 있으면 카드도 나머지도 없다', () => {
        expect(pickLeadArticle([])).toEqual({ lead: undefined, rest: [] });
    });
});
