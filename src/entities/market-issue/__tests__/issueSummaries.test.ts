import { describe, expect, it } from 'vitest';
import {
    ISSUE_TITLE,
    issueRecord,
    unbriefedIssueRecord,
} from '@/__tests__/fixtures/marketIssueFixtures';
import {
    firstSentence,
    toActiveSummary,
    toSitemapItems,
} from '../lib/issueSummaries';

describe('toActiveSummary', () => {
    it('띠가 읽는 작은 모양과 색인 대상 여부를 돌려준다', () => {
        expect(toActiveSummary(issueRecord())).toMatchObject({
            slug: 'us-ppi-2026-11-20261210',
            titleKo: ISSUE_TITLE,
            lastSeen: '2026-12-10T15:40:00.000Z',
            indexable: true,
        });
    });

    it('기사가 모자란 이슈는 띠에는 오르지만 색인 대상이 아니다', () => {
        expect(
            toActiveSummary(issueRecord({ articleCount: 4 }))?.indexable
        ).toBe(false);
    });

    it('요약이 없으면 null이다', () => {
        expect(toActiveSummary(unbriefedIssueRecord())).toBeNull();
    });

    it('요약이 있어도 브리프가 검증되지 않았으면 null이다(저장소가 잘못 준 행도 띠에 오르지 않는다)', () => {
        expect(
            toActiveSummary(
                unbriefedIssueRecord({ summaryKo: '미검증 요약이에요.' })
            )
        ).toBeNull();
    });

    it('후보는 검증 표식이 있어도 null이다', () => {
        expect(
            toActiveSummary(issueRecord({ status: 'candidate' }))
        ).toBeNull();
    });
});

describe('toSitemapItems', () => {
    it('색인 대상만 싣는다', () => {
        const items = toSitemapItems([
            issueRecord({ slug: 'a-20261210' }),
            issueRecord({ slug: 'b-20261210', outletCount: 2 }),
            unbriefedIssueRecord({ slug: 'c-20261210' }),
            issueRecord({ slug: 'd-20261210', status: 'retired' }),
        ]);

        expect(items.map(item => item.slug)).toEqual([
            'a-20261210',
            'd-20261210',
        ]);
    });
});

describe('firstSentence', () => {
    it('요약의 첫 줄에서 첫 문장을 자른다', () => {
        expect(
            firstSentence(
                '10월 도매물가가 올랐어요. 선물은 내렸어요.\n둘째 줄이에요.'
            )
        ).toBe('10월 도매물가가 올랐어요.');
    });

    it('문장 끝 부호가 없으면 첫 줄을 그대로 쓴다', () => {
        expect(firstSentence('끝 부호 없는 한 줄\n다음 줄')).toBe(
            '끝 부호 없는 한 줄'
        );
    });

    it('소수점은 문장 끝으로 보지 않는다', () => {
        expect(
            firstSentence('도매물가가 0.3% 올랐어요. 다음 문장이에요.')
        ).toBe('도매물가가 0.3% 올랐어요.');
    });

    it('앞쪽 빈 줄은 건너뛴다', () => {
        expect(firstSentence('\n\n본문이에요.')).toBe('본문이에요.');
    });
});
