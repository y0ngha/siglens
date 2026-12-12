vi.mock('server-only', () => ({}));

import {
    detectNewConfirmedSignals,
    type Bar,
    type FearGreedReading,
} from '@y0ngha/siglens-core';
import {
    dataOnlyArticle,
    publishedArticle,
} from '@/entities/mail-alert/__tests__/fixtures/marketWrapArticle';
import { MAIL_ALERT_CHANGE_SIGNAL_TYPES } from '@/entities/mail-alert/lib/mailAlertConstants';
import {
    MS_PER_DAY,
    MS_PER_HOUR,
    MS_PER_MINUTE,
    MS_PER_SECOND,
    SECONDS_PER_DAY,
} from '@/shared/config/time';
import {
    expectLogWithoutPlantedSecrets,
    plantedDbError,
} from '@/shared/test-utils/plantedDbError';
import {
    checkSignalReadiness,
    COMPUTE_CONCURRENCY,
    expectedMarketWrapSession,
    expectedSessions,
    loadComputedSources,
    loadEpisodes,
    loadFearGreedSources,
    loadMarketWrapSource,
    loadSymbolFearGreedSources,
    type AlertSourceDeps,
    type ExpectedSessions,
} from '../collectAlertSources';

function isoOf(index: number): string {
    return new Date(
        Date.UTC(2026, 0, 1) + index * SECONDS_PER_DAY * MS_PER_SECOND
    )
        .toISOString()
        .slice(0, 10);
}

/** 평평한 일봉 `count`개 — 날짜는 2026-01-01부터 하루씩. */
function flatBars(count: number, close = 100): Bar[] {
    return Array.from({ length: count }, (_, i) => ({
        time: Date.UTC(2026, 0, 1) / MS_PER_SECOND + i * SECONDS_PER_DAY,
        open: close,
        high: close,
        low: close,
        close,
        volume: 1000,
    }));
}

/** 마지막 봉이 장기 횡보를 뚫고 올라 52주 신고가를 새로 여는 봉 열. */
function breakoutBars(count: number): Bar[] {
    const flat = flatBars(count - 1);
    const last = flat.at(-1);
    return [
        ...flat,
        {
            time: (last?.time ?? 0) + SECONDS_PER_DAY,
            open: 100,
            high: 130,
            low: 100,
            close: 130,
            volume: 5000,
        },
    ];
}

const EXPECTED: ExpectedSessions = {
    signals: { us: '2026-11-24', kr: '2026-11-25' },
    fearGreed: { us: '2026-11-23', kr: '2026-11-25', crypto: '2026-11-24' },
};

function deps(overrides: Partial<AlertSourceDeps> = {}): AlertSourceDeps {
    return {
        signalHistory: {
            latestRecordedSession: vi.fn().mockResolvedValue(null),
            findEpisodesStartedOn: vi.fn().mockResolvedValue([]),
        },
        loadFearGreedHistory: vi.fn().mockResolvedValue([]),
        loadDailyBars: vi.fn().mockResolvedValue([]),
        ...overrides,
    };
}

describe('expectedSessions', () => {
    it('미국 신호는 마감 + 정착 15분, 한국은 35분 뒤부터 그날 세션이다', () => {
        // 월요일 16:00 ET = 21:00Z 마감. 정착 15분이 지난 21:20Z부터 그날 세션이다.
        const afterSettle = expectedSessions(new Date('2026-11-23T21:20:00Z'));
        const beforeSettle = expectedSessions(new Date('2026-11-23T21:10:00Z'));

        expect(afterSettle.signals.us).toBe('2026-11-23');
        expect(beforeSettle.signals.us).toBe('2026-11-20');
    });

    it('한국 신호·공포탐욕은 마감 15:30 KST + 35분 뒤에 그날 세션이다', () => {
        // 2026-11-24 화 16:10 KST = 07:10Z
        expect(
            expectedSessions(new Date('2026-11-24T07:10:00Z')).signals.kr
        ).toBe('2026-11-24');
        expect(
            expectedSessions(new Date('2026-11-24T06:50:00Z')).signals.kr
        ).toBe('2026-11-23');
        expect(
            expectedSessions(new Date('2026-11-24T07:10:00Z')).fearGreed.kr
        ).toBe('2026-11-24');
    });

    it('미국 공포탐욕은 발행 버퍼(4시간)를 따라 신호보다 한 세션 늦다', () => {
        // 화 07:05 KST(= 월 22:05Z): 신호는 월요일 세션, 공포탐욕 판독은 아직 직전 금요일까지
        const now = new Date('2026-11-23T22:05:00Z');
        const sessions = expectedSessions(now);

        expect(sessions.signals.us).toBe('2026-11-23');
        expect(sessions.fearGreed.us).toBe('2026-11-20');
    });

    it('크립토 공포탐욕은 어제(UTC)다', () => {
        expect(
            expectedSessions(new Date('2026-11-24T22:05:00Z')).fearGreed.crypto
        ).toBe('2026-11-23');
    });
});

