import type { SignalType } from '@y0ngha/siglens-core';
import type { SignalHistoryMarket } from '@/entities/signal-history/types';
import type {
    MailAlertChange,
    MailAlertFearGreedMarket,
    MailAlertMarketWrapItem,
    MailAlertPriceAlertItem,
    MailAlertTopic,
    MailAlertVoidedPriceAlertItem,
} from '../../model';
import {
    MAIL_ALERT_MAX_HUB_ROWS,
    MAIL_ALERT_MAX_SIGNAL_ITEMS,
} from '../mailAlertConstants';
import {
    planMailAlertItems,
    keepFiredPriceAlerts,
    priceAlertItemKey,
    voidedPriceAlertItemKey,
    type MailAlertComputedSymbol,
    type MailAlertEpisodeRow,
    type FearGreedZoneEntry,
    type PlanMailAlertInput,
} from '../planMailAlertItems';

const SESSIONS = { us: '2026-11-24', kr: '2026-11-25' } as const;

function row(
    symbol: string,
    signalType: SignalType,
    changePercent: number | null = 1,
    name: string | null = null
): MailAlertEpisodeRow {
    return { symbol, signalType, changePercent, name };
}

/** 담은 종목 하나의 일봉 판정 결과. */
function judged(
    signalTypes: readonly SignalType[],
    overrides: Partial<MailAlertComputedSymbol> = {}
): MailAlertComputedSymbol {
    return {
        sessionDate: SESSIONS.us,
        changePercent: 1,
        signalTypes,
        ...overrides,
    };
}

const symbolTopic = (symbol: string): MailAlertTopic => ({
    kind: 'symbol',
    symbol,
});
const signalTopic = (signalType: SignalType): MailAlertTopic => ({
    kind: 'signal',
    signalType,
});
const fgTopic = (market: MailAlertFearGreedMarket): MailAlertTopic => ({
    kind: 'fear_greed',
    market,
});

function input(
    overrides: Partial<PlanMailAlertInput> = {}
): PlanMailAlertInput {
    return {
        topics: [],
        portfolioSymbols: [],
        marketOf: new Map<string, SignalHistoryMarket | null>(),
        episodes: { us: [], kr: [] },
        episodeSessions: SESSIONS,
        computed: new Map<string, MailAlertComputedSymbol>(),
        changes: new Map<string, readonly MailAlertChange[]>(),
        fearGreed: new Map<MailAlertFearGreedMarket, FearGreedZoneEntry>(),
        suppressed: new Set<string>(),
        priceAlerts: [],
        voidedPriceAlerts: [],
        ...overrides,
    };
}

function priceAlert(
    alertId: string,
    overrides: Partial<MailAlertPriceAlertItem> = {}
): MailAlertPriceAlertItem {
    return {
        kind: 'price_alert',
        alertId,
        symbol: 'AAPL',
        market: 'us',
        condition: { kind: 'close_below', level: 180 },
        basis: 'price_level',
        analysisAt: null,
        referenceClose: 190,
        createdAt: new Date('2026-11-20T03:00:00Z'),
        firedSession: '2026-11-24',
        firedClose: 179.5,
        zonePosition: null,
        ...overrides,
    };
}

