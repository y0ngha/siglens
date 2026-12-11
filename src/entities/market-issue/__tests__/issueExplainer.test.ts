import type {
    MacroExplainerDraft,
    MacroExplainerSource,
} from '@y0ngha/siglens-core';
import {
    issueRecord,
    timelineArticles,
} from '@/__tests__/fixtures/marketIssueFixtures';
import type { IssueTimelineArticle } from '@/entities/market-issue/model';
import { MS_PER_HOUR } from '@/shared/config/time';
import { defined } from '@/shared/test-utils/defined';
import {
    ISSUE_EXPLAINER_MAX_ATTEMPTS,
    ISSUE_EXPLAINER_MAX_SOURCES,
    ISSUE_EXPLAINER_RETRY_GAP_MS,
    isExplainerDue,
    nextAttempt,
    pickOfficialSourceUrls,
    toIssueExplainer,
} from '../lib/issueExplainer';

const NOW = new Date('2026-12-11T00:00:00Z');

function structureIssue(
    verification: Record<string, unknown> = {},
    overrides: Parameters<typeof issueRecord>[0] = {}
) {
    return issueRecord({
        topic: 'market_structure',
        verification: {
            verdict: 'pass',
            reasons: [],
            briefVerified: true,
            ...verification,
        },
        ...overrides,
    });
}

function article(outlet: string, url: string, id = url): IssueTimelineArticle {
    return { ...defined(timelineArticles(1)[0]), id, outlet, url };
}

describe('isExplainerDue', () => {
    it('브리프가 검증된 제도 변경·통화정책 이슈는 해설이 없으면 쓸 차례다', () => {
        expect(isExplainerDue(structureIssue(), NOW)).toBe(true);
        expect(
            isExplainerDue(
                issueRecord({
                    topic: 'monetary_policy',
                    verification: {
                        verdict: 'pass',
                        reasons: [],
                        briefVerified: true,
                    },
                }),
                NOW
            )
        ).toBe(true);
    });

    it('다른 주제·미검증·후보 이슈는 쓰지 않는다', () => {
        expect(
            isExplainerDue(issueRecord({ topic: 'macro_surprise' }), NOW)
        ).toBe(false);
        expect(
            isExplainerDue(structureIssue({ briefVerified: false }), NOW)
        ).toBe(false);
        expect(
            isExplainerDue(structureIssue({}, { status: 'candidate' }), NOW)
        ).toBe(false);
    });

    it('이미 해설이 있으면 쓰지 않는다', () => {
        const explainer = {
            titleKo: '제목',
            summaryKo: '요약이에요.',
            sections: [
                { heading: '소제목', body: '본문이에요.', sourceIds: ['s1'] },
            ],
            sources: [
                {
                    id: 's1',
                    publisher: '미국 증권거래위원회',
                    url: 'https://www.sec.gov/a',
                    title: '공지',
                },
            ],
            generatedAt: NOW.toISOString(),
            model: 'm',
            promptVersions: 'w/v',
        };

        expect(isExplainerDue(structureIssue({ explainer }), NOW)).toBe(false);
    });

    it('시도 간격 전에는 쉬고 간격 뒤에는 다시 쓰며 상한에 닿으면 멈춘다', () => {
        const attempt = (attempts: number, agoMs: number) => ({
            explainerAttempt: {
                attempts,
                lastAttemptAt: new Date(NOW.getTime() - agoMs).toISOString(),
                outcome: 'rejected',
            },
        });

        expect(
            isExplainerDue(
                structureIssue(attempt(1, ISSUE_EXPLAINER_RETRY_GAP_MS - 1)),
                NOW
            )
        ).toBe(false);
        expect(
            isExplainerDue(
                structureIssue(attempt(1, ISSUE_EXPLAINER_RETRY_GAP_MS)),
                NOW
            )
        ).toBe(true);
        expect(
            isExplainerDue(
                structureIssue(
                    attempt(ISSUE_EXPLAINER_MAX_ATTEMPTS, 100 * MS_PER_HOUR)
                ),
                NOW
            )
        ).toBe(false);
    });
});

