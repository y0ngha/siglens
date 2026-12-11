import { describe, expect, it } from 'vitest';
import { SITE_URL } from '@/shared/lib/seo';
import {
    buildCollectionBreadcrumbJsonLd,
    buildCollectionJsonLd,
} from '../collectionJsonLd';

describe('buildCollectionJsonLd', () => {
    const jsonLd = buildCollectionJsonLd({
        path: '/market/daily/us',
        name: '미국 증시 마감 시황 모음',
        description: '설명이에요.',
        items: [
            {
                name: '12월 9일 미국 증시 마감',
                path: '/market/daily/us/2026-12-09',
            },
            {
                name: '12월 8일 미국 증시 마감',
                path: '/market/daily/us/2026-12-08',
            },
        ],
    });

    it('주소는 호출부가 준 경로이고 한국어 CollectionPage다', () => {
        expect(jsonLd).toMatchObject({
            '@type': 'CollectionPage',
            '@id': `${SITE_URL}/market/daily/us#webpage`,
            url: `${SITE_URL}/market/daily/us`,
            name: '미국 증시 마감 시황 모음',
            description: '설명이에요.',
            inLanguage: 'ko',
            isPartOf: { '@type': 'WebSite', '@id': `${SITE_URL}#website` },
        });
    });

    it('ItemList는 항목 수와 1부터 시작하는 순서, 절대 주소를 싣는다', () => {
        expect(jsonLd.mainEntity).toEqual({
            '@type': 'ItemList',
            numberOfItems: 2,
            itemListElement: [
                {
                    '@type': 'ListItem',
                    position: 1,
                    name: '12월 9일 미국 증시 마감',
                    url: `${SITE_URL}/market/daily/us/2026-12-09`,
                },
                {
                    '@type': 'ListItem',
                    position: 2,
                    name: '12월 8일 미국 증시 마감',
                    url: `${SITE_URL}/market/daily/us/2026-12-08`,
                },
            ],
        });
    });

    it('항목이 없으면 빈 ItemList다', () => {
        const empty = buildCollectionJsonLd({
            path: '/market/issues',
            name: 'x',
            description: 'y',
            items: [],
        });

        expect(empty.mainEntity).toMatchObject({
            numberOfItems: 0,
            itemListElement: [],
        });
    });
});

describe('buildCollectionBreadcrumbJsonLd', () => {
    it('홈이 앞에 붙고 마디 이름과 절대 주소가 화면의 이동 경로와 같다', () => {
        const jsonLd = buildCollectionBreadcrumbJsonLd([
            { name: '한국과 미국 증시 시황', path: '/market/daily' },
            { name: '미국 증시 마감 시황 모음', path: '/market/daily/us' },
        ]);

        const items = jsonLd.itemListElement as {
            position: number;
            name: string;
            item: string;
        }[];
        expect(
            items.map(item => [item.position, item.name, item.item])
        ).toEqual([
            [1, '시그렌즈', SITE_URL],
            [2, '한국과 미국 증시 시황', `${SITE_URL}/market/daily`],
            [3, '미국 증시 마감 시황 모음', `${SITE_URL}/market/daily/us`],
        ]);
    });
});
