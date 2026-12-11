import { describe, expect, it } from 'vitest';
import { issueRecord } from '@/__tests__/fixtures/marketIssueFixtures';
import { issueModifiedAt, issuePublishedAt } from '../lib/issuePublishedAt';
import type { MarketIssueExplainer } from '../model';

describe('issuePublishedAt', () => {
    it('브리프가 검증을 통과한 시각을 돌려준다(첫 기사 시각이 아니다)', () => {
        const issue = issueRecord();

        expect(issuePublishedAt(issue)).toBe('2026-12-10T14:00:00.000Z');
        expect(issuePublishedAt(issue)).not.toBe(issue.firstSeen);
    });

    it('검증이 안 된 이슈는 시도 시각이 있어도 첫 기사 시각으로 대신한다', () => {
        const issue = issueRecord();
        const unverified = {
            ...issue,
            verification: { ...issue.verification, briefVerified: false },
        };

        expect(issuePublishedAt(unverified)).toBe(issue.firstSeen);
    });

    it('통과 기록이 없는 옛 행은 첫 기사 시각이다', () => {
        const issue = issueRecord();
        const { brief: _brief, ...withoutBrief } = issue.verification;

        expect(issuePublishedAt({ ...issue, verification: withoutBrief })).toBe(
            issue.firstSeen
        );
    });

    it('시각을 읽을 수 없는 기록은 첫 기사 시각으로 대신한다', () => {
        const issue = issueRecord();
        const broken = {
            ...issue,
            verification: {
                ...issue.verification,
                brief: {
                    rejections: 0,
                    lastAttemptAt: 'not-a-date',
                    promptVersions: null,
                    problems: [],
                },
            },
        };

        expect(issuePublishedAt(broken)).toBe(issue.firstSeen);
    });
});

describe('issueModifiedAt', () => {
    const explainer = (generatedAt: string): MarketIssueExplainer => ({
        titleKo: '해설',
        summaryKo: '요약',
        sections: [],
        sources: [],
        generatedAt,
        model: 'm',
        promptVersions: 'w/v',
    });

    it('기사가 계속 이어지는 이슈는 마지막 기사 시각이다', () => {
        const issue = issueRecord();

        expect(issueModifiedAt(issue)).toBe(issue.lastSeen);
    });

    it('마지막 기사 뒤에 해설이 붙으면 해설 시각이다(기사가 안 와도 lastmod가 바뀐다)', () => {
        const issue = issueRecord();
        const withExplainer = {
            ...issue,
            verification: {
                ...issue.verification,
                explainer: explainer('2026-12-11T04:30:00.000Z'),
            },
        };

        expect(issueModifiedAt(withExplainer)).toBe('2026-12-11T04:30:00.000Z');
    });

    it('해설이 마지막 기사보다 이르면 마지막 기사 시각이다', () => {
        const issue = issueRecord();
        const withExplainer = {
            ...issue,
            verification: {
                ...issue.verification,
                explainer: explainer('2026-12-10T00:00:00.000Z'),
            },
        };

        expect(issueModifiedAt(withExplainer)).toBe(issue.lastSeen);
    });

    it('브리프 검증이 마지막 기사보다 늦으면 검증 시각이다', () => {
        const issue = issueRecord({
            lastSeen: new Date('2026-12-10T12:00:00Z'),
        });

        expect(issueModifiedAt(issue)).toBe('2026-12-10T14:00:00.000Z');
    });

    it('같은 시각이 겹치면 먼저 놓인 값(마지막 기사 시각)을 그대로 돌려준다', () => {
        const issue = issueRecord({
            lastSeen: new Date('2026-12-10T14:00:00Z'),
        });
        const tied = {
            ...issue,
            verification: {
                ...issue.verification,
                // 같은 시각을 밀리초 없이 적은 표기다. 값은 lastSeen의 표기를 따라야 한다.
                explainer: explainer('2026-12-10T14:00:00Z'),
            },
        };

        expect(issueModifiedAt(tied)).toBe(issue.lastSeen);
        expect(issueModifiedAt(tied)).not.toBe('2026-12-10T14:00:00Z');
    });

    it('읽을 수 없는 해설 시각은 건너뛴다', () => {
        const issue = issueRecord();
        const broken = {
            ...issue,
            verification: {
                ...issue.verification,
                explainer: explainer('not-a-date'),
            },
        };

        expect(issueModifiedAt(broken)).toBe(issue.lastSeen);
    });
});