describe('공포탐욕 진입일과 발송일의 간격', () => {
    /**
     * 항목이 처음 "기대 세션"이 되는 07:05 KST 알림 날짜(KST 날짜)를 찾는다. 진입일은 그 시장의 세션 날짜다.
     * 카드의 안내 문구("점수가 확정된 뒤 한국 시간 아침")가 이 간격에 기대므로 값을 고정한다.
     */
    function firstSendDate(
        market: 'us' | 'kr' | 'crypto',
        entryDate: string
    ): string | null {
        const base = Date.parse(`${entryDate}T00:00:00Z`);
        const days = Array.from({ length: 6 }, (_, i) => i);
        // 07:05 KST = 전날 22:05Z
        const found = days
            .map(
                i =>
                    new Date(
                        base +
                            i * MS_PER_DAY +
                            22 * MS_PER_HOUR +
                            5 * MS_PER_MINUTE
                    )
            )
            .find(now => expectedSessions(now).fearGreed[market] === entryDate);
        return found === undefined
            ? null
            : new Date(found.getTime() + 9 * 3_600_000)
                  .toISOString()
                  .slice(0, 10);
    }

    it('미국은 진입일 + 2일, 한국은 + 1일, 크립토는 + 2일 아침(평일)이다', () => {
        // 화요일 세션 기준
        expect(firstSendDate('us', '2026-11-24')).toBe('2026-11-26');
        expect(firstSendDate('kr', '2026-11-24')).toBe('2026-11-25');
        expect(firstSendDate('crypto', '2026-11-24')).toBe('2026-11-26');
    });
});

describe('checkSignalReadiness', () => {
    it('기록기가 기대 세션 이상까지 남긴 시장만 준비됐다', async () => {
        const latest = vi.fn(async (market: 'us' | 'kr') =>
            market === 'us' ? '2026-11-24' : '2026-11-24'
        );
        const result = await checkSignalReadiness(
            deps({
                signalHistory: {
                    latestRecordedSession: latest,
                    findEpisodesStartedOn: vi.fn(),
                },
            }),
            EXPECTED
        );

        expect(result).toEqual({ us: true, kr: false });
    });

    it('기록이 전혀 없으면(null) 준비되지 않았다', async () => {
        await expect(checkSignalReadiness(deps(), EXPECTED)).resolves.toEqual({
            us: false,
            kr: false,
        });
    });

    it('기대 세션보다 앞선 기록도 준비로 본다(이어진 에피소드가 올린 마지막 포착일)', async () => {
        const result = await checkSignalReadiness(
            deps({
                signalHistory: {
                    latestRecordedSession: vi
                        .fn()
                        .mockResolvedValue('2026-12-01'),
                    findEpisodesStartedOn: vi.fn(),
                },
            }),
            EXPECTED
        );

        expect(result).toEqual({ us: true, kr: true });
    });
});

describe('loadEpisodes', () => {
    it('알림 유형만 남기고 이름·변동률을 옮긴다', async () => {
        const findEpisodesStartedOn = vi.fn().mockResolvedValue([
            {
                symbol: 'AAPL',
                signalType: 'golden_cross',
                changePercent: 2,
                koreanName: null,
            },
            {
                symbol: 'XYZ',
                signalType: 'cci_oversold',
                changePercent: 1,
                koreanName: null,
            },
            {
                symbol: '005930.KS',
                signalType: 'new_52w_high',
                changePercent: -1,
                koreanName: '삼성전자',
            },
        ]);

        const rows = await loadEpisodes(
            deps({
                signalHistory: {
                    latestRecordedSession: vi.fn(),
                    findEpisodesStartedOn,
                },
            }),
            'kr',
            '2026-11-25'
        );

        expect(rows).toEqual([
            {
                symbol: 'AAPL',
                signalType: 'golden_cross',
                changePercent: 2,
                name: null,
            },
            {
                symbol: '005930.KS',
                signalType: 'new_52w_high',
                changePercent: -1,
                name: '삼성전자',
            },
        ]);
        expect(findEpisodesStartedOn).toHaveBeenCalledWith(
            'kr',
            '2026-11-25',
            expect.arrayContaining(['golden_cross', 'new_52w_high'])
        );
    });
});

