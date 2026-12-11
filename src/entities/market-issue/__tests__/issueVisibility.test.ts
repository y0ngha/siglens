import { describe, expect, it } from 'vitest';
import {
    issueRecord,
    unbriefedIssueRecord,
} from '@/__tests__/fixtures/marketIssueFixtures';
import {
    ISSUE_INDEX_MIN_ARTICLES,
    ISSUE_SITEMAP_DAYS,
    isIssueIndexable,
    isIssuePublic,
    issueSitemapSinceDate,
} from '../lib/issueVisibility';

describe('isIssuePublic', () => {
    it('발행됐고 브리프가 검증된 이슈는 공개다', () => {
        expect(isIssuePublic(issueRecord())).toBe(true);
    });

    it('발행 뒤 내려간(retired) 이슈도 공개다 — 주소가 계속 읽혀야 한다', () => {
        expect(isIssuePublic(issueRecord({ status: 'retired' }))).toBe(true);
    });

    it('후보(candidate)는 브리프가 있어도 공개가 아니다', () => {
        expect(isIssuePublic(issueRecord({ status: 'candidate' }))).toBe(false);
    });

    it('판정은 통과했지만 브리프가 없으면(요약 null, 미검증) 공개가 아니다', () => {
        expect(isIssuePublic(unbriefedIssueRecord())).toBe(false);
    });

    it('요약이 있어도 검증 표식이 거짓이면 공개가 아니다(fail-closed)', () => {
        const issue = unbriefedIssueRecord({ summaryKo: '요약이 있어요.' });

        expect(isIssuePublic(issue)).toBe(false);
    });

    it('검증 표식이 참이어도 요약이 비어 있으면 공개가 아니다', () => {
        expect(isIssuePublic(issueRecord({ summaryKo: '  ' }))).toBe(false);
        expect(isIssuePublic(issueRecord({ summaryKo: null }))).toBe(false);
    });
});

describe('isIssueIndexable', () => {
    it('매체 3곳과 기사 5건을 채운 공개 이슈는 색인 대상이다', () => {
        expect(
            isIssueIndexable(
                issueRecord({
                    outletCount: 3,
                    articleCount: ISSUE_INDEX_MIN_ARTICLES,
                })
            )
        ).toBe(true);
    });

    it('매체가 2곳이면 아니다(경계)', () => {
        expect(
            isIssueIndexable(issueRecord({ outletCount: 2, articleCount: 9 }))
        ).toBe(false);
    });

    it('기사가 4건이면 아니다(경계)', () => {
        expect(
            isIssueIndexable(issueRecord({ outletCount: 5, articleCount: 4 }))
        ).toBe(false);
    });

    it('개수를 채워도 공개가 아니면 색인 대상이 아니다', () => {
        expect(
            isIssueIndexable(
                unbriefedIssueRecord({ outletCount: 6, articleCount: 12 })
            )
        ).toBe(false);
        expect(
            isIssueIndexable(
                issueRecord({
                    status: 'candidate',
                    outletCount: 6,
                    articleCount: 12,
                })
            )
        ).toBe(false);
    });
});

describe('isIssueIndexable: SEO 자가 점검 기록', () => {
    const withSeo = (seo: { reasons: string[]; similarity: number | null }) => {
        const base = issueRecord({ outletCount: 4, articleCount: 7 });
        return { ...base, verification: { ...base.verification, seo } };
    };

    it('걸린 이유가 있으면 개수를 채워도 색인 대상이 아니다', () => {
        expect(
            isIssueIndexable(
                withSeo({ reasons: ['too_similar'], similarity: 0.8 })
            )
        ).toBe(false);
    });

    it('이유가 비어 있으면 색인 대상이다', () => {
        expect(
            isIssueIndexable(withSeo({ reasons: [], similarity: 0.2 }))
        ).toBe(true);
    });

    it('점검 전의 옛 행(기록 없음)은 통과로 읽는다', () => {
        expect(
            isIssueIndexable(issueRecord({ outletCount: 4, articleCount: 7 }))
        ).toBe(true);
    });
});

describe('issueSitemapSinceDate', () => {
    it('기준일에서 90일 전의 UTC 날짜다', () => {
        expect(ISSUE_SITEMAP_DAYS).toBe(90);
        expect(issueSitemapSinceDate(new Date('2026-12-10T05:00:00Z'))).toBe(
            '2026-09-11'
        );
    });
});