describe('planMailAlertItems', () => {
    it('항목이 하나도 없으면 빈 계획이다', () => {
        const plan = planMailAlertItems(
            input({ topics: [symbolTopic('AAPL')] })
        );

        expect(plan.itemKeys).toEqual([]);
        expect(plan.sections).toEqual({
            marketWrap: [],
            priceAlerts: [],
            voidedPriceAlerts: [],
            fearGreed: [],
            symbolFearGreed: [],
            mine: [],
            hubs: [],
        });
        expect(plan.suppressedCount).toBe(0);
    });

    it('담은 종목은 스캐너 대상이어도 신호 기록이 아니라 그 종목의 일봉 판정을 읽는다', () => {
        const plan = planMailAlertItems(
            input({
                topics: [symbolTopic('AAPL'), symbolTopic('PLTR')],
                marketOf: new Map([
                    ['AAPL', 'us'],
                    ['PLTR', 'us'],
                ]),
                // 신호 기록에는 AAPL 골든크로스가 있지만 담은 종목 섹션은 일봉 판정(RSI 과매도)만 쓴다.
                episodes: {
                    us: [
                        row('AAPL', 'golden_cross', 2.5),
                        row('MSFT', 'golden_cross'),
                    ],
                    kr: [],
                },
                computed: new Map([
                    ['AAPL', judged(['rsi_oversold'], { changePercent: 2 })],
                    ['PLTR', judged(['rsi_oversold'], { changePercent: -3 })],
                ]),
            })
        );

        expect(
            plan.sections.mine.flatMap(item =>
                item.kind === 'signal'
                    ? [
                          [
                              item.symbol,
                              item.signalType,
                              item.sessionDate,
                              item.changePercent,
                          ],
                      ]
                    : []
            )
        ).toEqual([
            ['AAPL', 'rsi_oversold', '2026-11-24', 2],
            ['PLTR', 'rsi_oversold', '2026-11-24', -3],
        ]);
        expect(plan.itemKeys).toEqual([
            's:us:AAPL:rsi_oversold',
            's:us:PLTR:rsi_oversold',
        ]);
    });

    it('일봉 판정이 없는 담은 종목은 신호 기록에 새 에피소드가 있어도 싣지 않는다', () => {
        const plan = planMailAlertItems(
            input({
                topics: [symbolTopic('AAPL')],
                marketOf: new Map([['AAPL', 'us']]),
                episodes: { us: [row('AAPL', 'golden_cross')], kr: [] },
            })
        );

        expect(plan.sections.mine).toEqual([]);
    });

    it('시장을 모르는 종목(주식이 아님)은 건너뛴다', () => {
        const plan = planMailAlertItems(
            input({
                topics: [symbolTopic('BTCUSD'), symbolTopic('ZZZ')],
                marketOf: new Map<string, SignalHistoryMarket | null>([
                    ['BTCUSD', null],
                ]),
                computed: new Map([['BTCUSD', judged(['golden_cross'])]]),
            })
        );

        expect(plan.sections.mine).toEqual([]);
    });

    it('주제 종목 뒤에 보유·관심종목이 오고 같은 종목은 한 번만 센다', () => {
        const plan = planMailAlertItems(
            input({
                topics: [symbolTopic('MSFT')],
                portfolioSymbols: ['AAPL', 'MSFT'],
                marketOf: new Map([
                    ['MSFT', 'us'],
                    ['AAPL', 'us'],
                ]),
                computed: new Map([
                    ['AAPL', judged(['golden_cross'])],
                    ['MSFT', judged(['golden_cross'])],
                ]),
            })
        );

        expect(plan.sections.mine.map(item => item.symbol)).toEqual([
            'MSFT',
            'AAPL',
        ]);
    });

    it('한국 종목은 한국 세션 날짜를 싣고 이름은 비워 둔다(메일을 만들 때 고른다)', () => {
        const plan = planMailAlertItems(
            input({
                topics: [symbolTopic('005930.KS')],
                marketOf: new Map([['005930.KS', 'kr']]),
                computed: new Map([
                    [
                        '005930.KS',
                        judged(['new_52w_high'], {
                            sessionDate: SESSIONS.kr,
                            changePercent: 1.2,
                        }),
                    ],
                ]),
            })
        );

        expect(plan.sections.mine).toEqual([
            {
                kind: 'signal',
                section: 'mine',
                market: 'kr',
                symbol: '005930.KS',
                name: null,
                signalType: 'new_52w_high',
                sessionDate: SESSIONS.kr,
                changePercent: 1.2,
            },
        ]);
    });

    it('담은 종목 섹션은 상한까지만 싣고 싣지 못한 항목은 키에 넣지 않는다', () => {
        const symbols = Array.from(
            { length: MAIL_ALERT_MAX_SIGNAL_ITEMS + 3 },
            (_, i) => `S${String(i).padStart(2, '0')}`
        );
        const plan = planMailAlertItems(
            input({
                topics: symbols.map(symbolTopic),
                marketOf: new Map(symbols.map(symbol => [symbol, 'us'])),
                computed: new Map(
                    symbols.map(symbol => [symbol, judged(['rsi_oversold'])])
                ),
            })
        );

        expect(plan.sections.mine).toHaveLength(MAIL_ALERT_MAX_SIGNAL_ITEMS);
        expect(plan.itemKeys).toHaveLength(MAIL_ALERT_MAX_SIGNAL_ITEMS);
        expect(plan.itemKeys).not.toContain(
            `s:us:${symbols.at(-1)}:rsi_oversold`
        );
    });

    it('신호 주제는 두 시장의 새 에피소드를 변동률 절댓값 순으로 싣는다', () => {
        const plan = planMailAlertItems(
            input({
                topics: [signalTopic('golden_cross')],
                episodes: {
                    us: [
                        row('AAA', 'golden_cross', 1),
                        row('BBB', 'golden_cross', -4),
                        row('CCC', 'death_cross', 9),
                    ],
                    kr: [row('005930.KS', 'golden_cross', 2.5, '삼성전자')],
                },
            })
        );

        expect(plan.sections.hubs).toHaveLength(1);
        expect(plan.sections.hubs[0]?.signalType).toBe('golden_cross');
        expect(plan.sections.hubs[0]?.items.map(item => item.symbol)).toEqual([
            'BBB',
            '005930.KS',
            'AAA',
        ]);
        expect(
            plan.sections.hubs[0]?.items.every(item => item.section === 'hub')
        ).toBe(true);
    });

    it('신호 주제가 아닌 유형의 에피소드는 싣지 않는다', () => {
        const plan = planMailAlertItems(
            input({
                topics: [signalTopic('golden_cross')],
                episodes: { us: [row('CCC', 'death_cross')], kr: [] },
            })
        );

        expect(plan.sections.hubs).toEqual([]);
    });

    it('신호별 섹션은 줄 수 상한까지만 싣고 나머지 수를 알린다', () => {
        const rows = Array.from(
            { length: MAIL_ALERT_MAX_HUB_ROWS + 4 },
            (_, i) =>
                row(`H${String(i).padStart(2, '0')}`, 'golden_cross', i + 1)
        );
        const plan = planMailAlertItems(
            input({
                topics: [signalTopic('golden_cross')],
                episodes: { us: rows, kr: [] },
            })
        );

        const hub = plan.sections.hubs[0];
        expect(hub?.items).toHaveLength(MAIL_ALERT_MAX_HUB_ROWS);
        expect(hub?.moreCount).toBe(4);
        expect(plan.itemKeys).toHaveLength(MAIL_ALERT_MAX_HUB_ROWS);
        expect(plan.overflowKeys).toHaveLength(4);
        expect(plan.overflowKeys.some(key => plan.itemKeys.includes(key))).toBe(
            false
        );
    });

    it('이미 보냈다는 이유로 뺀 항목은 넘친 키에 넣지 않는다', () => {
        const plan = planMailAlertItems(
            input({
                topics: [signalTopic('golden_cross')],
                episodes: {
                    us: [
                        row('AAA', 'golden_cross'),
                        row('BBB', 'golden_cross'),
                    ],
                    kr: [],
                },
                suppressed: new Set(['s:us:AAA:golden_cross']),
            })
        );

        expect(plan.overflowKeys).toEqual([]);
    });

    it('담은 종목 섹션에 실린 종목은 신호별 섹션에서 다시 싣지 않는다', () => {
        const plan = planMailAlertItems(
            input({
                topics: [symbolTopic('AAPL'), signalTopic('golden_cross')],
                marketOf: new Map([['AAPL', 'us']]),
                computed: new Map([['AAPL', judged(['golden_cross'])]]),
                episodes: {
                    us: [
                        row('AAPL', 'golden_cross', 5),
                        row('MSFT', 'golden_cross', 1),
                    ],
                    kr: [],
                },
            })
        );

        expect(plan.sections.mine.map(item => item.symbol)).toEqual(['AAPL']);
        expect(plan.sections.hubs[0]?.items.map(item => item.symbol)).toEqual([
            'MSFT',
        ]);
    });

    it('신호별 섹션이 비면 섹션 자체를 싣지 않는다', () => {
        const plan = planMailAlertItems(
            input({
                topics: [symbolTopic('AAPL'), signalTopic('golden_cross')],
                marketOf: new Map([['AAPL', 'us']]),
                computed: new Map([['AAPL', judged(['golden_cross'])]]),
                episodes: { us: [row('AAPL', 'golden_cross')], kr: [] },
            })
        );

        expect(plan.sections.hubs).toEqual([]);
    });

    it('같은 신호 주제는 한 섹션만 만든다', () => {
        const plan = planMailAlertItems(
            input({
                topics: [
                    signalTopic('golden_cross'),
                    signalTopic('golden_cross'),
                ],
                episodes: { us: [row('AAA', 'golden_cross')], kr: [] },
            })
        );

        expect(plan.sections.hubs).toHaveLength(1);
    });

    it('공포·탐욕은 구독한 시장의 진입만 싣는다', () => {
        const plan = planMailAlertItems(
            input({
                topics: [fgTopic('us'), fgTopic('crypto')],
                fearGreed: new Map<
                    MailAlertFearGreedMarket,
                    FearGreedZoneEntry
                >([
                    [
                        'us',
                        { zone: 'EXTREME_FEAR', date: '2026-11-24', score: 21 },
                    ],
                    [
                        'kr',
                        {
                            zone: 'EXTREME_GREED',
                            date: '2026-11-25',
                            score: 80,
                        },
                    ],
                ]),
            })
        );

        expect(plan.sections.fearGreed).toEqual([
            {
                kind: 'fear_greed',
                market: 'us',
                zone: 'EXTREME_FEAR',
                date: '2026-11-24',
                score: 21,
            },
        ]);
        expect(plan.itemKeys).toEqual(['f:us:EXTREME_FEAR']);
    });

    it('시장 공포·탐욕은 고른 구간의 진입만 싣고, 고르지 않았으면 극단 구간만 싣는다', () => {
        const fearGreed = new Map<MailAlertFearGreedMarket, FearGreedZoneEntry>(
            [
                ['us', { zone: 'FEAR', date: '2026-11-24', score: 35 }],
                ['kr', { zone: 'FEAR', date: '2026-11-24', score: 38 }],
            ]
        );
        const plan = planMailAlertItems(
            input({
                topics: [
                    fgTopic('us'),
                    { kind: 'fear_greed', market: 'kr', zones: ['FEAR'] },
                ],
                fearGreed,
            })
        );

        expect(plan.sections.fearGreed).toEqual([
            {
                kind: 'fear_greed',
                market: 'kr',
                zone: 'FEAR',
                date: '2026-11-24',
                score: 38,
            },
        ]);
        expect(plan.itemKeys).toEqual(['f:kr:FEAR']);
    });

    it('같은 시장의 아침 시장 요약 항목만 있으면 공포·탐욕 진입을 싣지 않는다', () => {
        const plan = planMailAlertItems(
            input({
                topics: [{ kind: 'market_wrap', market: 'us' }],
                fearGreed: new Map<
                    MailAlertFearGreedMarket,
                    FearGreedZoneEntry
                >([
                    [
                        'us',
                        { zone: 'EXTREME_FEAR', date: '2026-11-24', score: 20 },
                    ],
                ]),
            })
        );

        expect(plan.sections.fearGreed).toEqual([]);
    });

    it('시장 공포·탐욕에서 극단 구간을 빼고 고르면 극단 진입도 싣지 않는다', () => {
        const plan = planMailAlertItems(
            input({
                topics: [
                    { kind: 'fear_greed', market: 'us', zones: ['GREED'] },
                ],
                fearGreed: new Map<
                    MailAlertFearGreedMarket,
                    FearGreedZoneEntry
                >([
                    [
                        'us',
                        { zone: 'EXTREME_FEAR', date: '2026-11-24', score: 20 },
                    ],
                ]),
            })
        );

        expect(plan.sections.fearGreed).toEqual([]);
    });

    describe('종목 공포 탐욕 항목이 있을 때', () => {
        const fgSymbolTopic = (symbol: string): MailAlertTopic => ({
            kind: 'symbol_fear_greed',
            symbol,
        });
        const NVDA_ENTRY: FearGreedZoneEntry = {
            zone: 'EXTREME_FEAR',
            date: '2026-11-24',
            score: 18.6,
        };

        it('항목을 켠 종목 가운데 극단 구간에 들어선 종목만 싣고 키는 sf:종목:구간이다', () => {
            const plan = planMailAlertItems(
                input({
                    topics: [fgSymbolTopic('NVDA'), fgSymbolTopic('MSFT')],
                    marketOf: new Map([
                        ['NVDA', 'us'],
                        ['MSFT', 'us'],
                        ['TSLA', 'us'],
                    ]),
                    symbolFearGreed: new Map([
                        ['NVDA', NVDA_ENTRY],
                        // 항목을 켜지 않은 종목의 진입은 싣지 않는다.
                        [
                            'TSLA',
                            {
                                zone: 'EXTREME_GREED',
                                date: '2026-11-24',
                                score: 91,
                            },
                        ],
                    ]),
                })
            );

            expect(plan.sections.symbolFearGreed).toEqual([
                {
                    kind: 'symbol_fear_greed',
                    market: 'us',
                    symbol: 'NVDA',
                    ...NVDA_ENTRY,
                },
            ]);
            expect(plan.itemKeys).toEqual(['sf:NVDA:EXTREME_FEAR']);
        });

        it('추세·신호 항목 없이 공포 탐욕 항목만 켠 종목은 담은 종목 섹션에 실리지 않는다', () => {
            const plan = planMailAlertItems(
                input({
                    topics: [fgSymbolTopic('NVDA')],
                    marketOf: new Map([['NVDA', 'us']]),
                    computed: new Map([['NVDA', judged(['golden_cross'])]]),
                    symbolFearGreed: new Map([['NVDA', NVDA_ENTRY]]),
                })
            );

            expect(plan.sections.mine).toEqual([]);
            expect(plan.sections.symbolFearGreed).toHaveLength(1);
        });

        it('시장을 알 수 없는 종목(주식·ETF가 아님)은 싣지 않는다', () => {
            const plan = planMailAlertItems(
                input({
                    topics: [fgSymbolTopic('BTCUSD')],
                    marketOf: new Map([['BTCUSD', null]]),
                    symbolFearGreed: new Map([['BTCUSD', NVDA_ENTRY]]),
                })
            );

            expect(plan.sections.symbolFearGreed).toEqual([]);
            expect(plan.itemKeys).toEqual([]);
        });

        it('최근에 같은 구간으로 보낸 종목은 빼고 센다, 다른 구간은 새 항목이다', () => {
            const plan = planMailAlertItems(
                input({
                    topics: [fgSymbolTopic('NVDA'), fgSymbolTopic('MSFT')],
                    marketOf: new Map([
                        ['NVDA', 'us'],
                        ['MSFT', 'us'],
                    ]),
                    symbolFearGreed: new Map([
                        ['NVDA', NVDA_ENTRY],
                        ['MSFT', NVDA_ENTRY],
                    ]),
                    suppressed: new Set([
                        'sf:NVDA:EXTREME_FEAR',
                        'sf:MSFT:EXTREME_GREED',
                    ]),
                })
            );

            expect(
                plan.sections.symbolFearGreed.map(item => item.symbol)
            ).toEqual(['MSFT']);
            expect(plan.suppressedCount).toBe(1);
        });

        it('판정 결과를 넘기지 않으면(발송기가 읽지 못함) 줄 없이 빈 섹션이다', () => {
            const plan = planMailAlertItems(
                input({
                    topics: [fgSymbolTopic('NVDA')],
                    marketOf: new Map([['NVDA', 'us']]),
                })
            );

            expect(plan.sections.symbolFearGreed).toEqual([]);
        });
    });

    it('최근에 보낸 신호·공포탐욕 항목은 모든 섹션에서 빼고 센다', () => {
        const plan = planMailAlertItems(
            input({
                topics: [
                    symbolTopic('AAPL'),
                    signalTopic('golden_cross'),
                    fgTopic('us'),
                ],
                marketOf: new Map([['AAPL', 'us']]),
                computed: new Map([['AAPL', judged(['golden_cross'])]]),
                episodes: {
                    us: [
                        row('AAPL', 'golden_cross'),
                        row('MSFT', 'golden_cross'),
                        row('NVDA', 'golden_cross'),
                    ],
                    kr: [],
                },
                fearGreed: new Map([
                    [
                        'us',
                        {
                            zone: 'EXTREME_GREED',
                            date: '2026-11-24',
                            score: 80,
                        },
                    ],
                ]),
                suppressed: new Set([
                    's:us:AAPL:golden_cross',
                    's:us:MSFT:golden_cross',
                    'f:us:EXTREME_GREED',
                ]),
            })
        );

        expect(plan.sections.mine).toEqual([]);
        expect(plan.sections.fearGreed).toEqual([]);
        expect(plan.sections.hubs[0]?.items.map(item => item.symbol)).toEqual([
            'NVDA',
        ]);
        expect(plan.suppressedCount).toBe(3);
        expect(plan.itemKeys).toEqual(['s:us:NVDA:golden_cross']);
    });

    it('담은 종목에서 이미 빠진 항목을 신호별 섹션이 다시 세지 않는다', () => {
        const plan = planMailAlertItems(
            input({
                topics: [symbolTopic('AAPL'), signalTopic('golden_cross')],
                marketOf: new Map([['AAPL', 'us']]),
                computed: new Map([['AAPL', judged(['golden_cross'])]]),
                episodes: { us: [row('AAPL', 'golden_cross')], kr: [] },
                suppressed: new Set(['s:us:AAPL:golden_cross']),
            })
        );

        expect(plan.suppressedCount).toBe(1);
        expect(plan.itemKeys).toEqual([]);
    });

    it('변동률이 없는 행은 0으로 정렬한다', () => {
        const plan = planMailAlertItems(
            input({
                topics: [signalTopic('golden_cross')],
                episodes: {
                    us: [
                        row('NULLCHG', 'golden_cross', null),
                        row('SMALL', 'golden_cross', 0.5),
                    ],
                    kr: [],
                },
            })
        );

        expect(plan.sections.hubs[0]?.items.map(item => item.symbol)).toEqual([
            'SMALL',
            'NULLCHG',
        ]);
    });

    it('키는 담은 항목 순서(공포탐욕, 담은 종목, 신호별)로 실린 것만 담는다', () => {
        const plan = planMailAlertItems(
            input({
                topics: [
                    signalTopic('golden_cross'),
                    symbolTopic('AAPL'),
                    fgTopic('kr'),
                ],
                marketOf: new Map([['AAPL', 'us']]),
                computed: new Map([['AAPL', judged(['rsi_oversold'])]]),
                episodes: { us: [row('MSFT', 'golden_cross')], kr: [] },
                fearGreed: new Map([
                    [
                        'kr',
                        { zone: 'EXTREME_FEAR', date: '2026-11-25', score: 20 },
                    ],
                ]),
            })
        );

        expect(plan.itemKeys).toEqual([
            'f:kr:EXTREME_FEAR',
            's:us:AAPL:rsi_oversold',
            's:us:MSFT:golden_cross',
        ]);
    });
    describe('가격대 알림', () => {
        it('keepFiredPriceAlerts: 선점이 fired로 바꾸지 못한 알림의 줄과 키만 뺀다', () => {
            const plan = planMailAlertItems(
                input({
                    topics: [fgTopic('kr')],
                    fearGreed: new Map([
                        [
                            'kr',
                            {
                                zone: 'EXTREME_FEAR',
                                date: '2026-11-25',
                                score: 20,
                            },
                        ],
                    ]),
                    priceAlerts: [priceAlert('a-1'), priceAlert('a-2')],
                })
            );

            const kept = keepFiredPriceAlerts(plan, ['a-2']);

            expect(kept.sections.priceAlerts.map(item => item.alertId)).toEqual(
                ['a-2']
            );
            expect(kept.itemKeys).toEqual(['p:a-2', 'f:kr:EXTREME_FEAR']);
            expect(kept.sections.fearGreed).toEqual(plan.sections.fearGreed);
            expect(keepFiredPriceAlerts(plan, ['a-1', 'a-2'])).toBe(plan);
        });

        it('알림 하나가 줄 하나이고 키는 p:<알림 id>다', () => {
            const plan = planMailAlertItems(
                input({
                    priceAlerts: [priceAlert('a-1'), priceAlert('a-2')],
                })
            );

            expect(plan.sections.priceAlerts.map(item => item.alertId)).toEqual(
                ['a-1', 'a-2']
            );
            expect(plan.itemKeys).toEqual(['p:a-1', 'p:a-2']);
            expect(priceAlertItemKey(priceAlert('a-9'))).toBe('p:a-9');
        });

        it('알림 키는 다른 섹션의 키보다 앞에 오고 신호 키의 순서는 그대로다', () => {
            const plan = planMailAlertItems(
                input({
                    topics: [symbolTopic('AAPL'), fgTopic('kr')],
                    marketOf: new Map([['AAPL', 'us']]),
                    computed: new Map([['AAPL', judged(['rsi_oversold'])]]),
                    fearGreed: new Map([
                        [
                            'kr',
                            {
                                zone: 'EXTREME_FEAR',
                                date: '2026-11-25',
                                score: 20,
                            },
                        ],
                    ]),
                    priceAlerts: [priceAlert('a-1')],
                })
            );

            expect(plan.itemKeys).toEqual([
                'p:a-1',
                'f:kr:EXTREME_FEAR',
                's:us:AAPL:rsi_oversold',
            ]);
        });

        it('알림만 있어도 계획은 비어 있지 않다(알림만 가진 구독자도 메일을 받는다)', () => {
            const plan = planMailAlertItems(
                input({ priceAlerts: [priceAlert('a-1')] })
            );

            expect(plan.itemKeys).toHaveLength(1);
            expect(plan.overflowKeys).toEqual([]);
            expect(plan.suppressedCount).toBe(0);
        });

        it('끝낸 알림 안내도 줄 하나이고 키는 v:<알림 id>이며 충족한 알림 키 뒤, 다른 섹션 키 앞에 온다', () => {
            const voided: MailAlertVoidedPriceAlertItem = {
                kind: 'price_alert_voided',
                alertId: 'v-1',
                symbol: 'AAPL',
            };
            const plan = planMailAlertItems(
                input({
                    topics: [fgTopic('kr')],
                    fearGreed: new Map([
                        [
                            'kr',
                            {
                                zone: 'EXTREME_FEAR',
                                date: '2026-11-25',
                                score: 20,
                            },
                        ],
                    ]),
                    priceAlerts: [priceAlert('a-1')],
                    voidedPriceAlerts: [voided],
                })
            );

            expect(plan.sections.voidedPriceAlerts).toEqual([voided]);
            expect(voidedPriceAlertItemKey(voided)).toBe('v:v-1');
            expect(plan.itemKeys).toEqual([
                'p:a-1',
                'v:v-1',
                'f:kr:EXTREME_FEAR',
            ]);
        });

        it('끝낸 알림 안내만 있어도 계획은 비어 있지 않다(받을 것이 그것뿐인 구독자도 안내를 받는다)', () => {
            const plan = planMailAlertItems(
                input({
                    voidedPriceAlerts: [
                        {
                            kind: 'price_alert_voided',
                            alertId: 'v-1',
                            symbol: 'AAPL',
                        },
                    ],
                })
            );

            expect(plan.itemKeys).toEqual(['v:v-1']);
        });

        it('반복 방지 창에 같은 이름의 키가 있어도 알림은 걸러지지 않는다(상태가 한 번만 알린다)', () => {
            const plan = planMailAlertItems(
                input({
                    priceAlerts: [priceAlert('a-1')],
                    suppressed: new Set(['p:a-1']),
                })
            );

            expect(plan.sections.priceAlerts).toHaveLength(1);
            expect(plan.suppressedCount).toBe(0);
        });
    });
    describe('달라진 점', () => {
        const ANALYZED = '2026-11-20T01:00:00.000Z';
        const trend: MailAlertChange = {
            kind: 'trend',
            from: 'neutral',
            to: 'bullish',
        };
        const level: MailAlertChange = {
            kind: 'level',
            side: 'support',
            direction: 'down',
            price: 180,
            close: 178,
            analyzedAt: ANALYZED,
        };
        const zone: MailAlertChange = {
            kind: 'plan_zone',
            position: 'in_zone',
            low: 170,
            high: 175,
            close: 172,
            analyzedAt: ANALYZED,
        };
        const stopped: MailAlertChange = {
            kind: 'plan_stopped',
            stop: 165,
            close: 164,
            analyzedAt: ANALYZED,
        };
        const aapl = (changes: readonly MailAlertChange[]) =>
            input({
                topics: [symbolTopic('AAPL')],
                marketOf: new Map([['AAPL', 'us']]),
                computed: new Map([['AAPL', judged([])]]),
                changes: new Map([['AAPL', changes]]),
            });

        it('담은 종목의 달라진 점은 그 종목의 일봉 판정 세션 날짜로, 신호 앞에 실린다', () => {
            const plan = planMailAlertItems({
                ...aapl([level, trend]),
                computed: new Map([['AAPL', judged(['golden_cross'])]]),
            });

            expect(plan.sections.mine.map(item => item.kind)).toEqual([
                'change',
                'change',
                'signal',
            ]);
            expect(plan.sections.mine[0]).toMatchObject({
                kind: 'change',
                section: 'mine',
                market: 'us',
                symbol: 'AAPL',
                sessionDate: '2026-11-24',
                change: level,
            });
        });

        it('일봉 판정이 있어야 달라진 점을 싣고(세션 날짜의 출처), 없으면 줄이 없다', () => {
            const base = input({
                topics: [symbolTopic('PLTR')],
                marketOf: new Map([['PLTR', 'us']]),
                changes: new Map([['PLTR', [trend]]]),
            });
            const withComputed = planMailAlertItems({
                ...base,
                computed: new Map([
                    [
                        'PLTR',
                        {
                            sessionDate: '2026-11-24',
                            changePercent: 1,
                            signalTypes: [],
                        },
                    ],
                ]),
            });

            expect(withComputed.sections.mine).toHaveLength(1);
            expect(planMailAlertItems(base).sections.mine).toEqual([]);
        });

        it('반복 방지 키: 추세는 종목당 하나, 가격대와 진입 구간은 분석 시각과 선·위치로 정한다', () => {
            const plan = planMailAlertItems(
                aapl([zone, level, trend, stopped])
            );

            expect(plan.itemKeys).toEqual([
                `pp:us:AAPL:${ANALYZED}:in_zone`,
                `l:us:AAPL:${ANALYZED}:support:180`,
                't:us:AAPL',
            ]);
        });

        it('같은 종목의 추세 키는 바뀐 방향과 무관하다(종목당 7일에 한 줄)', () => {
            const plan = planMailAlertItems({
                ...aapl([{ kind: 'trend', from: 'bullish', to: 'neutral' }]),
                suppressed: new Set(['t:us:AAPL']),
            });

            expect(plan.sections.mine).toEqual([]);
            expect(plan.itemKeys).toEqual([]);
            expect(plan.suppressedCount).toBe(1);
        });

        it('새 분석이 나오면 같은 선도 새 키다', () => {
            const plan = planMailAlertItems({
                ...aapl([{ ...level, analyzedAt: '2026-11-25T01:00:00.000Z' }]),
                suppressed: new Set([`l:us:AAPL:${ANALYZED}:support:180`]),
            });

            expect(plan.sections.mine).toHaveLength(1);
        });

        it('한 종목은 세 줄까지만 싣고 넘친 줄의 키는 남긴다', () => {
            const plan = planMailAlertItems({
                ...aapl([zone, level, trend]),
                computed: new Map([['AAPL', judged(['golden_cross'])]]),
            });

            expect(plan.sections.mine).toHaveLength(3);
            expect(plan.itemKeys).toEqual([
                `pp:us:AAPL:${ANALYZED}:in_zone`,
                `l:us:AAPL:${ANALYZED}:support:180`,
                't:us:AAPL',
            ]);
            expect(plan.overflowKeys).toEqual(['s:us:AAPL:golden_cross']);
        });

        it('섹션 상한은 신호와 달라진 점을 함께 센다', () => {
            const symbols = Array.from(
                { length: MAIL_ALERT_MAX_SIGNAL_ITEMS + 2 },
                (_, i) => `S${i}`
            );
            const plan = planMailAlertItems(
                input({
                    topics: symbols.map(symbolTopic),
                    marketOf: new Map(symbols.map(symbol => [symbol, 'us'])),
                    computed: new Map(
                        symbols.map(symbol => [symbol, judged([])])
                    ),
                    changes: new Map(symbols.map(symbol => [symbol, [trend]])),
                })
            );

            expect(plan.sections.mine).toHaveLength(
                MAIL_ALERT_MAX_SIGNAL_ITEMS
            );
            expect(plan.overflowKeys).toEqual([
                `t:us:${symbols.at(-2)}`,
                `t:us:${symbols.at(-1)}`,
            ]);
        });

        it('MACD 교차는 담은 종목 섹션에서 빼고, 허브 구독자는 그대로 받는다', () => {
            const plan = planMailAlertItems(
                input({
                    topics: [
                        symbolTopic('AAPL'),
                        signalTopic('macd_bullish_cross'),
                    ],
                    marketOf: new Map([['AAPL', 'us']]),
                    computed: new Map([
                        ['AAPL', judged(['macd_bullish_cross'])],
                    ]),
                    episodes: {
                        us: [row('AAPL', 'macd_bullish_cross', 2)],
                        kr: [],
                    },
                })
            );

            expect(plan.sections.mine).toEqual([]);
            expect(plan.sections.hubs[0]?.items.map(i => i.symbol)).toEqual([
                'AAPL',
            ]);
        });

        it('추세 줄만 실린 종목은 허브에서 빼지 않고, 신호가 실린 종목은 뺀다', () => {
            const hubInput = (signalType: SignalType) =>
                input({
                    topics: [symbolTopic('AAPL'), signalTopic(signalType)],
                    marketOf: new Map([['AAPL', 'us']]),
                    computed: new Map([['AAPL', judged([signalType])]]),
                    changes: new Map([['AAPL', [trend]]]),
                    episodes: {
                        us: [row('AAPL', signalType, 2)],
                        kr: [],
                    },
                });

            // 골든크로스는 담은 종목 섹션에 실리므로 허브에서 빠진다.
            const signalInMine = planMailAlertItems(hubInput('golden_cross'));
            // MACD 교차는 담은 종목 섹션에 실리지 않으므로 추세 줄만 있는 종목도 허브에 남는다.
            const trendOnly = planMailAlertItems(
                hubInput('macd_bullish_cross')
            );

            expect(signalInMine.sections.hubs).toEqual([]);
            expect(trendOnly.sections.mine.map(item => item.kind)).toEqual([
                'change',
            ]);
            expect(trendOnly.sections.hubs[0]?.items).toHaveLength(1);
        });

        it('허브는 같은 키(시장, 종목, 유형)만 뺀다: 담은 종목에 골든크로스가 실린 종목도 MACD 허브에는 남는다', () => {
            const plan = planMailAlertItems(
                input({
                    topics: [
                        symbolTopic('AAPL'),
                        signalTopic('macd_bullish_cross'),
                        signalTopic('golden_cross'),
                    ],
                    marketOf: new Map([['AAPL', 'us']]),
                    computed: new Map([
                        [
                            'AAPL',
                            judged(['golden_cross', 'macd_bullish_cross']),
                        ],
                    ]),
                    episodes: {
                        us: [
                            row('AAPL', 'golden_cross', 2),
                            row('AAPL', 'macd_bullish_cross', 2),
                        ],
                        kr: [],
                    },
                })
            );

            expect(
                plan.sections.mine.map(item =>
                    item.kind === 'signal' ? item.signalType : item.kind
                )
            ).toEqual(['golden_cross']);
            expect(plan.sections.hubs.map(hub => hub.signalType)).toEqual([
                'macd_bullish_cross',
            ]);
        });

        it('이 구독자의 가격대 알림이 그 종목으로 울린 실행에서는 가격 판정, 진입 구간, 무효화 기준 줄을 뺀다(추세는 남는다)', () => {
            const plan = planMailAlertItems({
                ...aapl([zone, stopped, level, trend]),
                priceAlerts: [priceAlert('a-1')],
            });

            expect(plan.sections.mine.map(item => item.kind)).toEqual([
                'change',
            ]);
            expect(plan.itemKeys).toContain('t:us:AAPL');
            // 싣지 않은 줄의 키는 남긴다(알림은 한 번 알리면 끝나서 다음 실행에는 알림 줄이 없다).
            expect(plan.itemKeys.filter(key => key.startsWith('l:'))).toEqual(
                []
            );
            expect(plan.itemKeys.filter(key => key.startsWith('pp:'))).toEqual(
                []
            );
            expect(plan.overflowKeys.toSorted()).toEqual(
                [
                    `pp:us:AAPL:${ANALYZED}:in_zone`,
                    `pp:us:AAPL:${ANALYZED}:stopped`,
                    `l:us:AAPL:${ANALYZED}:support:180`,
                ].toSorted()
            );
            expect(plan.suppressedCount).toBe(0);
        });

        it('알림이 울린 실행의 키를 반복 방지 창에 넣으면, 알림 줄이 없는 다음 실행도 같은 가격 사실을 싣지 않는다', () => {
            const changes = [zone, stopped, level, trend];
            const first = planMailAlertItems({
                ...aapl(changes),
                priceAlerts: [priceAlert('a-1')],
            });
            const second = planMailAlertItems({
                ...aapl(changes),
                priceAlerts: [],
                suppressed: new Set([...first.itemKeys, ...first.overflowKeys]),
            });

            expect(second.sections.mine).toEqual([]);
            expect(second.itemKeys).toEqual([]);
            // 키가 기록되지 않았다면 같은 줄이 다시 올라온다.
            const unrecorded = planMailAlertItems({
                ...aapl(changes),
                priceAlerts: [],
                suppressed: new Set(first.itemKeys),
            });
            expect(unrecorded.sections.mine.map(item => item.kind)).toEqual([
                'change',
                'change',
                'change',
            ]);
        });

        it('다른 종목이나 다른 시장의 가격대 알림은 줄을 빼지 않는다', () => {
            const plan = planMailAlertItems({
                ...aapl([level]),
                priceAlerts: [
                    priceAlert('a-1', { symbol: 'MSFT' }),
                    priceAlert('a-2', { market: 'kr' }),
                ],
            });

            expect(plan.sections.mine).toHaveLength(1);
        });

        it('달라진 점이 없고 신호도 없으면 비어 있다', () => {
            expect(planMailAlertItems(aapl([])).itemKeys).toEqual([]);
        });
    });
});

