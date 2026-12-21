import { describe, expect, it } from 'vitest';
import {
    ISSUE_SLUG,
    issueRecord,
} from '@/__tests__/fixtures/marketIssueFixtures';
import { SITE_NAME } from '@/shared/config/brand';
import { SITE_URL } from '@/shared/lib/seo';
import {
    buildMarketIssueBreadcrumbJsonLd,
    buildMarketIssueJsonLd,
} from '../lib/issueJsonLd';

const URL = `${SITE_URL}/market/issues/${ISSUE_SLUG}`;

describe('buildMarketIssueJsonLd', () => {
    it('Article 필수 필드를 채운다: 제목, 설명, 주소, 두 날짜, 글쓴이, 게시자', () => {
        const data = buildMarketIssueJsonLd(issueRecord(), '설명이에요.');

        expect(data).toMatchObject({
            '@context': 'https://schema.org',
            '@type': 'Article',
            '@id': `${URL}#article`,
            headline: '미국 도매물가 급등',
            description: '설명이에요.',
            url: URL,
            mainEntityOfPage: { '@type': 'WebPage', '@id': URL },
            inLanguage: 'ko',
            author: { '@type': 'Organization' },
            publisher: {
                '@type': 'Organization',
                '@id': expect.stringContaining('#organization'),
                name: SITE_NAME,
                logo: {
                    '@type': 'ImageObject',
                    url: `${SITE_URL}/icon512.png`,
                },
            },
        });
        expect(data.image).toBe(`${data.url}/opengraph-image`);
        expect(String(data.image)).toMatch(/^https:\/\//);
    });

    it('datePublished는 브리프가 검증을 통과한 시각, dateModified는 마지막 기사(last_seen)이고 요청 시각이 아니다', () => {
        const data = buildMarketIssueJsonLd(issueRecord(), '설명');

        expect(data.datePublished).toBe('2026-12-10T14:00:00.000Z');
        expect(data.dateModified).toBe('2026-12-10T15:40:00.000Z');
    });

    it('해설이 붙으면 마지막 기사 뒤라도 dateModified가 해설 시각으로 오른다', () => {
        const issue = issueRecord();
        const data = buildMarketIssueJsonLd(
            {
                ...issue,
                verification: {
                    ...issue.verification,
                    explainer: {
                        titleKo: '해설',
                        summaryKo: '요약',
                        sections: [],
                        sources: [],
                        generatedAt: '2026-12-11T04:30:00.000Z',
                        model: 'm',
                        promptVersions: 'w/v',
                    },
                },
            },
            '설명'
        );

        expect(data.dateModified).toBe('2026-12-11T04:30:00.000Z');
    });

    it('기사가 이어져 마지막 기사 시각이 바뀌면 dateModified만 바뀐다', () => {
        const before = buildMarketIssueJsonLd(issueRecord(), '설명');
        const after = buildMarketIssueJsonLd(
            issueRecord({ lastSeen: new Date('2026-12-11T01:00:00Z') }),
            '설명'
        );

        expect(after.datePublished).toBe(before.datePublished);
        expect(after.dateModified).toBe('2026-12-11T01:00:00.000Z');
    });
});

describe('buildMarketIssueBreadcrumbJsonLd', () => {
    it('그 시장, 그 시장의 주요 이슈 목록, 이슈 제목 순이고 넘긴 경로를 그대로 가리킨다(화면 Breadcrumb과 같은 마디)', () => {
        const data = buildMarketIssueBreadcrumbJsonLd(
            { name: '한국 시장', path: '/market/kr' },
            { name: '주요 이슈', path: '/market/issues/kr' },
            issueRecord()
        );

        const items = data.itemListElement as {
            name: string;
            item?: string;
        }[];
        expect(items.slice(-3).map(item => item.name)).toEqual([
            '한국 시장',
            '주요 이슈',
            '미국 도매물가 급등',
        ]);
        expect(items.at(-3)?.item).toBe(`${SITE_URL}/market/kr`);
        expect(items.at(-2)?.item).toBe(`${SITE_URL}/market/issues/kr`);
    });
});