describe('loadFearGreedSources', () => {
    /** 40세션 중립 뒤 마지막 세션이 극단적 공포로 들어서는 기록. */
    function historyEnteringFear(lastDate: string): FearGreedReading[] {
        const neutral = Array.from(
            { length: 40 },
            (_, i): FearGreedReading => ({
                date: isoOf(i),
                score: 50,
                label: 'NEUTRAL',
            })
        );
        return [
            ...neutral,
            { date: lastDate, score: 18, label: 'EXTREME_FEAR' },
        ];
    }

    it('기대 세션에 극단 구간 진입이 있으면 항목으로 돌려준다(코어 판정 그대로)', async () => {
        const history = historyEnteringFear('2026-11-24');
        const result = await loadFearGreedSources(
            deps({ loadFearGreedHistory: vi.fn().mockResolvedValue(history) }),
            ['crypto'],
            EXPECTED
        );

        expect(result.notReady).toEqual([]);
        expect(result.entries.get('crypto')).toEqual({
            zone: 'EXTREME_FEAR',
            date: '2026-11-24',
            score: 18,
        });
    });

    it('극단이 아닌 구간에 라벨이 바뀌어 들어서도 항목으로 돌려준다(고른 구간인지는 메일을 짤 때 거른다)', async () => {
        const history = historyEnteringFear('2026-11-24').slice(0, -1);
        const intoFear = [
            ...history,
            { date: '2026-11-24', score: 35, label: 'FEAR' as const },
        ];
        const result = await loadFearGreedSources(
            deps({ loadFearGreedHistory: vi.fn().mockResolvedValue(intoFear) }),
            ['crypto'],
            EXPECTED
        );

        expect(result.entries.get('crypto')).toEqual({
            zone: 'FEAR',
            date: '2026-11-24',
            score: 35,
        });
    });

    it('진입이 없는 날은 준비됐지만 항목이 없다', async () => {
        const history = historyEnteringFear('2026-11-24').slice(0, -1);
        const withDate = [
            ...history,
            { date: '2026-11-24', score: 50, label: 'NEUTRAL' as const },
        ];
        const result = await loadFearGreedSources(
            deps({ loadFearGreedHistory: vi.fn().mockResolvedValue(withDate) }),
            ['crypto'],
            EXPECTED
        );

        expect(result.notReady).toEqual([]);
        expect(result.entries.size).toBe(0);
    });

    it('판독의 마지막 날짜가 기대 세션보다 앞서면 준비되지 않았다', async () => {
        const result = await loadFearGreedSources(
            deps({
                loadFearGreedHistory: vi
                    .fn()
                    .mockResolvedValue(historyEnteringFear('2026-11-23')),
            }),
            ['crypto'],
            EXPECTED
        );

        expect(result.notReady).toEqual(['fg:crypto']);
        expect(result.entries.size).toBe(0);
    });

    it('빈 기록(판독 없음)은 준비되지 않았다', async () => {
        const result = await loadFearGreedSources(deps(), ['kr'], EXPECTED);

        expect(result.notReady).toEqual(['fg:kr']);
    });

    it('판독을 못 읽은 시장만 준비 안 됨으로 두고 나머지는 계속한다', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const loadFearGreedHistory = vi.fn(async (market: string) => {
            if (market === 'us') throw new Error('provider down');
            return historyEnteringFear('2026-11-24');
        });

        const result = await loadFearGreedSources(
            deps({ loadFearGreedHistory }),
            ['us', 'crypto'],
            EXPECTED
        );

        expect(result.notReady).toEqual(['fg:us']);
        expect(result.entries.get('crypto')?.zone).toBe('EXTREME_FEAR');
    });

    it('구독자가 없는 시장은 읽지 않는다', async () => {
        const loadFearGreedHistory = vi.fn().mockResolvedValue([]);

        const result = await loadFearGreedSources(
            deps({ loadFearGreedHistory }),
            [],
            EXPECTED
        );

        expect(loadFearGreedHistory).not.toHaveBeenCalled();
        expect(result).toEqual({ entries: new Map(), notReady: [] });
    });
});

describe('loadComputedSources', () => {
    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    it('마지막 봉이 기대 세션이면 코어가 판정한 새 신호를 알림 유형만 돌려준다', async () => {
        const bars = breakoutBars(300);
        const lastDate = new Date((bars.at(-1)?.time ?? 0) * MS_PER_SECOND)
            .toISOString()
            .slice(0, 10);

        const result = await loadComputedSources(
            deps({ loadDailyBars: vi.fn().mockResolvedValue(bars) }),
            [{ symbol: 'PLTR', market: 'us', sessionDate: lastDate }]
        );

        expect(result.noFreshBar).toBe(0);
        expect(result.computeErrors).toBe(0);
        expect(result.computedSymbols).toBe(1);
        const computed = result.computed.get('PLTR');
        const rawTypes = detectNewConfirmedSignals(bars).map(
            signal => signal.type
        );
        expect(computed?.sessionDate).toBe(lastDate);
        expect(computed?.changePercent).toBeCloseTo(30, 5);
        // 같은 봉에서 코어가 내는 새 신호 중 알림 유형만 남는다(허브 밖 유형은 걸러진다).
        expect(computed?.signalTypes).toEqual(
            rawTypes.filter(type =>
                MAIL_ALERT_CHANGE_SIGNAL_TYPES.some(allowed => allowed === type)
            )
        );
        expect(computed?.signalTypes.length).toBeGreaterThan(0);
        expect(rawTypes.length).toBeGreaterThan(
            computed?.signalTypes.length ?? 0
        );
    });

    it('신호가 없는 날도 판정은 했으므로 빈 목록으로 돌려준다', async () => {
        const bars = flatBars(300);
        const lastDate = new Date((bars.at(-1)?.time ?? 0) * MS_PER_SECOND)
            .toISOString()
            .slice(0, 10);

        const result = await loadComputedSources(
            deps({ loadDailyBars: vi.fn().mockResolvedValue(bars) }),
            [{ symbol: 'FLAT', market: 'us', sessionDate: lastDate }]
        );

        expect(result.computed.get('FLAT')?.signalTypes).toEqual([]);
    });

    it('마지막 봉이 기대 세션이 아니면 판정하지 않고 센다', async () => {
        const result = await loadComputedSources(
            deps({
                loadDailyBars: vi.fn().mockResolvedValue(breakoutBars(300)),
            }),
            [{ symbol: 'STALE', market: 'us', sessionDate: '2099-01-01' }]
        );

        expect(result.computed.size).toBe(0);
        expect(result.noFreshBar).toBe(1);
        expect([...result.notReadySymbols]).toEqual(['STALE']);
    });

    it('기대 세션보다 뒤의 봉은 잘라 내고 그 세션의 마지막 봉으로 판정한다', async () => {
        const bars = breakoutBars(300);
        const session = new Date((bars.at(-2)?.time ?? 0) * MS_PER_SECOND)
            .toISOString()
            .slice(0, 10);

        const result = await loadComputedSources(
            deps({ loadDailyBars: vi.fn().mockResolvedValue(bars) }),
            [{ symbol: 'LATE', market: 'us', sessionDate: session }]
        );

        // 돌파 봉은 잘려 나가 신호가 없다.
        expect(result.computed.get('LATE')?.signalTypes).toEqual([]);
        expect(result.noFreshBar).toBe(0);
    });

    it('봉이 비었으면 신선한 봉이 없는 것으로 센다', async () => {
        const result = await loadComputedSources(deps(), [
            { symbol: 'EMPTY', market: 'us', sessionDate: '2026-11-24' },
        ]);

        expect(result.noFreshBar).toBe(1);
    });

    it('한 종목의 일봉 실패는 그 종목만 오류로 세고 나머지는 계속한다', async () => {
        const loadDailyBars = vi.fn(async (symbol: string) => {
            if (symbol === 'BAD') throw new Error('fmp 429');
            return flatBars(300);
        });
        const session = isoOf(299);

        const result = await loadComputedSources(deps({ loadDailyBars }), [
            { symbol: 'BAD', market: 'us', sessionDate: session },
            { symbol: 'GOOD', market: 'us', sessionDate: session },
        ]);

        expect(result.computeErrors).toBe(1);
        expect(result.barLoadErrors).toBe(1);
        expect(result.computed.has('GOOD')).toBe(true);
        expect(result.computed.has('BAD')).toBe(false);
        expect(result.computedSymbols).toBe(2);
        expect([...result.notReadySymbols]).toEqual(['BAD']);
    });

    it('일봉을 동시에 받는 수는 상한을 넘지 않는다', async () => {
        const state = { running: 0, peak: 0 };
        // 호출마다 수동으로 풀어 주는 deferred — 겹침이 시간이 아니라 순서로 정해진다.
        const releases: Array<() => void> = [];
        const loadDailyBars = async (): Promise<Bar[]> => {
            state.running += 1;
            state.peak = Math.max(state.peak, state.running);
            await new Promise<void>(resolve => releases.push(resolve));
            state.running -= 1;
            return [];
        };
        const targets = Array.from(
            { length: COMPUTE_CONCURRENCY * 3 },
            (_, i) => ({
                symbol: `S${i}`,
                market: 'us' as const,
                sessionDate: '2026-11-24',
            })
        );

        let done = false;
        const run = loadComputedSources(deps({ loadDailyBars }), targets).then(
            () => {
                done = true;
            }
        );
        // 상한만큼 채워질 때까지 기다린 뒤, 끝날 때까지 한 묶음씩 풀어 준다.
        await vi.waitFor(() =>
            expect(releases.length).toBe(COMPUTE_CONCURRENCY)
        );
        while (!done) {
            releases.splice(0).forEach(release => release());
            await vi.waitFor(() =>
                expect(done || releases.length > 0).toBe(true)
            );
        }
        await run;

        expect(state.peak).toBe(COMPUTE_CONCURRENCY);
    });
});

