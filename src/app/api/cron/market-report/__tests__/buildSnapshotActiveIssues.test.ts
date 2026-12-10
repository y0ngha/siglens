import {
    issueRecord,
    unbriefedIssueRecord,
} from '@/__tests__/fixtures/marketIssueFixtures';
import { buildSnapshotActiveIssues } from '../buildSnapshotActiveIssues';

describe('buildSnapshotActiveIssues', () => {
    it('공개 이슈만 싣고 요약은 첫 문장 한 줄로 줄인다', () => {
        const result = buildSnapshotActiveIssues([
            issueRecord({
                slug: 'a-20261209',
                summaryKo: '첫 문장이에요. 둘째 문장이에요.\n셋째 줄이에요.',
            }),
        ]);

        expect(result).toEqual([
            expect.objectContaining({
                slug: 'a-20261209',
                summary: '첫 문장이에요.',
            }),
        ]);
    });

    it('미검증 이슈와 후보는 섞여 와도 싣지 않는다(링크는 공개 이슈로만 간다)', () => {
        const result = buildSnapshotActiveIssues([
            unbriefedIssueRecord({ slug: 'unbriefed-1' }),
            issueRecord({ slug: 'candidate-1', status: 'candidate' }),
            issueRecord({ slug: 'public-1' }),
        ]);

        expect(result.map(issue => issue.slug)).toEqual(['public-1']);
    });

    it('상한은 3건이고 읽은 순서를 지킨다', () => {
        const result = buildSnapshotActiveIssues(
            ['a', 'b', 'c', 'd'].map(slug => issueRecord({ slug }))
        );

        expect(result.map(issue => issue.slug)).toEqual(['a', 'b', 'c']);
    });

    it('없으면 빈 배열이다', () => {
        expect(buildSnapshotActiveIssues([])).toEqual([]);
    });
});
