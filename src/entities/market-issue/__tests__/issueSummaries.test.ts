import { describe, expect, it } from 'vitest';
import {
    ISSUE_TITLE,
    issueRecord,
    unbriefedIssueRecord,
} from '@/__tests__/fixtures/marketIssueFixtures';
import {
    firstSentence,
    toActiveSummary,
    toListItem,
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

function withExplainerAt(generatedAt: string) {
    const record = issueRecord();
    return {
        ...record,
        verification: {
            ...record.verification,
            explainer: {
                titleKo: '해설',
                summaryKo: '요약',
                sections: [],
                sources: [],
                generatedAt,
                model: 'm',
                promptVersions: 'w/v',
            },
        },
    };
}

describe('toSitemapItems', () => {
    it('해설이 새 기사 없이 붙으면 modifiedAt만 앞서고 lastSeen은 그대로다', () => {
        const [item] = toSitemapItems([
            withExplainerAt('2026-12-12T09:00:00.000Z'),
        ]);

        expect(item).toMatchObject({
            lastSeen: '2026-12-10T15:40:00.000Z',
            modifiedAt: '2026-12-12T09:00:00.000Z',
        });
    });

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

describe('toListItem', () => {
    it('modifiedAt은 해설이 붙은 시각까지 센 변경 시각이고 lastSeen은 마지막 기사 시각 그대로다', () => {
        const item = toListItem(
            withExplainerAt('2026-12-12T09:00:00.000Z'),
            'us'
        );

        expect(item?.lastSeen).toBe('2026-12-10T15:40:00.000Z');
        expect(item?.modifiedAt).toBe('2026-12-12T09:00:00.000Z');
    });

    it('보관함이 읽는 작은 모양을 돌려주고 첫 기사 시각을 담는다', () => {
        expect(toListItem(issueRecord(), 'kr')).toEqual({
            market: 'kr',
            slug: 'us-ppi-2026-11-20261210',
            titleKo: ISSUE_TITLE,
            summaryKo: expect.stringContaining('도매물가'),
            firstSeen: '2026-12-10T13:20:00.000Z',
            lastSeen: '2026-12-10T15:40:00.000Z',
            modifiedAt: '2026-12-10T15:40:00.000Z',
            publishedAt: '2026-12-10T14:00:00.000Z',
            indexable: true,
        });
    });

    it('브리프 기록이 없는 옛 행은 첫 기사 시각이 열린 시각이다', () => {
        const record = issueRecord();
        const { brief: _brief, ...verification } = record.verification;

        expect(toListItem({ ...record, verification }, 'us')?.publishedAt).toBe(
            '2026-12-10T13:20:00.000Z'
        );
    });

    it('내려간 이슈도 공개 이슈라 목록에 오른다', () => {
        expect(
            toListItem(issueRecord({ status: 'retired' }), 'us')
        ).not.toBeNull();
    });

    it('색인 조건(기사 5건)을 못 채워도 목록에는 오르되 색인 대상이 아니다', () => {
        expect(
            toListItem(issueRecord({ articleCount: 4 }), 'us')?.indexable
        ).toBe(false);
    });

    it('미검증 이슈와 후보는 null이다', () => {
        expect(toListItem(unbriefedIssueRecord(), 'us')).toBeNull();
        expect(
            toListItem(issueRecord({ status: 'candidate' }), 'us')
        ).toBeNull();
    });
});
