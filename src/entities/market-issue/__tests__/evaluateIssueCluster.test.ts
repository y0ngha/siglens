import type { MarketIssueReactionMetric } from '@y0ngha/siglens-core';
import type { IssueCluster } from '../lib/clusterIssueArticles';
import {
    evaluateIssueCluster,
    pickEvaluationAnchor,
} from '../lib/evaluateIssueCluster';
import type { ReactionPoint } from '../lib/measureIssueReactions';
import type { ScheduledRelease } from '../lib/scheduledReleases';
import type { IssueClusterArticle, MarketIssueRecord } from '../model';

const MIN = 60_000;
const NOW = new Date('2026-12-10T15:00:00Z');
const minutesAgo = (minutes: number): Date =>
    new Date(NOW.getTime() - minutes * MIN);

let nextId = 0;
function article(
    overrides: Partial<IssueClusterArticle> & { minutesAgo: number }
): IssueClusterArticle {
    nextId += 1;
    const { minutesAgo: ago, ...rest } = overrides;
    return {
        id: `news-${nextId}`,
        outlet: 'Reuters',
        titleKo: `제목 ${nextId}`,
        topic: 'macro_surprise',
        eventKey: null,
        publishedAt: minutesAgo(ago),
        ...rest,
    };
}

const cluster = (
    articles: IssueClusterArticle[],
    options: { issueId?: string; newArticles?: IssueClusterArticle[] } = {}
): IssueCluster => ({
    issueId: options.issueId ?? null,
    articles,
    newArticles: options.newArticles ?? articles,
});

function issueRecord(
    overrides: Partial<MarketIssueRecord> = {}
): MarketIssueRecord {
    return {
        id: 'issue-1',
        slug: 'us-cpi-november-2026-20261210',
        market: 'us',
        topic: 'macro_surprise',
        eventKey: 'us-cpi-november-2026',
        titleKo: '11월 물가 상승세 둔화',
        summaryKo: null,
        stage: 'start',
        status: 'published',
        scheduled: false,
        firstSeen: minutesAgo(200).toISOString(),
        lastSeen: minutesAgo(30).toISOString(),
        articleCount: 5,
        outletCount: 4,
        reaction: [],
        verification: {
            verdict: 'pass',
            reasons: [],
            briefVerified: false,
            peak: 1,
        },
        indexable: false,
        createdAt: minutesAgo(200).toISOString(),
        updatedAt: minutesAgo(30).toISOString(),
        ...overrides,
    };
}

/** 보도 60분 전 슬롯과 보도 60분 뒤 슬롯만 가진 시계열: 기준 100에서 `end`로 움직인다. */
function moved(anchor: Date, end: number, base = 100): ReactionPoint[] {
    const point = (offsetMin: number, price: number): ReactionPoint => {
        const slotAt = new Date(anchor.getTime() + offsetMin * MIN);
        return { slotAt, price, quoteAt: slotAt };
    };
    return [point(-75, base), point(0, base), point(60, end)];
}

const series = (
    anchor: Date,
    moves: Partial<Record<MarketIssueReactionMetric, number>>
): Partial<Record<MarketIssueReactionMetric, ReactionPoint[]>> =>
    Object.fromEntries(
        Object.entries(moves).map(([metric, end]) => [
            metric,
            moved(anchor, end),
        ])
    );

