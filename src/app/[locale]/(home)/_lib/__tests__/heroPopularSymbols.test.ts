import { describe, expect, it } from 'vitest';
import { HERO_POPULAR_SYMBOLS } from '@/app/[locale]/(home)/_lib/heroPopularSymbols';
import { POPULAR_PREVIEW_GROUPS } from '@/features/ticker-search/lib/popularPreview';

describe('HERO_POPULAR_SYMBOLS', () => {
    it('검색 빈 화면과 같은 목록에서 고르고 4~5개다', () => {
        const source = new Set(POPULAR_PREVIEW_GROUPS.flatMap(g => g.items));
        expect(HERO_POPULAR_SYMBOLS.length).toBeGreaterThanOrEqual(4);
        expect(HERO_POPULAR_SYMBOLS.length).toBeLessThanOrEqual(5);
        expect(HERO_POPULAR_SYMBOLS.every(s => source.has(s))).toBe(true);
    });

    it('미국, 한국, 암호화폐가 모두 한 개 이상 들어간다', () => {
        for (const group of POPULAR_PREVIEW_GROUPS) {
            expect(
                HERO_POPULAR_SYMBOLS.some(s => group.items.includes(s)),
                group.labelKey
            ).toBe(true);
        }
    });

    it('목록 순서를 지키고 겹치지 않는다', () => {
        expect(HERO_POPULAR_SYMBOLS).toEqual([
            'AAPL',
            'MSFT',
            '005930.KS',
            '000660.KS',
            'BTCUSD',
        ]);
    });
});