describe('loadComputedSources: 달라진 점', () => {
    const T0 = 1_700_000_000;
    /** 60봉 횡보 뒤 계단식 상승. 64봉에서 어제(109)와 오늘(112) 사이에 추세 판정이 중립에서 강세로 바뀐다. */
    const CLOSES = [
        ...Array.from({ length: 60 }, (_, i) => 100 + (i % 2 ? 0.5 : -0.5)),
        ...Array.from({ length: 25 }, (_, i) => 100 + (i + 1) * 3),
    ];
    const mkBars = (closes: readonly number[]): Bar[] =>
        closes.map((close, i) => ({
            time: T0 + i * SECONDS_PER_DAY,
            open: close,
            high: close + 1,
            low: close - 1,
            close,
            volume: 1000,
        }));
    const BARS = mkBars(CLOSES.slice(0, 64));
    const ANALYZED_AT = new Date(
        (BARS[60]?.time ?? 0) * MS_PER_SECOND
    ).toISOString();
    const GENERATED_AT = new Date(ANALYZED_AT);

    /** `analysis_history.result` 모양: 지지선 110(어제 109 → 오늘 112로 위로 건넘), 진입 구간 111~113. */
    function storedResult(scale = 1): unknown {
        return {
            keyLevels: {
                support: [{ price: 110 * scale }],
                resistance: [{ price: 140 * scale }],
            },
            actionRecommendation: {
                entryPrices: [111 * scale, 113 * scale],
                stopLoss: 100 * scale,
                takeProfitPrices: [140 * scale],
            },
        };
    }

    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
    });

    function run(
        references?: Parameters<typeof loadComputedSources>[2],
        bars: readonly Bar[] = BARS
    ) {
        return loadComputedSources(
            deps({ loadDailyBars: vi.fn().mockResolvedValue(bars) }),
            [
                {
                    symbol: 'AAPL',
                    market: 'us',
                    sessionDate: new Date(
                        (bars.at(-1)?.time ?? 0) * MS_PER_SECOND
                    )
                        .toISOString()
                        .slice(0, 10),
                },
            ],
            references
        );
    }

    it('분석이 없어도 어제와 오늘 종가 사이의 추세 변화를 읽는다', async () => {
        const result = await run();

        expect(result.readings.get('AAPL')).toEqual({
            trend: [{ kind: 'trend', from: 'neutral', to: 'bullish' }],
            byTier: new Map(),
        });
        expect(result.referencesUsed).toBe(0);
    });

    it('추세가 그대로인 날은 달라진 점이 없다', async () => {
        const result = await run(undefined, mkBars(CLOSES.slice(0, 60)));

        expect(result.readings.get('AAPL')?.trend).toEqual([]);
    });

    it('가격대를 보는 등급은 그 분석의 가격 판정과 진입 구간 변화를 가격대 순으로 받는다', async () => {
        const result = await run({
            rows: new Map([
                ['AAPL', { generatedAt: GENERATED_AT, result: storedResult() }],
            ]),
            tiers: ['member'],
        });

        expect(result.referencesUsed).toBe(1);
        const lines = result.readings.get('AAPL')?.byTier.get('member');
        expect(lines?.map(line => line.kind)).toEqual(['plan_zone', 'level']);
        expect(lines?.[0]).toMatchObject({
            kind: 'plan_zone',
            position: 'in_zone',
            low: 111,
            high: 113,
            close: 112,
            analyzedAt: ANALYZED_AT,
        });
        expect(lines?.[1]).toMatchObject({
            kind: 'level',
            side: 'support',
            direction: 'up',
            price: 110,
            close: 112,
        });
        // 줄에는 추세가 섞이지 않는다(추세는 모두에게 같은 줄이라 따로 둔다).
        expect(lines?.some(line => line.kind === 'trend')).toBe(false);
    });

    it('가격대를 보지 못하는 등급(free)은 분석이 있어도 가격대·구간 줄이 없다', async () => {
        const result = await run({
            rows: new Map([
                ['AAPL', { generatedAt: GENERATED_AT, result: storedResult() }],
            ]),
            tiers: ['free'],
        });

        expect(result.readings.get('AAPL')?.byTier.size).toBe(0);
        expect(result.referencesUsed).toBe(0);
    });

    it('읽을 수 없는 분석이나 분석이 없는 종목은 가격대 줄이 없다', async () => {
        const unreadable = await run({
            rows: new Map([
                ['AAPL', { generatedAt: GENERATED_AT, result: 'broken' }],
            ]),
            tiers: ['member'],
        });
        const missing = await run({ rows: new Map(), tiers: ['member'] });

        expect(unreadable.readings.get('AAPL')?.byTier.size).toBe(0);
        expect(missing.readings.get('AAPL')?.byTier.size).toBe(0);
    });

    it('분할로 가격 척도가 달라진 분석(가격대가 지금 봉의 3배)은 쓰지 않는다', async () => {
        const result = await run({
            rows: new Map([
                [
                    'AAPL',
                    {
                        generatedAt: GENERATED_AT,
                        result: storedResult(3),
                    },
                ],
            ]),
            tiers: ['member'],
        });

        expect(result.readings.get('AAPL')?.byTier.size).toBe(0);
        expect(result.referencesUsed).toBe(0);
        // 추세는 분석과 무관하게 읽는다.
        expect(result.readings.get('AAPL')?.trend).toHaveLength(1);
    });

    it('척도는 분석 시각에 이미 마감돼 있던 봉과 견준다(장 시작 전 분석이 아직 열리지 않은 그날 봉에 붙지 않는다)', async () => {
        // UTC 자정 일봉. 2026-11-18(수) 봉만 종가가 두 배다. 그날 03:00Z(한국 낮, 미국 개장 전) 분석의 마지막 마감
        // 세션은 11-17이므로 기준 종가는 100이다. 분석 시각 이전 봉(11-18, 종가 200)으로 견주면 중앙값이 가드 밖이다.
        const start = Date.parse('2026-09-01T00:00:00Z');
        const days = Math.round(
            (Date.parse('2026-11-19T00:00:00Z') - start) / MS_PER_DAY
        );
        const bars: Bar[] = Array.from({ length: days + 1 }, (_, i) => {
            const time = (start + i * MS_PER_DAY) / MS_PER_SECOND;
            const close =
                new Date(time * MS_PER_SECOND).toISOString().slice(0, 10) >=
                '2026-11-18'
                    ? 200
                    : 100;
            return {
                time,
                open: close,
                high: close + 1,
                low: close - 1,
                close,
                volume: 1000,
            };
        });
        const reference = {
            generatedAt: new Date('2026-11-18T03:00:00Z'),
            result: storedResult(),
        };

        const result = await run(
            { rows: new Map([['AAPL', reference]]), tiers: ['member'] },
            bars
        );

        expect(result.computed.has('AAPL')).toBe(true);
        expect(result.referencesUsed).toBe(1);
        expect(result.readings.get('AAPL')?.byTier.has('member')).toBe(true);
    });

    it('분석 시점의 봉을 찾지 못하면(봉보다 이른 분석) 쓰지 않는다', async () => {
        const result = await run({
            rows: new Map([
                [
                    'AAPL',
                    {
                        generatedAt: new Date('2000-01-01T00:00:00Z'),
                        result: storedResult(),
                    },
                ],
            ]),
            tiers: ['member'],
        });

        expect(result.readings.get('AAPL')?.byTier.size).toBe(0);
    });

    it('한 번의 일봉 읽기로 신호와 변화를 함께 읽고, 신호는 MACD 교차를 뺀 유형만이다', async () => {
        const loadDailyBars = vi.fn().mockResolvedValue(breakoutBars(300));
        const lastDate = new Date(
            (breakoutBars(300).at(-1)?.time ?? 0) * MS_PER_SECOND
        )
            .toISOString()
            .slice(0, 10);

        const result = await loadComputedSources(deps({ loadDailyBars }), [
            { symbol: 'PLTR', market: 'us', sessionDate: lastDate },
        ]);

        expect(loadDailyBars).toHaveBeenCalledTimes(1);
        expect(result.computed.get('PLTR')?.signalTypes).not.toContain(
            'macd_bullish_cross'
        );
        expect(result.readings.has('PLTR')).toBe(true);
    });

    it('신선한 봉이 없으면 달라진 점도 읽지 않는다', async () => {
        const result = await loadComputedSources(
            deps({ loadDailyBars: vi.fn().mockResolvedValue(BARS) }),
            [{ symbol: 'AAPL', market: 'us', sessionDate: '2099-01-01' }]
        );

        expect(result.readings.size).toBe(0);
        expect(result.noFreshBar).toBe(1);
    });
});