describe('pickEvaluationAnchor', () => {
    it('새 묶음은 6시간 창 안의 첫 기사 시각이다', () => {
        const first = article({ minutesAgo: 200 });
        const later = article({ minutesAgo: 20 });

        expect(
            pickEvaluationAnchor(cluster([first, later]), null, NOW)
        ).toEqual(first.publishedAt);
    });

    it('6시간 창 밖의 기사는 기준에서 뺀다', () => {
        const outside = article({ minutesAgo: 6 * 60 + 1 });
        const inside = article({ minutesAgo: 6 * 60 });

        expect(
            pickEvaluationAnchor(cluster([outside, inside]), null, NOW)
        ).toEqual(inside.publishedAt);
    });

    it('창 안에 기사가 없는 새 묶음은 판정하지 않는다', () => {
        expect(
            pickEvaluationAnchor(
                cluster([article({ minutesAgo: 7 * 60 })]),
                null,
                NOW
            )
        ).toBeNull();
    });

    it('후보 이슈도 새 묶음과 같은 6시간 창을 쓴다', () => {
        const old = article({ minutesAgo: 100 });
        const candidate = issueRecord({ status: 'candidate' });

        expect(
            pickEvaluationAnchor(
                cluster([old], { issueId: 'issue-1', newArticles: [] }),
                candidate,
                NOW
            )
        ).toEqual(old.publishedAt);
    });

    it('발행된 이슈는 최근 기사가 있어도 저장된 첫 보도 시각을 기준으로 삼는다', () => {
        const stale = article({ minutesAgo: 121 });
        const recent = article({ minutesAgo: 90 });
        const latest = article({ minutesAgo: 10 });
        const stored = issueRecord();

        expect(
            pickEvaluationAnchor(
                cluster([stale, recent, latest], {
                    issueId: 'issue-1',
                    newArticles: [],
                }),
                stored,
                NOW
            )
        ).toEqual(new Date(stored.firstSeen));
    });

    it('발행된 이슈는 새 기사가 없고 2시간이 지났으면 판정하지 않는다', () => {
        expect(
            pickEvaluationAnchor(
                cluster([article({ minutesAgo: 121 })], {
                    issueId: 'issue-1',
                    newArticles: [],
                }),
                issueRecord(),
                NOW
            )
        ).toBeNull();
    });

    it('발행된 이슈에 2시간보다 오래된 새 기사가 들어와도 기준은 저장된 첫 보도 시각이다', () => {
        const late = article({ minutesAgo: 180 });
        const stored = issueRecord();

        expect(
            pickEvaluationAnchor(
                cluster([late], { issueId: 'issue-1', newArticles: [late] }),
                stored,
                NOW
            )
        ).toEqual(new Date(stored.firstSeen));
    });

    it('발행 시각이 정확히 지금인 기사는 기준에 든다', () => {
        const atNow = article({ minutesAgo: 0 });

        expect(pickEvaluationAnchor(cluster([atNow]), null, NOW)).toEqual(NOW);
    });

    it('발행된 이슈는 정확히 2시간 전 기사까지 반응이 쌓이는 중으로 본다', () => {
        const stored = issueRecord();

        expect(
            pickEvaluationAnchor(
                cluster([article({ minutesAgo: 120 })], {
                    issueId: 'issue-1',
                    newArticles: [],
                }),
                stored,
                NOW
            )
        ).toEqual(new Date(stored.firstSeen));
    });

    it('발행 시각이 지금보다 뒤인 기사는 무시한다', () => {
        expect(
            pickEvaluationAnchor(
                cluster([article({ minutesAgo: -5 })]),
                null,
                NOW
            )
        ).toBeNull();
    });
});