describe('아침 시장 요약 섹션', () => {
    const wrapTopic: MailAlertTopic = { kind: 'market_wrap', market: 'us' };
    const wrap: MailAlertMarketWrapItem = {
        kind: 'market_wrap',
        market: 'us',
        sessionDate: '2026-12-09',
        title: '12월 9일 미국 증시 마감',
        summary: '대형주는 보합이에요.',
        rows: [{ key: 'spx', value: 6071.17, changePct: 0.03 }],
        nextSession: [],
        expectation: null,
        issues: [],
        earnings: [],
        remarks: [],
        url: '/market/daily/us/2026-12-09',
    };
    const WRAP_KEY = 'market_wrap:us:2026-12-09';

    it('항목을 담은 구독자에게 맨 앞 섹션으로 싣고 키는 market_wrap:us:세션 날짜다', () => {
        const plan = planMailAlertItems(
            input({ topics: [wrapTopic], marketWrap: wrap })
        );

        expect(plan.sections.marketWrap).toEqual([wrap]);
        expect(plan.itemKeys).toEqual([WRAP_KEY]);
    });

    it('키 순서에서도 시장 요약이 가장 앞이다(가격대 알림보다 앞)', () => {
        const plan = planMailAlertItems(
            input({
                topics: [wrapTopic, fgTopic('us')],
                marketWrap: wrap,
                priceAlerts: [priceAlert('a-1')],
                fearGreed: new Map([
                    [
                        'us',
                        { zone: 'EXTREME_FEAR', date: '2026-12-09', score: 20 },
                    ],
                ]),
            })
        );

        expect(plan.itemKeys).toEqual([WRAP_KEY, 'p:a-1', 'f:us:EXTREME_FEAR']);
    });

    it('항목을 담지 않은 구독자에게는 요약이 있어도 싣지 않는다', () => {
        const plan = planMailAlertItems(
            input({ topics: [symbolTopic('AAPL')], marketWrap: wrap })
        );

        expect(plan.sections.marketWrap).toEqual([]);
        expect(plan.itemKeys).toEqual([]);
    });

    it('오늘 싣지 않는 날(요약 없음)은 항목을 담았어도 비어 있다', () => {
        expect(
            planMailAlertItems(input({ topics: [wrapTopic], marketWrap: null }))
                .itemKeys
        ).toEqual([]);
        expect(
            planMailAlertItems(input({ topics: [wrapTopic] })).itemKeys
        ).toEqual([]);
    });

    it('같은 세션을 최근에 보냈으면 빼고 센다, 다음 세션은 새 키다', () => {
        const suppressed = planMailAlertItems(
            input({
                topics: [wrapTopic],
                marketWrap: wrap,
                suppressed: new Set([WRAP_KEY]),
            })
        );
        const nextSession = planMailAlertItems(
            input({
                topics: [wrapTopic],
                marketWrap: { ...wrap, sessionDate: '2026-12-10' },
                suppressed: new Set([WRAP_KEY]),
            })
        );

        expect(suppressed.sections.marketWrap).toEqual([]);
        expect(suppressed.itemKeys).toEqual([]);
        expect(suppressed.suppressedCount).toBe(1);
        expect(nextSession.itemKeys).toEqual(['market_wrap:us:2026-12-10']);
        expect(nextSession.suppressedCount).toBe(0);
    });

    it('시장 요약은 줄 수 상한이나 넘친 키에 영향을 주지 않는다', () => {
        const plan = planMailAlertItems(
            input({
                topics: [wrapTopic, symbolTopic('AAPL')],
                marketOf: new Map([['AAPL', 'us']]),
                computed: new Map([['AAPL', judged(['golden_cross'])]]),
                marketWrap: wrap,
            })
        );

        expect(plan.itemKeys).toEqual([WRAP_KEY, 's:us:AAPL:golden_cross']);
        expect(plan.overflowKeys).toEqual([]);
    });

    it('충족하지 못한 가격대 알림을 거르는 계획에서도 시장 요약은 남는다', () => {
        const plan = keepFiredPriceAlerts(
            planMailAlertItems(
                input({
                    topics: [wrapTopic],
                    marketWrap: wrap,
                    priceAlerts: [priceAlert('a-1')],
                })
            ),
            []
        );

        expect(plan.sections.marketWrap).toEqual([wrap]);
        expect(plan.itemKeys).toEqual([WRAP_KEY]);
    });
});

