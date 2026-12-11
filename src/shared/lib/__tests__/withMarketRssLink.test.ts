import type { Metadata } from 'next';
import { describe, expect, it } from 'vitest';
import { MARKET_RSS_FEED_URL } from '@/shared/config/rssFeed';
import { withMarketRssLink } from '../withMarketRssLink';

const BASE: Metadata = {
    title: '시황',
    alternates: { canonical: 'https://siglens.io/market/daily' },
};

describe('withMarketRssLink', () => {
    it('색인 대상 한국어 화면에는 canonical을 지키며 시장 피드 링크를 더한다', () => {
        const meta = withMarketRssLink(BASE, 'ko', true);

        expect(meta.alternates).toEqual({
            canonical: 'https://siglens.io/market/daily',
            types: { 'application/rss+xml': MARKET_RSS_FEED_URL },
        });
        expect(meta.title).toBe('시황');
    });

    it('빌더가 이미 건 RSS 링크는 시장 피드로 바꾸고 다른 형식은 지키지 않고 합친다', () => {
        const meta = withMarketRssLink(
            {
                alternates: {
                    canonical: 'x',
                    types: {
                        'application/rss+xml': 'https://siglens.io/rss.xml',
                        'application/atom+xml': 'https://siglens.io/atom.xml',
                    },
                },
            },
            'ko',
            true
        );

        expect(meta.alternates?.types).toEqual({
            'application/rss+xml': MARKET_RSS_FEED_URL,
            'application/atom+xml': 'https://siglens.io/atom.xml',
        });
    });

    it('noindex 화면에는 링크를 더하지 않는다', () => {
        expect(withMarketRssLink(BASE, 'ko', false)).toBe(BASE);
    });

    it('한국어가 아닌 화면에는 링크를 더하지 않는다', () => {
        for (const locale of ['en', 'ja', 'zh'] as const) {
            expect(withMarketRssLink(BASE, locale, true)).toBe(BASE);
        }
    });

    it('alternates가 없어도 types만으로 만든다', () => {
        expect(withMarketRssLink({}, 'ko', true).alternates).toEqual({
            types: { 'application/rss+xml': MARKET_RSS_FEED_URL },
        });
    });
});
