import {
    clusterEventKey,
    clusterIssueArticles,
    clusterTopic,
    type OpenIssueForClustering,
} from '../lib/clusterIssueArticles';
import type { IssueClusterArticle } from '../model';

/**
 * 2026-11-13 PPI·연준 기사와 2026-12-09 FOMC 기사를 DB에서 읽은 모양(발행처 원문, 모델이 지은 사건 키, 한국어 제목)으로 옮긴
 * 픽스처다. 같은 사건에 모델이 서로 다른 키(`ppi-us-2026-10`·`us-ppi-2026-11`)를 지은 실제 사례를 그대로 쓴다.
 */
let nextId = 0;
function article(
    overrides: Partial<Omit<IssueClusterArticle, 'publishedAt'>> & {
        publishedAt: string;
    }
): IssueClusterArticle {
    nextId += 1;
    const { publishedAt, ...rest } = overrides;
    return {
        id: `news-${nextId}`,
        outlet: 'Reuters',
        titleKo: `제목 ${nextId}`,
        topic: 'macro_surprise',
        eventKey: null,
        ...rest,
        publishedAt: new Date(publishedAt),
    };
}

const ppiNewYorkPost = () =>
    article({
        publishedAt: '2026-11-13T11:08:37Z',
        outlet: 'New York Post',
        eventKey: 'us-ppi-2026-11',
        titleKo:
            "도매 물가 전년 대비 6.5% 급등, 2022년 이후 최대 상승폭… '희망적인 부분 없어'",
    });
const ppiSchwab = () =>
    article({
        publishedAt: '2026-11-13T12:30:08Z',
        outlet: 'Schwab Network',
        eventKey: 'us-ppi-2026-11',
        titleKo: 'PPI 대체로 둔화, 엔비디아 CEO 물색 속 AI는 "갈림길"',
    });
const ppiCnbc = () =>
    article({
        publishedAt: '2026-11-13T13:20:21Z',
        outlet: 'CNBC Television',
        eventKey: 'ppi-us-2026-10',
        titleKo: '10월 도매물가 0.3% 상승, 연간 6.5%로 거의 4년 만에 최고치',
    });
const stabilityReport = () =>
    article({
        publishedAt: '2026-11-13T16:18:30Z',
        outlet: 'CNBC',
        topic: 'financial_system',
        eventKey: 'fed-financial-stability-report-2026-11',
        titleKo:
            '연준 설문조사 결과, AI 리스크가 금융 시스템의 최대 위협으로 꼽혀',
    });
const rateHikeSignal = () =>
    article({
        publishedAt: '2026-11-13T11:33:27Z',
        topic: 'monetary_policy',
        eventKey: 'fed-rate-hike-signal-us-2026-11',
        titleKo: '콜린스 연준 총재, 추가 금리 인상 예고…블룸버그 TV 보도',
    });

const issue = (
    overrides: Partial<OpenIssueForClustering> & { id: string }
): OpenIssueForClustering => ({
    eventKey: null,
    titleKo: '저장된 이슈 제목',
    topic: 'macro_surprise',
    firstSeen: new Date('2026-11-13T11:00:00Z'),
    articles: [],
    ...overrides,
});

