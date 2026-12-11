import * as core from '@y0ngha/siglens-core';
import {
    clusterEventKey,
    clusterIssueArticles,
    clusterTopic,
    type OpenIssueForClustering,
} from '../lib/clusterIssueArticles';
import type { IssueClusterArticle } from '../model';

vi.mock('@y0ngha/siglens-core', async importOriginal => {
    const actual =
        await importOriginal<typeof import('@y0ngha/siglens-core')>();
    return {
        ...actual,
        mergeIssueClusters: vi.fn(actual.mergeIssueClusters),
    };
});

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

    it('이슈에 이어진 기사의 다수 주제가 저장된 주제와 달라도 기사 주제로 묶음을 판정한다', () => {
        const clusters = clusterIssueArticles(
            [
                issue({
                    id: 'issue-ppi',
                    eventKey: 'us-ppi-2026-11',
                    topic: 'fiscal',
                    articles: [ppiNewYorkPost()],
                }),
            ],
            [ppiCnbc()]
        );

        expect(clusters.map(c => c.issueId)).toEqual(['issue-ppi']);
    });

    it('이슈의 마지막 기사 시각이 다음 기사를 붙일 24시간 창의 기준이다(market 지정)', () => {
        const stored = (): IssueClusterArticle => ({
            id: 'late-1',
            outlet: 'outlet-late-1',
            publishedAt: new Date('2026-12-04T20:00:00Z'),
            titleKo: '코스닥 매도 사이드카 발동 외국인 선물 투매',
            topic: 'market_structure',
            eventKey: null,
        });
        const incoming: IssueClusterArticle = {
            id: 'late-2',
            outlet: 'outlet-late-2',
            publishedAt: new Date('2026-12-05T16:00:00Z'),
            titleKo: '코스닥 매도 사이드카 발동, 개인 저가 매수 확대',
            topic: 'market_structure',
            eventKey: null,
        };
        const attachedAt = (articles: IssueClusterArticle[]) =>
            clusterIssueArticles(
                [
                    {
                        id: 'issue-late',
                        eventKey: null,
                        titleKo: '코스닥 매도 사이드카 발동 외국인 선물 투매',
                        topic: 'market_structure',
                        firstSeen: new Date('2026-12-04T00:00:00Z'),
                        articles,
                    },
                ],
                [incoming],
                { market: 'kr' }
            ).map(c => c.issueId);

        // 첫 기사 40시간 뒤지만 마지막 기사 20시간 뒤라 붙는다. 기사가 없어 첫 기사 시각이 기준이면 24시간을 넘겨 새 묶음이 된다.
        expect(attachedAt([stored()])).toEqual(['issue-late']);
        expect(attachedAt([])).toEqual(['issue-late', null]);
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

describe('clusterIssueArticles: 합치기 단계(market 지정)', () => {
    /**
     * 2026-12-04 코스닥 매도 사이드카 날의 기사 모양. 같은 사건인데 첫 기사 제목이 엉뚱해(노조 파업) 새 기사의 제목이 저장된
     * 이슈 제목과 안 닮은 경우를 만든다: 저장된 이슈의 나머지 기사는 같은 사건 키로 이어졌고, 새 기사 둘은 키가 없다.
     */
    const sidecar = (
        id: string,
        publishedAt: string,
        titleKo: string,
        eventKey: string | null = null
    ): IssueClusterArticle => ({
        id,
        outlet: `outlet-${id}`,
        publishedAt: new Date(publishedAt),
        titleKo,
        topic: 'market_structure',
        eventKey,
    });
    const storedArticles = (): IssueClusterArticle[] => [
        sidecar(
            's1',
            '2026-12-04T05:00:00Z',
            '삼성전자 노조 파업 결의 임박',
            'kr-x'
        ),
        sidecar(
            's2',
            '2026-12-04T05:10:00Z',
            '코스닥 매도 사이드카 발동…장중 5% 가까이 급락',
            'kr-x'
        ),
        sidecar(
            's3',
            '2026-12-04T05:15:00Z',
            '코스피 매도 사이드카 발동, 외국인 선물 투매',
            'kr-x'
        ),
    ];
    const freshArticles = (): IssueClusterArticle[] => [
        sidecar(
            'n1',
            '2026-12-04T05:20:00Z',
            '코스닥 급락에 매도 사이드카 발동 외국인 선물 투매'
        ),
        sidecar(
            'n2',
            '2026-12-04T05:30:00Z',
            '코스닥 장중 급락, 매도 사이드카 발동 5% 가까이'
        ),
    ];
    const storedIssue = (
        id: string,
        articles: IssueClusterArticle[]
    ): OpenIssueForClustering => ({
        id,
        eventKey: 'kr-x',
        titleKo: articles[0].titleKo,
        topic: 'market_structure',
        firstSeen: articles[0].publishedAt,
        articles,
    });
    const ids = (articles: readonly IssueClusterArticle[]) =>
        articles.map(a => a.id);

    it('market을 주면 새 묶음이 같은 사건의 저장된 이슈에 합쳐진다', () => {
        const clusters = clusterIssueArticles(
            [storedIssue('issue-1', storedArticles())],
            freshArticles(),
            { market: 'kr' }
        );

        expect(clusters).toHaveLength(1);
        expect(clusters[0].issueId).toBe('issue-1');
        expect(ids(clusters[0].newArticles)).toEqual(['n1', 'n2']);
        expect(ids(clusters[0].articles)).toEqual([
            's1',
            's2',
            's3',
            'n1',
            'n2',
        ]);
    });

    it('market을 안 주면 예전 동작대로 합치지 않는다', () => {
        const clusters = clusterIssueArticles(
            [storedIssue('issue-1', storedArticles())],
            freshArticles()
        );

        expect(clusters.map(c => c.issueId)).toEqual(['issue-1', null, null]);
    });

    it('저장된 이슈가 없으면 새 묶음끼리 합쳐 가장 이른 묶음으로 모은다', () => {
        const clusters = clusterIssueArticles(
            [],
            [...storedArticles(), ...freshArticles()],
            { market: 'kr' }
        );

        expect(clusters).toHaveLength(1);
        expect(clusters[0].issueId).toBeNull();
        expect(ids(clusters[0].newArticles)).toEqual([
            's1',
            's2',
            's3',
            'n1',
            'n2',
        ]);
    });

    it('저장된 이슈끼리는 합치지 않고 onStoredMerge로만 알린다', () => {
        const first = storedArticles();
        const second = freshArticles().map(a => ({ ...a, eventKey: 'kr-y' }));
        const onStoredMerge = vi.fn();

        const clusters = clusterIssueArticles(
            [
                storedIssue('issue-1', first),
                {
                    ...storedIssue('issue-2', second),
                    eventKey: 'kr-y',
                },
            ],
            [],
            { market: 'kr', onStoredMerge }
        );

        expect(clusters.map(c => c.issueId)).toEqual(['issue-1', 'issue-2']);
        expect(clusters.every(c => c.newArticles.length === 0)).toBe(true);
        expect(onStoredMerge).toHaveBeenCalledExactlyOnceWith([
            'issue-1',
            'issue-2',
        ]);
    });

    it('저장된 이슈 둘과 새 묶음이 한 그룹이면 새 묶음은 이른 저장 이슈에만 붙는다', () => {
        const second = storedArticles().map(a => ({
            ...a,
            id: `${a.id}-b`,
            eventKey: 'kr-y',
        }));
        const onStoredMerge = vi.fn();

        const clusters = clusterIssueArticles(
            [
                storedIssue('issue-1', storedArticles()),
                { ...storedIssue('issue-2', second), eventKey: 'kr-y' },
            ],
            freshArticles(),
            { market: 'kr', onStoredMerge }
        );

        expect(clusters.map(c => c.issueId)).toEqual(['issue-1', 'issue-2']);
        expect(ids(clusters[0].newArticles)).toEqual(['n1', 'n2']);
        expect(clusters[1].newArticles).toEqual([]);
        expect(onStoredMerge).toHaveBeenCalledWith(['issue-1', 'issue-2']);
    });

    it('저장된 이슈가 하나뿐인 그룹이나 새 묶음끼리의 그룹은 onStoredMerge를 부르지 않는다', () => {
        const onStoredMerge = vi.fn();

        clusterIssueArticles(
            [storedIssue('issue-1', storedArticles())],
            freshArticles(),
            { market: 'kr', onStoredMerge }
        );
        clusterIssueArticles([], [...storedArticles(), ...freshArticles()], {
            market: 'kr',
            onStoredMerge,
        });

        expect(onStoredMerge).not.toHaveBeenCalled();
    });

    it('합치기 단계에는 사건 키가 있는 값만 중복 없이 넘기고 기사 없는 열린 이슈는 빼고 넘긴다', () => {
        const [first, second] = freshArticles();
        const lonely = sidecar(
            'lonely',
            '2026-12-04T05:40:00Z',
            '전혀 다른 일본 증시 소식',
            'jp-lonely-2026-12'
        );

        clusterIssueArticles(
            [
                storedIssue('issue-1', storedArticles()),
                {
                    id: 'issue-empty',
                    eventKey: 'kr-empty',
                    titleKo: '기사가 없는 이슈',
                    topic: 'market_structure',
                    firstSeen: new Date('2026-12-04T04:00:00Z'),
                    articles: [],
                },
            ],
            [first, second, lonely],
            { market: 'kr' }
        );

        expect(core.mergeIssueClusters).toHaveBeenCalledWith(
            [
                {
                    id: 'issue-1',
                    articles: storedArticles().map(({ titleKo, topic }) => ({
                        titleKo,
                        topic,
                    })),
                    firstSeenAt: '2026-12-04T05:00:00.000Z',
                    lastSeenAt: '2026-12-04T05:15:00.000Z',
                    eventKeys: ['kr-x'],
                },
                {
                    id: 'new-2',
                    articles: [first, second].map(({ titleKo, topic }) => ({
                        titleKo,
                        topic,
                    })),
                    firstSeenAt: '2026-12-04T05:20:00.000Z',
                    lastSeenAt: '2026-12-04T05:30:00.000Z',
                    eventKeys: [],
                },
                {
                    id: 'new-3',
                    articles: [
                        { titleKo: lonely.titleKo, topic: lonely.topic },
                    ],
                    firstSeenAt: '2026-12-04T05:40:00.000Z',
                    lastSeenAt: '2026-12-04T05:40:00.000Z',
                    eventKeys: ['jp-lonely-2026-12'],
                },
            ],
            'kr'
        );
    });

    it('48시간보다 오래된 저장 이슈는 같은 사건 키여도 새 기사를 받지 않는다(market 지정)', () => {
        const old = storedArticles().map(a => ({
            ...a,
            publishedAt: new Date(a.publishedAt.getTime() - 72 * 3600_000),
        }));
        const fresh = [
            sidecar(
                'n1',
                '2026-12-04T05:20:00Z',
                '코스닥 매도 사이드카 발동',
                'kr-x'
            ),
        ];

        const withMarket = clusterIssueArticles(
            [storedIssue('issue-1', old)],
            fresh,
            { market: 'kr' }
        );
        const withoutMarket = clusterIssueArticles(
            [storedIssue('issue-1', old)],
            fresh
        );

        expect(withMarket.map(c => c.issueId)).toEqual(['issue-1', null]);
        expect(withoutMarket.map(c => c.issueId)).toEqual(['issue-1']);
    });
});

describe('clusterIssueArticles: 기사가 이어지지 않은 열린 이슈', () => {
    it('기사 없는 열린 이슈가 있어도 던지지 않고 새 기사는 새 묶음이 된다', () => {
        const incoming = article({
            publishedAt: '2026-11-13T11:08:37Z',
            eventKey: 'us-ppi-2026-11',
        });

        const clusters = clusterIssueArticles(
            [
                {
                    id: 'issue-empty',
                    eventKey: null,
                    titleKo: '저장된 이슈 제목',
                    topic: 'macro_surprise',
                    firstSeen: new Date('2026-11-13T10:00:00Z'),
                    articles: [],
                },
            ],
            [incoming]
        );

        expect(clusters.map(c => c.issueId)).toEqual(['issue-empty', null]);
        expect(clusters[1].newArticles).toEqual([incoming]);
    });

    it('기사 없는 열린 이슈에도 저장된 주제와 사건 키로 새 기사가 이어진다', () => {
        const incoming = article({
            publishedAt: '2026-11-13T11:08:37Z',
            eventKey: 'us-ppi-2026-11',
        });

        const clusters = clusterIssueArticles(
            [
                {
                    id: 'issue-empty',
                    eventKey: 'us-ppi-2026-11',
                    titleKo: '저장된 이슈 제목',
                    topic: 'macro_surprise',
                    firstSeen: new Date('2026-11-13T10:00:00Z'),
                    articles: [],
                },
            ],
            [incoming]
        );

        expect(clusters).toHaveLength(1);
        expect(clusters[0].issueId).toBe('issue-empty');
        expect(clusters[0].newArticles).toEqual([incoming]);
    });
});