describe('evaluateIssueCluster', () => {
    const anchor = minutesAgo(90);
    const noReleases: ScheduledRelease[] = [];

    const threeOutlets = (extra: Partial<IssueClusterArticle> = {}) => [
        article({ minutesAgo: 90, outlet: 'Reuters', ...extra }),
        article({
            minutesAgo: 80,
            outlet: 'Bloomberg Markets and Finance',
            ...extra,
        }),
        article({ minutesAgo: 70, outlet: 'WSJ', ...extra }),
    ];

    it('서로 다른 매체 3곳과 지수 선물 반응이 기준을 넘으면 통과한다', () => {
        const decision = evaluateIssueCluster({
            market: 'us',
            cluster: cluster(threeOutlets()),
            issue: null,
            anchor,
            releases: noReleases,
            series: series(anchor, { index_futures: 98.5 }),
            now: NOW,
        });

        expect(decision.evaluation.verdict).toBe('pass');
        expect(decision.evaluation.reasons).toContain(
            'reaction_over_threshold'
        );
        expect(decision.reactions).toHaveLength(1);
        expect(decision.reactions[0]?.value).toBeCloseTo(-1.5, 9);
    });

    it('CNBC 하위 브랜드 세 곳은 한 매체라 반응이 커도 통과하지 못한다', () => {
        const brands = ['CNBC', 'CNBC Television', 'CNBC International TV'];
        const decision = evaluateIssueCluster({
            market: 'us',
            cluster: cluster(
                brands.map((outlet, i) =>
                    article({ minutesAgo: 90 - i * 10, outlet })
                )
            ),
            issue: null,
            anchor,
            releases: noReleases,
            series: series(anchor, { index_futures: 98.5 }),
            now: NOW,
        });

        expect(decision.evaluation.verdict).toBe('reject');
        expect(decision.evaluation.reasons).toContain(
            'outlets_below_minimum:1'
        );
        expect(decision.outletCount).toBe(1);
    });

    it('반응이 기준에 못 미치면 기각한다', () => {
        const decision = evaluateIssueCluster({
            market: 'us',
            cluster: cluster(threeOutlets()),
            issue: null,
            anchor,
            releases: noReleases,
            series: series(anchor, { index_futures: 100.3 }),
            now: NOW,
        });

        expect(decision.evaluation.verdict).toBe('reject');
    });

    it('사건 키가 CPI를 가리키면 반응 없이도 예정 일정으로 통과한다', () => {
        const release: ScheduledRelease = {
            at: new Date('2026-12-10T13:30:00Z'),
            kind: 'cpi',
        };
        const decision = evaluateIssueCluster({
            market: 'us',
            cluster: cluster(
                threeOutlets({ eventKey: 'us-cpi-november-2026' })
            ),
            issue: null,
            anchor,
            releases: [release],
            series: series(anchor, { index_futures: 100.1 }),
            now: NOW,
        });

        expect(decision.evaluation.verdict).toBe('pass');
        expect(decision.scheduled).toBe(true);
        expect(decision.evaluation.reasons).toContain('scheduled_event');
    });

    it('주제만 맞고 사건 키가 일정을 가리키지 않으면 일정으로 통과하지 못한다', () => {
        const release: ScheduledRelease = {
            at: new Date('2026-12-10T13:30:00Z'),
            kind: 'cpi',
        };
        const decision = evaluateIssueCluster({
            market: 'us',
            cluster: cluster(threeOutlets({ eventKey: 'us-ppi-2026-11' })),
            issue: null,
            anchor,
            releases: [release],
            series: series(anchor, { index_futures: 100.1 }),
            now: NOW,
        });

        expect(decision.scheduled).toBe(false);
        expect(decision.evaluation.verdict).toBe('reject');
    });

    it('제도 변경은 감독기관 발행 기사가 있으면 반응 없이 공식 출처로 통과한다', () => {
        const withExchange = [
            article({
                minutesAgo: 90,
                outlet: 'SEC',
                topic: 'market_structure',
            }),
            article({
                minutesAgo: 80,
                outlet: 'Reuters',
                topic: 'market_structure',
            }),
            article({
                minutesAgo: 70,
                outlet: 'WSJ',
                topic: 'market_structure',
            }),
        ];
        const decision = evaluateIssueCluster({
            market: 'us',
            cluster: cluster(withExchange),
            issue: null,
            anchor,
            releases: noReleases,
            series: {},
            now: NOW,
        });

        expect(decision.evaluation.verdict).toBe('pass');
        expect(decision.evaluation.reasons).toContain('official_source');
    });

    it('제도 변경이라도 거래소·감독기관 발행 기사가 없으면 공식 출처가 아니다', () => {
        const mediaOnly = threeOutlets({ topic: 'market_structure' });
        const decision = evaluateIssueCluster({
            market: 'us',
            cluster: cluster(mediaOnly),
            issue: null,
            anchor,
            releases: noReleases,
            series: series(anchor, { index_futures: 100.1 }),
            now: NOW,
        });

        expect(decision.evaluation.verdict).toBe('reject');
    });

    it('다른 주제 묶음에 거래소 발행 기사가 있어도 공식 출처로 치지 않는다', () => {
        const decision = evaluateIssueCluster({
            market: 'us',
            cluster: cluster([
                article({ minutesAgo: 90, outlet: 'SEC', topic: 'fiscal' }),
                article({ minutesAgo: 80, outlet: 'Reuters', topic: 'fiscal' }),
                article({ minutesAgo: 70, outlet: 'WSJ', topic: 'fiscal' }),
            ]),
            issue: null,
            anchor,
            releases: noReleases,
            series: {},
            now: NOW,
        });

        expect(decision.evaluation.reasons).not.toContain('official_source');
    });

    it('닫힌 시장의 사건은 후보로 두고 비트코인만 읽는다', () => {
        const decision = evaluateIssueCluster({
            market: 'us',
            cluster: cluster(threeOutlets()),
            issue: null,
            anchor,
            releases: noReleases,
            series: series(anchor, { btc: 100.5 }),
            now: NOW,
        });

        expect(decision.evaluation.verdict).toBe('candidate');
    });

    it('발행된 이슈는 저장된 peak을 previous로 받아 반응이 1.5배를 넘으면 확대한다', () => {
        const decision = evaluateIssueCluster({
            market: 'us',
            cluster: cluster(
                threeOutlets({ eventKey: 'us-cpi-november-2026' }),
                {
                    issueId: 'issue-1',
                }
            ),
            issue: issueRecord(),
            anchor,
            releases: noReleases,
            series: series(anchor, { index_futures: 98.5 }),
            now: NOW,
        });

        expect(decision.evaluation.verdict).toBe('pass');
        expect(decision.evaluation.stage).toBe('escalate');
        expect(decision.evaluation.stageChanged).toBe(true);
    });

    it('저장된 peak의 절반 아래로 가라앉으면 완화한다', () => {
        const decision = evaluateIssueCluster({
            market: 'us',
            cluster: cluster(threeOutlets(), { issueId: 'issue-1' }),
            issue: issueRecord({
                verification: {
                    verdict: 'pass',
                    reasons: [],
                    briefVerified: false,
                    peak: 4,
                },
            }),
            anchor,
            releases: noReleases,
            series: series(anchor, { index_futures: 99.2 }),
            now: NOW,
        });

        expect(decision.evaluation.stage).toBe('ease');
    });

    it('peak이 없는 옛 행은 0으로 읽어 같은 국면을 유지한다', () => {
        const decision = evaluateIssueCluster({
            market: 'us',
            cluster: cluster(threeOutlets(), { issueId: 'issue-1' }),
            issue: issueRecord({
                verification: {
                    verdict: 'pass',
                    reasons: [],
                    briefVerified: false,
                },
            }),
            anchor,
            releases: noReleases,
            series: series(anchor, { index_futures: 98.5 }),
            now: NOW,
        });

        expect(decision.evaluation.verdict).toBe('pass');
    });

    it('후보 이슈는 previous 없이 처음부터 판정한다(반응이 없으면 지속으로 통과하지 않는다)', () => {
        const decision = evaluateIssueCluster({
            market: 'us',
            cluster: cluster(threeOutlets(), { issueId: 'issue-1' }),
            issue: issueRecord({ status: 'candidate' }),
            anchor,
            releases: noReleases,
            series: series(anchor, { index_futures: 100.1 }),
            now: NOW,
        });

        expect(decision.evaluation.verdict).toBe('reject');
        expect(decision.evaluation.reasons).not.toContain('continuing_issue');
    });

    it('대표 사건 키는 저장된 키를, 마지막 기사 시각과 매체 수는 묶음 전체를 따른다', () => {
        const decision = evaluateIssueCluster({
            market: 'us',
            cluster: cluster(threeOutlets({ eventKey: 'us-cpi-2026-11' }), {
                issueId: 'issue-1',
            }),
            issue: issueRecord({ eventKey: 'stored-key-2026-11' }),
            anchor,
            releases: noReleases,
            series: {},
            now: NOW,
        });

        expect(decision.eventKey).toBe('stored-key-2026-11');
        expect(decision.outletCount).toBe(3);
        expect(decision.lastSeen).toEqual(minutesAgo(70));
        expect(decision.anchor).toEqual(anchor);
    });

    it('6시간보다 오래된 기사는 매체 게이트에서 core가 뺀다', () => {
        const decision = evaluateIssueCluster({
            market: 'us',
            cluster: cluster([
                article({ minutesAgo: 7 * 60, outlet: 'Reuters' }),
                article({ minutesAgo: 7 * 60 - 5, outlet: 'WSJ' }),
                article({ minutesAgo: 30, outlet: 'Bloomberg' }),
            ]),
            issue: null,
            anchor: minutesAgo(30),
            releases: noReleases,
            series: series(minutesAgo(30), { index_futures: 98.5 }),
            now: NOW,
        });

        expect(decision.evaluation.reasons).toContain(
            'outlets_below_minimum:1'
        );
    });
});

