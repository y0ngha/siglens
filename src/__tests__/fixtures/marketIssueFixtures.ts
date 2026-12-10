import {
    toIssueRecord,
    type MarketIssueDbRow,
} from '@/entities/market-issue/lib/mapIssueRow';
import type {
    IssueTimelineArticle,
    MarketIssueRecord,
} from '@/entities/market-issue/model';

/**
 * 주요 이슈 테스트 픽스처. 손으로 만든 `MarketIssueRecord`가 아니라 DB 행 모양에서 시작해 엔티티의 매핑(`toIssueRecord`)을
 * 통과시킨다 — 저장소가 읽는 그대로의 타입(타임스탬프는 ISO 문자열, jsonb는 JSON 왕복을 거친 값)이라 매핑을 건너뛴 객체로는
 * 안 보이는 모양 차이를 화면 테스트가 본다. 반응 값은 시세에서 나온 운영 형태(반올림 전 실수)다.
 */

const roundTrip = (value: unknown): unknown =>
    JSON.parse(JSON.stringify(value));

export const ISSUE_SLUG = 'us-ppi-2026-11-20261210';
export const ISSUE_TITLE = '미국 도매물가 급등';
export const ISSUE_SUMMARY =
    '10월 도매물가가 시장 예상보다 크게 올랐어요.\n발표 뒤 지수 선물은 하락했고 국채 금리는 올랐어요.\n물가 부담이 다시 커졌다는 해석이 나왔어요.';

export function issueDbRow(
    overrides: Partial<MarketIssueDbRow> = {}
): MarketIssueDbRow {
    return {
        id: '3f1c2b7a-9d54-4e0a-b6a1-6c1d2f8e9a01',
        slug: ISSUE_SLUG,
        market: 'us',
        topic: 'macro_surprise',
        eventKey: 'us-ppi-2026-11',
        titleKo: ISSUE_TITLE,
        summaryKo: ISSUE_SUMMARY,
        stage: 'start',
        status: 'published',
        scheduled: false,
        firstSeen: new Date('2026-12-10T13:20:00Z'),
        lastSeen: new Date('2026-12-10T15:40:00Z'),
        articleCount: 7,
        outletCount: 4,
        reaction: roundTrip([
            { metric: 'index_futures', value: -0.8923417 },
            { metric: 'us10y', value: 8.299999 },
            { metric: 'vix', value: 11.04 },
        ]),
        verification: roundTrip({
            verdict: 'pass',
            reasons: ['reaction_over_threshold'],
            briefVerified: true,
            peak: 1.27,
            brief: {
                rejections: 0,
                lastAttemptAt: '2026-12-10T14:00:00.000Z',
                promptVersions: '2026-12-10.1/2026-12-10.1',
                problems: [],
            },
        }),
        indexable: true,
        createdAt: new Date('2026-12-10T13:50:00Z'),
        updatedAt: new Date('2026-12-10T15:41:00Z'),
        ...overrides,
    };
}

export function issueRecord(
    overrides: Partial<MarketIssueDbRow> = {}
): MarketIssueRecord {
    return toIssueRecord(issueDbRow(overrides));
}

/** 판정은 통과했지만 브리프가 아직 없는 이슈(`published`, 요약 없음, 미검증). 화면에 올리면 안 된다. */
export function unbriefedIssueRecord(
    overrides: Partial<MarketIssueDbRow> = {}
): MarketIssueRecord {
    return issueRecord({
        summaryKo: null,
        verification: roundTrip({
            verdict: 'pass',
            reasons: ['reaction_over_threshold'],
            briefVerified: false,
            peak: 1.27,
        }),
        indexable: false,
        ...overrides,
    });
}

export function timelineArticles(count = 7): IssueTimelineArticle[] {
    const outlets = [
        'CNBC Television',
        'New York Post',
        'Schwab Network',
        'Reuters',
    ];
    return Array.from({ length: count }, (_, i) => ({
        id: `news-${i + 1}`,
        outlet: outlets[i % outlets.length] ?? 'Reuters',
        publishedAt: new Date(
            Date.parse('2026-12-10T13:20:00Z') + i * 20 * 60_000
        ).toISOString(),
        titleKo: `도매 물가 관련 기사 제목 ${i + 1}번`,
        url: `https://example.com/news/${i + 1}`,
        summaryKo: `기사 ${i + 1}번의 요약이에요.`,
    }));
}