describe('loadSymbolFearGreedSources', () => {
    const SESSION = '2026-11-24';
    /** 40세션 중립 뒤 `lastDate`에 `last` 점수로 끝나는 종목 기록. */
    function history(
        lastDate: string,
        last: Pick<FearGreedReading, 'score' | 'label'>
    ): FearGreedReading[] {
        return [
            ...Array.from({ length: 40 }, (_, i): FearGreedReading => ({
                date: isoOf(i),
                score: 50,
                label: 'NEUTRAL',
            })),
            { date: lastDate, ...last },
        ];
    }
    const GREED_ENTRY = { score: 82.4, label: 'EXTREME_GREED' } as const;
    const target = (symbol: string, sessionDate = SESSION) => ({
        symbol,
        sessionDate,
    });

    it('기대 세션에 극단 구간에 들어선 종목만 항목으로 돌려준다(코어 판정 그대로)', async () => {
        const histories: Record<string, FearGreedReading[]> = {
            NVDA: history(SESSION, GREED_ENTRY),
            MSFT: history(SESSION, { score: 55, label: 'NEUTRAL' }),
        };
        const load = vi.fn(async (symbol: string) => histories[symbol] ?? []);

        const result = await loadSymbolFearGreedSources(
            { loadSymbolFearGreedHistory: load },
            [target('NVDA'), target('MSFT')]
        );

        expect(load).toHaveBeenCalledWith('NVDA');
        expect(load).toHaveBeenCalledWith('MSFT');
        expect([...result.entries]).toEqual([
            ['NVDA', { zone: 'EXTREME_GREED', date: SESSION, score: 82.4 }],
        ]);
        expect(result.notReadySymbols.size).toBe(0);
    });

    it('종목마다 자기 시장의 기대 세션으로 판정한다', async () => {
        const load = vi.fn(async (symbol: string) =>
            symbol === '005930.KS'
                ? history('2026-11-25', GREED_ENTRY)
                : history('2026-11-25', { score: 50, label: 'NEUTRAL' })
        );

        const result = await loadSymbolFearGreedSources(
            { loadSymbolFearGreedHistory: load },
            [target('005930.KS', '2026-11-25'), target('NVDA', SESSION)]
        );

        expect([...result.entries.keys()]).toEqual(['005930.KS']);
    });

    it('이미 극단 구간에 머물던 종목은 진입이 아니다', async () => {
        const staying = [
            ...history('2026-11-23', GREED_ENTRY),
            { date: SESSION, score: 90, label: 'EXTREME_GREED' as const },
        ];

        const result = await loadSymbolFearGreedSources(
            { loadSymbolFearGreedHistory: async () => staying },
            [target('NVDA')]
        );

        expect(result.entries.size).toBe(0);
        expect(result.notReadySymbols.size).toBe(0);
    });

    it('기록의 마지막 날짜가 기대 세션보다 앞서면 판정하지 않고 준비되지 않은 종목이다', async () => {
        const result = await loadSymbolFearGreedSources(
            {
                loadSymbolFearGreedHistory: async () =>
                    history('2026-11-23', GREED_ENTRY),
            },
            [target('NVDA')]
        );

        expect(result.entries.size).toBe(0);
        expect([...result.notReadySymbols]).toEqual(['NVDA']);
    });

    it('기대 세션 뒤의 날짜(진행 중인 봉)까지 온 기록도 기대 세션으로 판정한다', async () => {
        const withLaterBar = [
            ...history(SESSION, GREED_ENTRY),
            { date: '2026-11-25', score: 60, label: 'GREED' as const },
        ];

        const result = await loadSymbolFearGreedSources(
            { loadSymbolFearGreedHistory: async () => withLaterBar },
            [target('NVDA')]
        );

        expect(result.entries.get('NVDA')?.date).toBe(SESSION);
    });

    it('빈 기록과 읽다 던진 종목은 그 종목만 준비되지 않은 것으로 두고 나머지는 판정한다', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        const load = vi.fn(async (symbol: string) => {
            if (symbol === 'BROKEN') throw new Error('bars unavailable');
            return symbol === 'EMPTY' ? [] : history(SESSION, GREED_ENTRY);
        });

        const result = await loadSymbolFearGreedSources(
            { loadSymbolFearGreedHistory: load },
            [target('BROKEN'), target('EMPTY'), target('NVDA')]
        );

        expect([...result.notReadySymbols].toSorted()).toEqual([
            'BROKEN',
            'EMPTY',
        ]);
        expect([...result.entries.keys()]).toEqual(['NVDA']);
        expect(error).toHaveBeenCalledWith(
            expect.stringContaining('BROKEN'),
            expect.anything()
        );
        error.mockRestore();
    });

    it('로더가 없거나 대상이 없으면 아무것도 읽지 않고 빈 결과다', async () => {
        const load = vi.fn();

        await expect(
            loadSymbolFearGreedSources({}, [target('NVDA')])
        ).resolves.toEqual({
            entries: new Map(),
            notReadySymbols: new Set(),
        });
        await expect(
            loadSymbolFearGreedSources({ loadSymbolFearGreedHistory: load }, [])
        ).resolves.toEqual({
            entries: new Map(),
            notReadySymbols: new Set(),
        });
        expect(load).not.toHaveBeenCalled();
    });
});