describe('pickOfficialSourceUrls', () => {
    it('공식 발행처 이름이면서 주소 호스트도 허용 목록인 기사의 주소만 뽑는다', () => {
        const urls = pickOfficialSourceUrls([
            article('Reuters', 'https://www.sec.gov/news/press-release/1'),
            article('SEC', 'https://www.sec.gov/news/press-release/2'),
            // 이름만 공식: 호스트가 허용 목록이 아니다.
            article('SEC', 'https://example.com/sec-notice'),
            // 이름은 공식이 아니다.
            article('Bloomberg', 'https://www.sec.gov/news/press-release/3'),
            article('Federal Reserve', 'https://www.federalreserve.gov/a.htm'),
        ]);

        expect(urls).toEqual([
            'https://www.sec.gov/news/press-release/2',
            'https://www.federalreserve.gov/a.htm',
        ]);
    });

    it('같은 주소는 한 번만 담고 상한까지만 담는다', () => {
        const same = article('SEC', 'https://www.sec.gov/a', 'n1');
        const urls = pickOfficialSourceUrls([
            same,
            { ...same, id: 'n2' },
            ...[1, 2, 3, 4].map(n =>
                article('SEC', `https://www.sec.gov/b${n}`)
            ),
        ]);

        expect(urls).toHaveLength(ISSUE_EXPLAINER_MAX_SOURCES);
        expect(urls[0]).toBe('https://www.sec.gov/a');
        expect(new Set(urls).size).toBe(urls.length);
    });

    it('공식 기사가 없으면 빈 배열이다', () => {
        expect(
            pickOfficialSourceUrls([article('Reuters', 'https://x.com/a')])
        ).toEqual([]);
    });
});

describe('nextAttempt', () => {
    it('이전 기록에서 횟수를 이어 센다', () => {
        expect(nextAttempt(structureIssue(), 'rejected', NOW)).toEqual({
            attempts: 1,
            lastAttemptAt: NOW.toISOString(),
            outcome: 'rejected',
        });
        expect(
            nextAttempt(
                structureIssue({
                    explainerAttempt: {
                        attempts: 2,
                        lastAttemptAt: '2026-12-10T00:00:00.000Z',
                        outcome: 'error',
                    },
                }),
                'verified',
                NOW
            ).attempts
        ).toBe(3);
    });
});

describe('toIssueExplainer', () => {
    const sources: MacroExplainerSource[] = [
        {
            id: 's1',
            publisher: '미국 증권거래위원회',
            url: 'https://www.sec.gov/a',
            title: '공지 A',
            text: '본문',
        },
        {
            id: 's2',
            publisher: '미국 증권거래위원회',
            url: 'https://www.sec.gov/b',
            title: '공지 B',
            text: '본문',
        },
    ];
    const draft: MacroExplainerDraft = {
        titleKo: '거래 시간 변경 해설',
        summaryKo: '거래소가 거래 시간을 바꿨어요.',
        sections: [
            {
                heading: '무엇이 바뀌나요',
                body: '시간이 달라져요.',
                sourceIds: ['s1'],
            },
        ],
        sourcesUsed: ['s1'],
    };

    it('글이 기댄 문서만 출처로 남기고 모델·프롬프트 버전을 기록한다', () => {
        const result = toIssueExplainer(
            draft,
            sources,
            {
                model: 'deepseek-v4.1-pro',
                promptVersions: { write: 'w1', verify: 'v1' },
            },
            NOW
        );

        expect(result).toEqual({
            titleKo: '거래 시간 변경 해설',
            summaryKo: '거래소가 거래 시간을 바꿨어요.',
            sections: [
                {
                    heading: '무엇이 바뀌나요',
                    body: '시간이 달라져요.',
                    sourceIds: ['s1'],
                },
            ],
            sources: [
                {
                    id: 's1',
                    publisher: '미국 증권거래위원회',
                    url: 'https://www.sec.gov/a',
                    title: '공지 A',
                },
            ],
            generatedAt: NOW.toISOString(),
            model: 'deepseek-v4.1-pro',
            promptVersions: 'w1/v1',
        });
    });
});
