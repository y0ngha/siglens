import { describe, expect, it } from 'vitest';
import {
    matchIssueOdds,
    sameIssueOddsLinks,
    tokensOf,
    type IssueOddsIssue,
} from '@/entities/market-expectations/lib/issueOddsMatch';
import {
    ISSUE_ODDS_MAX_LINKS,
    ISSUE_ODDS_MIN_VOLUME_24H_USD,
} from '@/shared/config/marketExpectations';
import { expectation, FIXTURE_NOW } from '../fixtures/displayFixtures';

const YES_NO = [
    { key: 'yes', label: 'Yes', prob: 0.1 },
    { key: 'no', label: 'No', prob: 0.9 },
];

function odds(
    subject: string,
    question: string | null,
    overrides: Parameters<typeof expectation>[0] = {}
) {
    return expectation({
        family: 'event_odds',
        subject,
        question,
        outcomes: YES_NO,
        resolvesAt: '2027-01-01T04:59:00.000Z',
        liquidity: {
            volume24hUsd: 500_000,
            openInterest: 1_000_000,
            spread: 0.01,
        },
        ...overrides,
    });
}

const SHUTDOWN_MARKET = odds(
    'event-shutdown:2026-12-12',
    'Government shutdown on Dec 12, 2026?'
);
const TARIFF_MARKET = odds(
    'event-tariffs:2026-12',
    'Will Trump order more tariffs in Dec 2026?'
);
const IRAN_MARKET = odds(
    'event:will-the-us-invade-iran-before-2027',
    'Will the U.S. invade Iran before 2027?',
    { source: 'polymarket' }
);

/** 이슈의 활동 기간(첫 보도 ~ 마지막 보도). */
const ACTIVE = {
    firstSeen: '2026-12-09T00:00:00.000Z',
    lastSeen: '2026-12-10T10:00:00.000Z',
} as const;

const SHUTDOWN_ISSUE: IssueOddsIssue = {
    slug: 'us-government-shutdown-20261210',
    titleKo: '미국 연방정부 셧다운 위기',
    eventKey: 'us-government-shutdown-2026',
    topic: 'fiscal',
    ...ACTIVE,
};

const link = (
    market: ReturnType<typeof odds>,
    issue: IssueOddsIssue = SHUTDOWN_ISSUE
) => matchIssueOdds(issue, [market], FIXTURE_NOW).map(entry => entry.subject);

describe('tokensOf', () => {
    it('숫자·짧은 낱말·불용어를 빼고 복수형 s를 걷는다', () => {
        expect([
            ...tokensOf('Will Trump order more tariffs in Dec 2026?'),
        ]).toEqual(['trump', 'order', 'tariff']);
    });

    it('영어가 아닌 문자는 낱말로 세지 않는다', () => {
        expect(tokensOf('셧다운 위기').size).toBe(0);
    });
});