describe('expectedMarketWrapSession', () => {
    /** 알림 패스가 도는 한국 시각(07:05, 08:05)을 UTC로 쓴 것. */
    const kst = (date: string, hhmm: string): Date =>
        new Date(`${date}T${hhmm}:00+09:00`);

    it.each([
        // 화~금 아침: 전날 ET 세션이 이미 끝나 있다.
        ['화 아침 → 월 세션', '2026-12-08', '07:05', '2026-12-07'],
        ['수 아침 → 화 세션', '2026-12-09', '07:05', '2026-12-08'],
        ['목 아침 → 수 세션', '2026-12-10', '07:05', '2026-12-09'],
        ['금 아침 → 목 세션', '2026-12-11', '07:05', '2026-12-10'],
        // 토요일 아침은 금요일 ET 세션이다.
        ['토 아침 → 금 세션', '2026-12-12', '07:05', '2026-12-11'],
        ['최종 슬롯(08시)도 같은 세션', '2026-12-10', '08:05', '2026-12-09'],
    ])('%s', (_label, date, time, expected) => {
        expect(expectedMarketWrapSession(kst(date, time))).toBe(expected);
    });

    it('일요일·월요일 아침은 없다: 금요일 세션은 토요일 아침에 이미 보냈다', () => {
        expect(
            expectedMarketWrapSession(kst('2026-12-13', '07:05'))
        ).toBeNull();
        expect(
            expectedMarketWrapSession(kst('2026-12-14', '07:05'))
        ).toBeNull();
        expect(
            expectedMarketWrapSession(kst('2026-12-14', '08:05'))
        ).toBeNull();
    });

    it('미국 휴장일 다음 아침은 없다(추수감사절 목요일 → 금요일 아침)', () => {
        // 2026-11-26(목)은 NYSE 휴장. 한국 금요일 아침(11-27)은 세션이 없다.
        expect(
            expectedMarketWrapSession(kst('2026-11-27', '07:05'))
        ).toBeNull();
        // 그 전날 수요일 세션은 목요일 아침에 보낸다.
        expect(expectedMarketWrapSession(kst('2026-11-26', '07:05'))).toBe(
            '2026-11-25'
        );
    });

    it('휴장일이 평일에 낀 크리스마스·신정 주간도 같은 규칙이다', () => {
        // 2026-12-25(금) 휴장 → 토요일(12-26) 아침은 목요일 세션이 아니라 없다.
        expect(
            expectedMarketWrapSession(kst('2026-12-26', '07:05'))
        ).toBeNull();
        // 12-25 아침(금)에는 24일(목) 세션이 있다.
        expect(expectedMarketWrapSession(kst('2026-12-25', '07:05'))).toBe(
            '2026-12-24'
        );
    });

    it('반장(추수감사절 다음 금요일 13:00 마감)도 그날 세션으로 센다', () => {
        // 2026-11-27(금)은 13:00 ET 조기 마감. 토요일 아침에 보낸다.
        expect(expectedMarketWrapSession(kst('2026-11-28', '07:05'))).toBe(
            '2026-11-27'
        );
    });

    it('서머타임에도 한국 07시가 ET 18시라 같은 날짜다(여름 20:00Z 마감)', () => {
        // 2026-07-08(수) 22:05Z = 07-09(목) 07:05 KST = 07-08 18:05 EDT.
        expect(
            expectedMarketWrapSession(new Date('2026-07-08T22:05:00Z'))
        ).toBe('2026-07-08');
        // 여름의 월요일 세션(07-06)은 화요일 아침에, 일요일·월요일 아침은 없다.
        expect(
            expectedMarketWrapSession(new Date('2026-07-06T22:05:00Z'))
        ).toBe('2026-07-06');
        expect(
            expectedMarketWrapSession(new Date('2026-07-12T22:05:00Z'))
        ).toBeNull();
    });

    it('서머타임이 시작·끝나는 주(3월 8일, 11월 1일)에도 세션이 어긋나지 않는다', () => {
        // 2026-03-09(월) 22:05Z = 03-10(화) 07:05 KST: 시작 직후 EDT.
        expect(
            expectedMarketWrapSession(new Date('2026-03-09T22:05:00Z'))
        ).toBe('2026-03-09');
        // 시작 전 금요일(03-06) 세션은 토요일 아침(03-07 07:05 KST)에 보낸다.
        expect(
            expectedMarketWrapSession(new Date('2026-03-06T22:05:00Z'))
        ).toBe('2026-03-06');
        // 2026-11-02(월) 22:05Z = 11-03(화) 07:05 KST: 종료 직후 EST.
        expect(
            expectedMarketWrapSession(new Date('2026-11-02T22:05:00Z'))
        ).toBe('2026-11-02');
    });
});