describe('planMailAlertItems 종목 알림의 범주 선택', () => {
    const TREND: MailAlertChange = {
        kind: 'trend',
        from: 'bullish',
        to: 'neutral',
    };
    const LEVEL: MailAlertChange = {
        kind: 'level',
        side: 'resistance',
        direction: 'up',
        price: 200,
        close: 201,
        analyzedAt: '2026-11-23T00:00:00.000Z',
    };
    const PLAN_ZONE: MailAlertChange = {
        kind: 'plan_zone',
        position: 'in_zone',
        low: 190,
        high: 195,
        close: 192,
        analyzedAt: '2026-11-23T00:00:00.000Z',
    };
    const PLAN_STOPPED: MailAlertChange = {
        kind: 'plan_stopped',
        stop: 180,
        close: 179,
        analyzedAt: '2026-11-23T00:00:00.000Z',
    };
    const ALL_CHANGES = [TREND, LEVEL, PLAN_ZONE, PLAN_STOPPED];
    const SIGNALS: readonly SignalType[] = [
        'golden_cross',
        'death_cross',
        'new_52w_high',
        'new_52w_low',
        'rsi_oversold',
        'rsi_overbought',
    ];

    function planFor(
        topics: readonly MailAlertTopic[],
        portfolioSymbols: readonly string[] = []
    ) {
        return planMailAlertItems(
            input({
                topics,
                portfolioSymbols,
                marketOf: new Map([['AAPL', 'us']]),
                computed: new Map([['AAPL', judged(SIGNALS)]]),
                changes: new Map([['AAPL', ALL_CHANGES]]),
            })
        );
    }

    /** 실린 줄을 `변화 종류` 또는 `신호 유형`으로 접는다. */
    function lineKinds(plan: ReturnType<typeof planFor>): string[] {
        return plan.sections.mine.map(item =>
            item.kind === 'signal' ? item.signalType : item.change.kind
        );
    }

    it('고른 범주가 없는 항목(기존 구독자)은 이전과 같이 모든 줄을 싣는다(상한 3줄까지)', () => {
        const plan = planFor([symbolTopic('AAPL')]);

        expect(plan.sections.mine).toHaveLength(3);
        expect(lineKinds(plan)).toEqual(['trend', 'level', 'plan_zone']);
    });

    it('추세만 고르면 추세 줄만 싣는다', () => {
        const plan = planFor([
            { kind: 'symbol', symbol: 'AAPL', categories: ['trend'] },
        ]);

        expect(lineKinds(plan)).toEqual(['trend']);
    });

    it('가격대만 고르면 지지선·저항선 줄만, 매매 계획만 고르면 진입 구간과 무효화 기준 줄만 싣는다', () => {
        expect(
            lineKinds(
                planFor([
                    { kind: 'symbol', symbol: 'AAPL', categories: ['level'] },
                ])
            )
        ).toEqual(['level']);
        expect(
            lineKinds(
                planFor([
                    { kind: 'symbol', symbol: 'AAPL', categories: ['plan'] },
                ])
            )
        ).toEqual(['plan_zone', 'plan_stopped']);
    });

    it('매수 신호만 고르면 골든크로스, 52주 신고가, RSI 과매도만 싣는다', () => {
        const plan = planFor([
            { kind: 'symbol', symbol: 'AAPL', categories: ['bullish'] },
        ]);

        expect(lineKinds(plan)).toEqual([
            'golden_cross',
            'new_52w_high',
            'rsi_oversold',
        ]);
    });

    it('매도 신호만 고르면 데드크로스, 52주 신저가, RSI 과매수만 싣는다', () => {
        const plan = planFor([
            { kind: 'symbol', symbol: 'AAPL', categories: ['bearish'] },
        ]);

        expect(lineKinds(plan)).toEqual([
            'death_cross',
            'new_52w_low',
            'rsi_overbought',
        ]);
    });

    it('범주를 거른 뒤 종목당 상한을 센다(매도 신호만 받는 사람은 상한 3줄을 매도로 채운다)', () => {
        const plan = planFor([
            {
                kind: 'symbol',
                symbol: 'AAPL',
                categories: ['bearish', 'trend'],
            },
        ]);

        expect(lineKinds(plan)).toEqual([
            'trend',
            'death_cross',
            'new_52w_low',
        ]);
    });

    it('종목마다 자기 항목의 범주만 쓴다(다른 종목의 선택이 섞이지 않는다)', () => {
        const plan = planMailAlertItems(
            input({
                topics: [
                    { kind: 'symbol', symbol: 'AAPL', categories: ['trend'] },
                    { kind: 'symbol', symbol: 'MSFT', categories: ['bullish'] },
                    { kind: 'symbol_fear_greed', symbol: 'MSFT' },
                ],
                marketOf: new Map([
                    ['AAPL', 'us'],
                    ['MSFT', 'us'],
                ]),
                computed: new Map([
                    ['AAPL', judged(['golden_cross'])],
                    ['MSFT', judged(['golden_cross'])],
                ]),
                changes: new Map([
                    ['AAPL', [TREND]],
                    ['MSFT', [TREND]],
                ]),
            })
        );

        expect(
            plan.sections.mine.map(item =>
                item.kind === 'signal'
                    ? `${item.symbol}:${item.signalType}`
                    : `${item.symbol}:${item.change.kind}`
            )
        ).toEqual(['AAPL:trend', 'MSFT:golden_cross']);
    });

    it('거른 줄은 키도 남기지 않는다(나중에 범주를 켜면 그때 새 줄로 올라온다)', () => {
        const plan = planFor([
            { kind: 'symbol', symbol: 'AAPL', categories: ['trend'] },
        ]);

        expect(plan.itemKeys).toEqual(['t:us:AAPL']);
        expect(plan.overflowKeys).toEqual([]);
    });

    it('보유·관심종목 전체로 담은 종목은 고른 범주와 상관없이 모든 범주를 받는다(합집합)', () => {
        const plan = planFor(
            [{ kind: 'symbol', symbol: 'AAPL', categories: ['trend'] }],
            ['AAPL']
        );

        expect(lineKinds(plan)).toEqual(['trend', 'level', 'plan_zone']);
    });

    it('세부 선택이 없는 항목과 함께면 모든 범주다', () => {
        const plan = planFor([
            { kind: 'symbol', symbol: 'AAPL', categories: ['trend'] },
            symbolTopic('AAPL'),
        ]);

        expect(lineKinds(plan)).toEqual(['trend', 'level', 'plan_zone']);
    });

    describe('종목 공포 탐욕 구간 선택', () => {
        const ENTRY = (zone: FearGreedZoneEntry['zone']) => ({
            zone,
            date: '2026-11-24',
            score: 40,
        });
        function fgPlan(
            zones: readonly FearGreedZoneEntry['zone'][] | undefined,
            entryZone: FearGreedZoneEntry['zone']
        ) {
            return planMailAlertItems(
                input({
                    topics: [
                        zones === undefined
                            ? { kind: 'symbol_fear_greed', symbol: 'NVDA' }
                            : {
                                  kind: 'symbol_fear_greed',
                                  symbol: 'NVDA',
                                  zones,
                              },
                    ],
                    marketOf: new Map([['NVDA', 'us']]),
                    symbolFearGreed: new Map([['NVDA', ENTRY(entryZone)]]),
                })
            );
        }

        it('구간을 고르지 않은 항목(기존 구독자)은 극단 구간만 받는다', () => {
            expect(
                fgPlan(undefined, 'EXTREME_GREED').sections.symbolFearGreed
            ).toHaveLength(1);
            expect(fgPlan(undefined, 'FEAR').sections.symbolFearGreed).toEqual(
                []
            );
            expect(
                fgPlan(undefined, 'NEUTRAL').sections.symbolFearGreed
            ).toEqual([]);
        });

        it('고른 구간에 들어서면 그 구간 이름으로 싣고 키는 sf:종목:구간이다', () => {
            const plan = fgPlan(['FEAR', 'GREED'], 'FEAR');

            expect(plan.sections.symbolFearGreed).toEqual([
                {
                    kind: 'symbol_fear_greed',
                    market: 'us',
                    symbol: 'NVDA',
                    zone: 'FEAR',
                    date: '2026-11-24',
                    score: 40,
                },
            ]);
            expect(plan.itemKeys).toEqual(['sf:NVDA:FEAR']);
        });

        it('종목 공포 탐욕 항목이 아닌 항목(추세·신호)만 가진 종목의 구간 진입은 싣지 않는다', () => {
            const plan = planMailAlertItems(
                input({
                    topics: [symbolTopic('NVDA')],
                    marketOf: new Map([['NVDA', 'us']]),
                    symbolFearGreed: new Map([['NVDA', ENTRY('EXTREME_FEAR')]]),
                })
            );

            expect(plan.sections.symbolFearGreed).toEqual([]);
        });

        it('고르지 않은 구간에 들어선 것은 싣지 않는다', () => {
            expect(
                fgPlan(['FEAR', 'GREED'], 'NEUTRAL').sections.symbolFearGreed
            ).toEqual([]);
            expect(
                fgPlan(['FEAR'], 'EXTREME_FEAR').sections.symbolFearGreed
            ).toEqual([]);
        });
    });
});