describe('matchIssueOdds', () => {
    it('사건 키가 질문과 낱말 둘 이상(정부, 셧다운) 겹치면 이어 주고 원래 질문을 싣는다', () => {
        expect(
            matchIssueOdds(SHUTDOWN_ISSUE, [SHUTDOWN_MARKET], FIXTURE_NOW)
        ).toEqual([
            {
                source: 'kalshi',
                subject: 'event-shutdown:2026-12-12',
                question: 'Government shutdown on Dec 12, 2026?',
                score: 2,
            },
        ]);
    });

    it('낱말이 하나만 겹치는 시장은 잇지 않는다(다른 관세 이야기일 수 있다)', () => {
        const tariffIssue: IssueOddsIssue = {
            slug: 'us-tariffs-china-20261210',
            titleKo: '중국 반도체 수출 규제',
            eventKey: 'us-tariffs-china-2026-12',
            topic: 'tariffs',
            ...ACTIVE,
        };

        expect(link(TARIFF_MARKET, tariffIssue)).toEqual([]);
    });

    it('제목의 한국어 낱말(트럼프, 관세)이 영어 낱말로 바뀌어 겹침에 더해진다', () => {
        const tariffIssue: IssueOddsIssue = {
            slug: 'trump-tariffs-20261210',
            titleKo: '트럼프 관세 부과 확대',
            eventKey: 'us-tariffs-2026-12',
            topic: 'tariffs',
            ...ACTIVE,
        };

        expect(link(TARIFF_MARKET, tariffIssue)).toEqual([
            'event-tariffs:2026-12',
        ]);
    });

    it('사건 키가 없고 표에 없는 제목이면 아무것도 잇지 않는다', () => {
        expect(
            link(SHUTDOWN_MARKET, {
                ...SHUTDOWN_ISSUE,
                eventKey: null,
                titleKo: '시장 변동성 확대',
            })
        ).toEqual([]);
    });

    it('통화정책·지표 서프라이즈 이슈는 사건 확률을 붙이지 않는다(시장 기대 화면의 금리·지표 줄이 잇는다)', () => {
        expect(
            link(SHUTDOWN_MARKET, {
                ...SHUTDOWN_ISSUE,
                topic: 'monetary_policy',
            })
        ).toEqual([]);
        expect(
            link(SHUTDOWN_MARKET, {
                ...SHUTDOWN_ISSUE,
                topic: 'macro_surprise',
            })
        ).toEqual([]);
    });

    describe('시장 자격', () => {
        it('24시간 거래액이 하한 미만이면 잇지 않고 하한이면 잇는다', () => {
            const below = odds(
                'event-shutdown:2026-12-12',
                SHUTDOWN_MARKET.question,
                {
                    liquidity: {
                        volume24hUsd: ISSUE_ODDS_MIN_VOLUME_24H_USD - 1,
                        openInterest: 1_000_000,
                        spread: 0.01,
                    },
                }
            );
            const atFloor = odds(
                'event-shutdown:2026-12-12',
                SHUTDOWN_MARKET.question,
                {
                    liquidity: {
                        volume24hUsd: ISSUE_ODDS_MIN_VOLUME_24H_USD,
                        openInterest: 1_000_000,
                        spread: 0.01,
                    },
                }
            );

            expect(link(below)).toEqual([]);
            expect(link(atFloor)).toEqual(['event-shutdown:2026-12-12']);
        });

        it('거래액을 모르면 하한을 못 넘은 것으로 본다', () => {
            expect(
                link(
                    odds(
                        'event-shutdown:2026-12-12',
                        SHUTDOWN_MARKET.question,
                        {
                            liquidity: {
                                volume24hUsd: null,
                                openInterest: null,
                                spread: null,
                            },
                        }
                    )
                )
            ).toEqual([]);
        });

        it.each([
            ['얇은 시장', { quality: 'thin' as const }],
            ['대표가 아닌 시장', { primary: false }],
            ['분포가 없는 시장', { outcomes: null }],
            [
                '이미 결과가 정해진 시장',
                { resolvesAt: '2026-12-01T00:00:00.000Z' },
            ],
            ['사건 확률이 아닌 시장', { family: 'macro_print' as const }],
        ])('%s은 잇지 않는다', (_name, overrides) => {
            expect(
                link(
                    odds(
                        'event-shutdown:2026-12-12',
                        SHUTDOWN_MARKET.question,
                        overrides
                    )
                )
            ).toEqual([]);
        });

        it('질문 문장이 없는 시장은 잇지 않는다(원래 질문을 보여 줄 수 없다)', () => {
            expect(link(odds('event-shutdown:2026-12-12', null))).toEqual([]);
        });

        it('결과 시각을 모르는 시장은 아직 열린 것으로 본다', () => {
            expect(
                link(
                    odds(
                        'event-shutdown:2026-12-12',
                        SHUTDOWN_MARKET.question,
                        {
                            resolvesAt: null,
                        }
                    )
                )
            ).toEqual(['event-shutdown:2026-12-12']);
        });
    });

    describe('이슈 특정 낱말과 날짜', () => {
        const trumpMarket = odds(
            'event:trump-china-deal',
            'Will Trump and China reach a government deal?',
            { source: 'polymarket' }
        );
        const dealIssue: IssueOddsIssue = {
            slug: 'trump-china-gov-20261210',
            titleKo: '트럼프 중국 정부 협상',
            eventKey: 'trump-china-government-deal-2026',
            topic: 'trade',
            ...ACTIVE,
        };

        it('어느 이슈에나 나오는 낱말(트럼프, 중국, 정부, 합의) 둘만 겹치면 잇지 않는다', () => {
            expect(link(trumpMarket, dealIssue)).toEqual([]);
        });

        it('정부 하나만 겹치면 잇지 않는다', () => {
            expect(
                link(
                    odds('event:gov', 'Will the government change course?', {
                        source: 'polymarket',
                    })
                )
            ).toEqual([]);
        });

        it('겹친 낱말이 제목에서만 나오고 사건 키에는 없으면 잇지 않는다', () => {
            const titleOnly: IssueOddsIssue = {
                slug: 'bank-run-20261210',
                titleKo: '트럼프 관세 이란 정부 발언',
                eventKey: 'us-regional-bank-run-2026-12',
                topic: 'financial_system',
                ...ACTIVE,
            };

            expect(
                link(
                    odds(
                        'event:tariff-iran',
                        'Will Trump order tariffs on Iran?',
                        { source: 'polymarket' }
                    ),
                    titleOnly
                )
            ).toEqual([]);
        });

        it('날짜가 정해진 시장의 결과 시각이 이슈 활동 기간 + 30일을 넘으면 잇지 않는다', () => {
            const inside = odds(
                'event-shutdown:2026-12-12',
                SHUTDOWN_MARKET.question,
                { resolvesAt: '2027-01-09T00:00:00.000Z' }
            );
            const outside = odds(
                'event-shutdown:2027-03-12',
                SHUTDOWN_MARKET.question,
                { resolvesAt: '2027-03-12T15:00:00.000Z' }
            );

            expect(link(inside)).toEqual(['event-shutdown:2026-12-12']);
            expect(link(outside)).toEqual([]);
        });

        it('이슈가 시작되기 전에 결과가 정해진 시장은 잇지 않는다', () => {
            const early = odds(
                'event-shutdown:2026-12-08',
                SHUTDOWN_MARKET.question,
                { resolvesAt: '2026-12-08T15:00:00.000Z' }
            );

            expect(link(early)).toEqual([]);
        });
    });

    describe('폭력·인명 질문', () => {
        it('이슈와 낱말이 맞아도 폭력 질문은 잇지 않는다', () => {
            const invasionIssue: IssueOddsIssue = {
                slug: 'iran-invade-20261210',
                titleKo: '이란 침공 가능성',
                eventKey: 'us-iran-invade-2026',
                topic: 'war_conflict',
                ...ACTIVE,
            };

            expect(link(IRAN_MARKET, invasionIssue)).toEqual([]);
        });
    });

    describe('여러 시장', () => {
        const issue: IssueOddsIssue = {
            slug: 'iran-war-20261210',
            titleKo: '이란 휴전 가능성 확대',
            eventKey: 'us-iran-ceasefire-war-2026',
            topic: 'war_conflict',
            ...ACTIVE,
        };

        it('이슈 특정 낱말이 많은 순, 같으면 겹친 수, 그다음 거래액 순으로 최대 한도까지 잇는다', () => {
            const big = odds(
                'event:iran-ceasefire-big',
                'Will the U.S. and Iran agree a ceasefire this year?',
                { source: 'polymarket' }
            );
            const small = odds(
                'event:iran-ceasefire-small',
                'Will the U.S. and Iran agree a ceasefire by March?',
                {
                    source: 'polymarket',
                    liquidity: {
                        volume24hUsd: 50_000,
                        openInterest: 1,
                        spread: 0.01,
                    },
                }
            );
            const third = odds(
                'event:iran-ceasefire-third',
                'Will the U.S. and Iran agree a ceasefire by June?',
                {
                    source: 'polymarket',
                    liquidity: {
                        volume24hUsd: 20_000,
                        openInterest: 1,
                        spread: 0.01,
                    },
                }
            );
            const warLadder = odds(
                'event:iran-war-both',
                'Will an Iran war ceasefire begin?',
                { source: 'polymarket' }
            );

            const matched = matchIssueOdds(
                issue,
                [third, small, big, warLadder, IRAN_MARKET],
                FIXTURE_NOW
            );

            expect(matched).toHaveLength(ISSUE_ODDS_MAX_LINKS);
            // 점수 3(iran·ceasefire·war)인 시장이 먼저, 그다음 점수 2 중 거래액이 가장 큰 쪽이다.
            expect(matched.map(entry => entry.subject)).toEqual([
                'event:iran-war-both',
                'event:iran-ceasefire-big',
            ]);
        });
    });
});

describe('sameIssueOddsLinks', () => {
    const a = {
        source: 'kalshi',
        subject: 'x',
        question: 'q',
        score: 2,
    } as const;
    const b = {
        source: 'polymarket',
        subject: 'y',
        question: 'q',
        score: 2,
    } as const;

    it('같은 시장을 같은 순서로 가리키면 같다(점수는 보지 않는다)', () => {
        expect(sameIssueOddsLinks([a, b], [{ ...a, score: 3 }, b])).toBe(true);
    });

    it('처음 쓰는 값(null)과 빈 목록은 같다 — 쓸 것이 없다', () => {
        expect(sameIssueOddsLinks(null, [])).toBe(true);
        expect(sameIssueOddsLinks(null, [a])).toBe(false);
    });

    it('순서나 구성이 다르면 다르다', () => {
        expect(sameIssueOddsLinks([a, b], [b, a])).toBe(false);
        expect(sameIssueOddsLinks([a, b], [a])).toBe(false);
        expect(sameIssueOddsLinks([a], [])).toBe(false);
    });
});
