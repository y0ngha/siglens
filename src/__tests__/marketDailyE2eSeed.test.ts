import { describe, expect, it } from 'vitest';
import { isArticleIndexable } from '@/entities/market-article/lib/isArticleIndexable';
import { toArticleRecord } from '@/entities/market-article/lib/mapArticleRow';
import { buildMarketArticleJsonLd } from '@/views/market-daily/lib/articleJsonLd';
import {
    MARKET_DAILY_E2E_SESSION_DATE,
    MARKET_DAILY_E2E_TITLE,
    buildMarketDailySeedRow,
} from '../../e2e/support/marketDailySeed';

/**
 * e2e가 DB에 넣는 글 행(`e2e/support/marketDailySeed.ts`)이 운영의 읽기 경로를 실제로 통과하는지 본다. 손으로 만든 행이
 * 파서를 건너뛰어 e2e에서만 404나 빈 화면이 나는 일을 로컬 단위 테스트에서 먼저 잡는다.
 */
function seededRecord() {
    const row = buildMarketDailySeedRow();
    return toArticleRecord({
        id: '00000000-0000-4000-8000-000000000001',
        createdAt: new Date('2026-12-09T21:41:07.123Z'),
        updatedAt: new Date('2026-12-09T21:41:07.123Z'),
        summary: null,
        narrative: null,
        sources: [],
        verification: {},
        model: null,
        promptVersion: null,
        indexable: false,
        attempts: 0,
        publishedAt: null,
        ...row,
    } as Parameters<typeof toArticleRecord>[0]);
}

describe('e2e 시장 글 시드 행', () => {
    it('읽기 경로 파서를 통과하고 색인 대상 발행 글로 읽힌다', () => {
        const record = seededRecord();

        expect({
            slug: record.slug,
            status: record.status,
            indexable: isArticleIndexable(record),
            hasNarrative: record.narrative !== null,
        }).toEqual({
            slug: MARKET_DAILY_E2E_SESSION_DATE,
            status: 'published',
            indexable: true,
            hasNarrative: true,
        });
    });

    it('Article JSON-LD의 제목이 시드 제목이다(e2e가 이 값을 단언한다)', () => {
        const record = seededRecord();

        const jsonLd = buildMarketArticleJsonLd(record, record.summary ?? '');

        expect(jsonLd.headline).toBe(MARKET_DAILY_E2E_TITLE);
    });
});