describe('evaluateIssueCluster: 한국 시장', () => {
    const anchor = minutesAgo(90);
    const krArticles = (): IssueClusterArticle[] => [
        article({
            minutesAgo: 90,
            outlet: '한국경제',
            topic: 'financial_system',
        }),
        article({
            minutesAgo: 80,
            outlet: '매일경제',
            topic: 'financial_system',
        }),
        article({
            minutesAgo: 70,
            outlet: '연합뉴스',
            topic: 'financial_system',
        }),
    ];

    it('코스피가 1% 넘게 움직이면 한국 판정으로 통과한다', () => {
        const decision = evaluateIssueCluster({
            market: 'kr',
            cluster: cluster(krArticles()),
            issue: null,
            anchor,
            releases: [],
            series: series(anchor, { kospi: 98.5 }),
            now: NOW,
        });

        expect(decision.evaluation.verdict).toBe('pass');
        expect(decision.reactions.map(r => r.metric)).toEqual(['kospi']);
    });

    it('같은 코스피 -0.9%는 미국 판정에는 의미 없는 값이라 기각이고, 한국 임계값에도 못 미친다', () => {
        const decision = evaluateIssueCluster({
            market: 'kr',
            cluster: cluster(krArticles()),
            issue: null,
            anchor,
            releases: [],
            series: series(anchor, { kospi: 99.1 }),
            now: NOW,
        });

        expect(decision.evaluation.verdict).toBe('reject');
    });

    it('미국 판정은 코스피 반응을 무시한다(한국 한 지표로 미국 이슈가 통과하지 않는다)', () => {
        const decision = evaluateIssueCluster({
            market: 'us',
            cluster: cluster(krArticles()),
            issue: null,
            anchor,
            releases: [],
            series: series(anchor, { kospi: 95 }),
            now: NOW,
        });

        expect(decision.evaluation.verdict).not.toBe('pass');
        expect(decision.reactions).toEqual([]);
    });

    it('금통위 일정에 기댄 통화정책 묶음은 반응 없이 통과한다', () => {
        const bokAt = new Date(NOW.getTime() - 120 * MIN);
        const decision = evaluateIssueCluster({
            market: 'kr',
            cluster: cluster(
                krArticles().map(item => ({
                    ...item,
                    topic: 'monetary_policy' as const,
                    eventKey: 'bok-rate-decision-2026-12',
                }))
            ),
            issue: null,
            anchor,
            releases: [{ at: bokAt, kind: 'bok' }],
            series: {},
            now: NOW,
        });

        expect(decision.scheduled).toBe(true);
        expect(decision.evaluation.verdict).toBe('pass');
    });
});
