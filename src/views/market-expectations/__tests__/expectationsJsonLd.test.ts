import { describe, expect, it } from 'vitest';
import { SITE_URL } from '@/shared/lib/seo';
import {
    buildMarketExpectationsBreadcrumbJsonLd,
    buildMarketExpectationsJsonLd,
} from '../lib/expectationsJsonLd';

describe('buildMarketExpectationsJsonLd', () => {
    const data = buildMarketExpectationsJsonLd({
        name: '시장 기대: 1월 FOMC 금리 인상 확률 75% (12월 10일 기준)',
        description: '설명',
        dateModified: '2026-12-10T11:00:00.000Z',
    });

    it('한국어 주소의 WebPage이고 dateModified는 값의 기준 시각이다', () => {
        expect(data).toMatchObject({
            '@type': 'WebPage',
            url: `${SITE_URL}/market/expectations`,
            inLanguage: 'ko',
            dateModified: '2026-12-10T11:00:00.000Z',
        });
    });

    it('FAQPage 마크업을 섞지 않는다', () => {
        expect(JSON.stringify(data)).not.toContain('FAQPage');
    });
});

describe('buildMarketExpectationsBreadcrumbJsonLd', () => {
    it('홈 다음에 화면의 브레드크럼 글자와 같은 이름이 온다', () => {
        const data = buildMarketExpectationsBreadcrumbJsonLd('시장 기대');

        expect(data).toMatchObject({
            '@type': 'BreadcrumbList',
            itemListElement: [
                { position: 1 },
                {
                    position: 2,
                    name: '시장 기대',
                    item: `${SITE_URL}/market/expectations`,
                },
            ],
        });
    });
});