describe('clusterIssueArticles', () => {
    it('같은 사건을 모델이 다르게 부른 사건 키(us-ppi-2026-11, ppi-us-2026-10)를 한 묶음으로 모은다', () => {
        const clusters = clusterIssueArticles(
            [],
            [ppiNewYorkPost(), ppiSchwab(), ppiCnbc()]
        );

        expect(clusters).toHaveLength(1);
        expect(clusters[0]?.issueId).toBeNull();
        expect(clusters[0]?.articles.map(a => a.outlet)).toEqual([
            'New York Post',
            'Schwab Network',
            'CNBC Television',
        ]);
    });

    it('주제가 다르면 단어가 겹치는 사건 키라도 같은 묶음이 아니다', () => {
        const clusters = clusterIssueArticles(
            [],
            [rateHikeSignal(), stabilityReport()]
        );

        expect(clusters).toHaveLength(2);
    });

    it('사건 키와 제목이 모두 다르면 새 묶음을 연다', () => {
        const clusters = clusterIssueArticles(
            [],
            [ppiNewYorkPost(), rateHikeSignal()]
        );

        expect(clusters.map(c => c.articles.length)).toEqual([1, 1]);
    });

    it('이미 이슈에 이어진 기사는 그 이슈에 두고 새 기사는 newArticles에만 담는다', () => {
        const attached = ppiNewYorkPost();
        const incoming = ppiCnbc();

        const clusters = clusterIssueArticles(
            [
                issue({
                    id: 'issue-ppi',
                    eventKey: 'us-ppi-2026-11',
                    articles: [attached],
                }),
            ],
            [attached, incoming]
        );

        expect(clusters).toHaveLength(1);
        expect(clusters[0]?.issueId).toBe('issue-ppi');
        expect(clusters[0]?.articles.map(a => a.id)).toEqual([
            attached.id,
            incoming.id,
        ]);
        expect(clusters[0]?.newArticles.map(a => a.id)).toEqual([incoming.id]);
    });

    it('창에서 이미 밀려난 옛 기사도 이슈의 articles에 남는다', () => {
        const old = article({
            publishedAt: '2026-11-12T01:00:00Z',
            eventKey: 'us-ppi-2026-11',
        });

        const clusters = clusterIssueArticles(
            [
                issue({
                    id: 'issue-ppi',
                    eventKey: 'us-ppi-2026-11',
                    articles: [old],
                }),
            ],
            []
        );

        expect(clusters[0]?.articles.map(a => a.id)).toEqual([old.id]);
        expect(clusters[0]?.newArticles).toEqual([]);
    });

    it('새 기사가 없는 열린 이슈도 결과에 담는다', () => {
        const clusters = clusterIssueArticles(
            [issue({ id: 'quiet-issue' })],
            []
        );

        expect(clusters.map(c => c.issueId)).toEqual(['quiet-issue']);
    });

    it('이슈에 이어진 기사를 다른 새 묶음으로 다시 세지 않는다', () => {
        const attached = ppiNewYorkPost();

        const clusters = clusterIssueArticles(
            [
                issue({
                    id: 'issue-ppi',
                    eventKey: 'us-ppi-2026-11',
                    articles: [attached],
                }),
            ],
            [attached]
        );

        expect(clusters).toHaveLength(1);
        expect(clusters[0]?.newArticles).toEqual([]);
    });

    it('열린 이슈의 키와 다른 말로 지은 새 기사도 사건 키 단어가 겹치면 그 이슈에 붙는다', () => {
        const clusters = clusterIssueArticles(
            [
                issue({
                    id: 'issue-ppi',
                    eventKey: 'us-ppi-2026-11',
                    articles: [ppiNewYorkPost()],
                }),
            ],
            [ppiCnbc()]
        );

        expect(clusters).toHaveLength(1);
        expect(clusters[0]?.issueId).toBe('issue-ppi');
    });

    it('제목이 같아 묶인 기사의 다른 사건 키도 묶음의 키로 남아, 그 키로 온 다음 기사가 같은 묶음에 붙는다', () => {
        const title = '도매 물가 급등에 국채 금리 일제히 상승';
        const wholesale = (minute: string) =>
            article({
                publishedAt: `2026-11-13T11:${minute}:00Z`,
                eventKey: 'ppi-wholesale-2026-10',
                titleKo: title,
            });
        const otherKey = article({
            publishedAt: '2026-11-13T11:20:00Z',
            eventKey: 'cpi-consumer-2026-10',
            titleKo: title,
        });
        const sameOtherKey = article({
            publishedAt: '2026-11-13T11:30:00Z',
            eventKey: 'cpi-consumer-2026-10',
            titleKo: '전혀 다른 문장으로 쓴 소비자물가 기사',
        });

        const clusters = clusterIssueArticles(
            [],
            [wholesale('00'), wholesale('10'), otherKey, sameOtherKey]
        );

        expect(clusters).toHaveLength(1);
        expect(clusters[0]?.articles).toHaveLength(4);
    });

    it('입력 순서가 달라도 결과가 같다', () => {
        const rows = [
            ppiNewYorkPost(),
            ppiSchwab(),
            ppiCnbc(),
            rateHikeSignal(),
        ];

        const forward = clusterIssueArticles([], rows);
        const reversed = clusterIssueArticles([], [...rows].reverse());

        expect(reversed.map(c => c.articles.map(a => a.id))).toEqual(
            forward.map(c => c.articles.map(a => a.id))
        );
    });

    it('묶음 안 기사는 발행 시각 순이다', () => {
        const clusters = clusterIssueArticles(
            [],
            [ppiCnbc(), ppiNewYorkPost()]
        );

        const times = clusters[0]?.articles.map(a => a.publishedAt.getTime());
        expect(times).toEqual([...(times ?? [])].sort((a, b) => a - b));
    });
});

describe('clusterTopic', () => {
    it('기사 주제 중 가장 많은 것이다', () => {
        expect(
            clusterTopic([
                article({
                    publishedAt: '2026-11-13T11:00:00Z',
                    topic: 'fiscal',
                }),
                article({
                    publishedAt: '2026-11-13T11:01:00Z',
                    topic: 'macro_surprise',
                }),
                article({
                    publishedAt: '2026-11-13T11:02:00Z',
                    topic: 'macro_surprise',
                }),
            ])
        ).toBe('macro_surprise');
    });

    it('동률이면 먼저 나온 주제다', () => {
        expect(
            clusterTopic([
                article({
                    publishedAt: '2026-11-13T11:00:00Z',
                    topic: 'fiscal',
                }),
                article({
                    publishedAt: '2026-11-13T11:01:00Z',
                    topic: 'crypto',
                }),
            ])
        ).toBe('fiscal');
    });

    it('기사가 없으면 던진다', () => {
        expect(() => clusterTopic([])).toThrow();
    });
});

describe('clusterEventKey', () => {
    it('저장된 키가 있으면 기사 키를 보지 않는다', () => {
        expect(clusterEventKey('stored-key-2026-12', [ppiCnbc()])).toBe(
            'stored-key-2026-12'
        );
    });

    it('저장된 키가 없으면 기사 키 중 가장 많은 것이다(첫 기사의 키가 비어도 나머지가 채운다)', () => {
        const noKey = article({ publishedAt: '2026-11-13T11:00:00Z' });

        expect(
            clusterEventKey(null, [
                noKey,
                ppiNewYorkPost(),
                ppiSchwab(),
                ppiCnbc(),
            ])
        ).toBe('us-ppi-2026-11');
    });

    it('키 없는 기사가 더 많아도 키가 있는 기사의 키를 고른다', () => {
        const noKeys = [0, 1, 2].map(i =>
            article({ publishedAt: `2026-11-13T11:0${i}:00Z` })
        );

        expect(clusterEventKey(null, [...noKeys, ppiSchwab()])).toBe(
            'us-ppi-2026-11'
        );
    });

    it('키가 하나도 없으면 null이다', () => {
        expect(
            clusterEventKey(null, [
                article({ publishedAt: '2026-11-13T11:00:00Z' }),
            ])
        ).toBeNull();
    });
});