describe('loadMarketWrapSource', () => {
    /** 2026-12-10(목) 07:05 KST. 기대 세션은 12-09(수)다. */
    const FIRST = new Date('2026-12-09T22:05:00Z');
    /** 같은 날 08:05 KST. */
    const FINAL = new Date('2026-12-09T23:05:00Z');
    /** 2026-12-14(월) 07:05 KST. */
    const MONDAY = new Date('2026-12-13T22:05:00Z');

    it('발행된 글이 있으면 그 글로 만든 항목을 돌려준다', async () => {
        const load = vi.fn(async () => publishedArticle());

        const source = await loadMarketWrapSource(
            { loadMarketWrapArticle: load },
            FIRST
        );

        expect(load).toHaveBeenCalledWith('2026-12-09');
        expect(source).toMatchObject({
            status: 'ready',
            item: {
                kind: 'market_wrap',
                sessionDate: '2026-12-09',
                url: '/market/daily/us/2026-12-09',
            },
        });
    });

    it('표만 있는 글(data_only)도 읽는다: 요약 없이 표만 나간다', async () => {
        const source = await loadMarketWrapSource(
            { loadMarketWrapArticle: async () => dataOnlyArticle() },
            FIRST
        );

        expect(source).toMatchObject({
            status: 'ready',
            item: { summary: null },
        });
    });

    it('표 줄도 요약도 없는 글은 빈 섹션 대신 not_ready다', async () => {
        const base = dataOnlyArticle();
        const empty = {
            ...base,
            data: {
                ...base.data,
                indices: [],
                assets: [],
                treasury: null,
            },
        };

        expect(
            await loadMarketWrapSource(
                { loadMarketWrapArticle: async () => empty },
                FIRST
            )
        ).toEqual({ status: 'not_ready' });
    });

    it('글이 아직 없으면 not_ready다(07시 슬롯은 미루고 08시 슬롯은 요약 없이 보낸다)', async () => {
        const deps = { loadMarketWrapArticle: async () => null };

        expect(await loadMarketWrapSource(deps, FIRST)).toEqual({
            status: 'not_ready',
        });
        expect(await loadMarketWrapSource(deps, FINAL)).toEqual({
            status: 'not_ready',
        });
    });

    describe('아침 메일 전 국채 표 갱신', () => {
        it('갱신이 돌려준 글로 항목을 만든다(표의 국채 줄이 새 값이다)', async () => {
            const original = publishedArticle();
            const refreshed = {
                ...original,
                data: {
                    ...original.data,
                    treasury: {
                        asOf: '2026-12-09',
                        year2: 4.2,
                        year10: 4.51,
                        prevYear2: 4.1,
                        prevYear10: 4.4,
                        source: 'treasury.gov',
                    },
                },
            };
            const refresh = vi.fn(async () => refreshed);

            const source = await loadMarketWrapSource(
                {
                    loadMarketWrapArticle: async () => original,
                    refreshMarketWrapTreasury: refresh,
                },
                FIRST
            );

            expect(refresh).toHaveBeenCalledWith(original, FIRST);
            expect(source).toMatchObject({
                status: 'ready',
                item: {
                    rows: expect.arrayContaining([
                        expect.objectContaining({
                            key: 'us10y',
                            value: 4.51,
                        }),
                    ]),
                },
            });
        });

        it('갱신이 던져도 원래 글로 메일 항목을 만든다(메일을 막지 않는다)', async () => {
            const error = vi
                .spyOn(console, 'error')
                .mockImplementation(() => {});

            const source = await loadMarketWrapSource(
                {
                    loadMarketWrapArticle: async () => publishedArticle(),
                    refreshMarketWrapTreasury: async () => {
                        throw plantedDbError();
                    },
                },
                FIRST
            );

            expect(source).toMatchObject({ status: 'ready' });
            expect(error).toHaveBeenCalledWith(
                '[mail-alert] market wrap treasury refresh failed',
                expect.anything()
            );
            expectLogWithoutPlantedSecrets(error);
            error.mockRestore();
        });

        it('글이 없거나 실패한 글이면 갱신을 부르지 않는다', async () => {
            const refresh = vi.fn(async (article: unknown) => article);

            await loadMarketWrapSource(
                {
                    loadMarketWrapArticle: async () => null,
                    refreshMarketWrapTreasury: refresh as never,
                },
                FIRST
            );
            await loadMarketWrapSource(
                {
                    loadMarketWrapArticle: async () => ({
                        ...publishedArticle(),
                        status: 'failed' as const,
                    }),
                    refreshMarketWrapTreasury: refresh as never,
                },
                FIRST
            );

            expect(refresh).not.toHaveBeenCalled();
        });
    });

    it('실패한 글(failed)은 없는 글과 같다', async () => {
        const failed = {
            ...publishedArticle(),
            status: 'failed' as const,
            narrative: null,
            summary: null,
        };

        expect(
            await loadMarketWrapSource(
                { loadMarketWrapArticle: async () => failed },
                FIRST
            )
        ).toEqual({ status: 'not_ready' });
    });

    it('다른 세션의 글을 돌려주면 쓰지 않는다', async () => {
        expect(
            await loadMarketWrapSource(
                {
                    loadMarketWrapArticle: async () =>
                        publishedArticle({
                            slug: '2026-12-08',
                            sessionDate: '2026-12-08',
                        }),
                },
                FIRST
            )
        ).toEqual({ status: 'not_ready' });
    });

    it('읽기가 던지면 not_ready이고 오류 내용은 가려서 남긴다', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        const source = await loadMarketWrapSource(
            {
                loadMarketWrapArticle: async () => {
                    throw plantedDbError();
                },
            },
            FIRST
        );

        expect(source).toEqual({ status: 'not_ready' });
        expect(error).toHaveBeenCalledWith(
            '[mail-alert] market wrap article read failed',
            expect.anything()
        );
        expectLogWithoutPlantedSecrets(error);
        error.mockRestore();
    });

    it('일·월 아침과 휴장일 아침은 글을 읽지 않고 none이다', async () => {
        const load = vi.fn(async () => publishedArticle());

        expect(
            await loadMarketWrapSource({ loadMarketWrapArticle: load }, MONDAY)
        ).toEqual({ status: 'none' });
        expect(load).not.toHaveBeenCalled();
    });

    it('글을 읽는 수단이 없으면(공개 전 구성) none이다', async () => {
        expect(await loadMarketWrapSource({}, FIRST)).toEqual({
            status: 'none',
        });
    });
});
