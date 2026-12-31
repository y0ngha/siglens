import {
    calculateIndicators,
    US_EQUITY_SESSION,
    type Bar,
} from '@y0ngha/siglens-core';
import { describe, expect, it } from 'vitest';
import type { BarClock } from '@/features/agent-tools/lib/barRelations';
import {
    computeScanMetrics,
    formatScanLine,
    rankScanRows,
    SCAN_COLUMNS_NOTE,
    SCAN_SORT_BASIS,
    SCAN_SORT_KEYS,
    scanRanking,
    type ScanRow,
} from '@/features/agent-tools/lib/scanRows';

const DAY = 86_400;

/** 종가·거래량 배열에서 일봉을 만든다(시가·고가·저가는 종가와 같다). */
function barsOf(closes: readonly number[], volumes: readonly number[]): Bar[] {
    return closes.map((close, i) => ({
        time: 1_760_000_000 + i * DAY,
        open: close,
        high: close,
        low: close,
        close,
        volume: volumes[i] ?? 0,
    }));
}

const row = (over: Partial<ScanRow> & { symbol: string }): ScanRow => ({
    name: null,
    trend: 'sideways',
    rsi: 50,
    bullishSignals: 0,
    bearishSignals: 0,
    volumeRatio: 1,
    changePct: 0,
    ...over,
});

/** 마지막 봉까지 모두 끝난 뒤의 시계. */
const closedClock = (bars: readonly Bar[]): BarClock => ({
    session: US_EQUITY_SESSION,
    now: new Date(((bars.at(-1)?.time ?? 0) + 2 * DAY) * 1000),
});
/** 마지막 봉이 아직 차는 중인 시계(그 봉의 시각). */
const formingClock = (bars: readonly Bar[]): BarClock => ({
    session: US_EQUITY_SESSION,
    now: new Date((bars.at(-1)?.time ?? 0) * 1000),
});

describe('computeScanMetrics — 거래량 배수', () => {
    const ratioOf = (
        volumes: readonly number[],
        clockOf: (bars: readonly Bar[]) => BarClock
    ) => {
        const bars = barsOf(
            volumes.map(() => 10),
            volumes
        );
        return computeScanMetrics(
            bars,
            calculateIndicators(bars),
            '1Day',
            clockOf(bars)
        ).volumeRatio;
    };
    const twenty = Array.from({ length: 20 }, () => 100);

    it('마지막 봉의 거래량 ÷ 그 앞 20개 봉의 평균', () => {
        expect(ratioOf([...twenty, 250], closedClock)).toBe(2.5);
    });

    it('마지막 봉이 차는 중이면 마지막으로 끝난 봉의 배수다(덜 쌓인 거래량으로 배수를 깎지 않는다)', () => {
        expect(ratioOf([...twenty, 250, 5], formingClock)).toBe(2.5);
        // 끝난 뒤에는 그 봉의 배수: 5 ÷ ((19 × 100 + 250) / 20)
        expect(ratioOf([...twenty, 250, 5], closedClock)).toBe(0.05);
    });

    it('앞 봉이 20개에 못 미치거나 평균이 0이면 null', () => {
        expect(ratioOf(twenty, closedClock)).toBeNull();
        expect(ratioOf([...twenty.map(() => 0), 250], closedClock)).toBeNull();
        expect(ratioOf([], closedClock)).toBeNull();
    });

    it('소수 둘째 자리까지 반올림한다', () => {
        expect(ratioOf([...twenty.map(() => 3), 10], closedClock)).toBe(3.33);
    });
});

describe('computeScanMetrics', () => {
    // 60봉 우상향 + 거래량 일정, 마지막 봉만 거래량 3배.
    const closes = Array.from({ length: 80 }, (_, i) => 100 + i * 0.5);
    const volumes = closes.map((_, i) => (i === closes.length - 1 ? 300 : 100));
    const bars = barsOf(closes, volumes);
    const indicators = calculateIndicators(bars);

    it('추세·RSI·거래량 배수·변화율을 core 함수와 같은 봉에서 읽는다', () => {
        const metrics = computeScanMetrics(
            bars,
            indicators,
            '1Day',
            closedClock(bars)
        );
        expect(metrics.trend).toBe('uptrend');
        // 계속 오르기만 한 시리즈의 RSI는 100에 가깝다. 값 자체는 core 계산이고, 여기서는 소수 한 자리 반올림만 본다.
        expect(metrics.rsi).toBeGreaterThan(90);
        expect(Number.isInteger((metrics.rsi ?? 0) * 10)).toBe(true);
        expect(metrics.volumeRatio).toBe(3);
        // (139.5 - 139) / 139 = 0.36%
        expect(metrics.changePct).toBe(0.36);
        expect(metrics.bullishSignals).toBeGreaterThanOrEqual(0);
        expect(metrics.bearishSignals).toBeGreaterThanOrEqual(0);
    });

    it('진행 중인 마지막 봉은 거래량 기준에서만 물리고 변화율은 마지막 두 봉 그대로다', () => {
        const metrics = computeScanMetrics(
            bars,
            indicators,
            '1Day',
            formingClock(bars)
        );
        expect(metrics.volumeRatio).toBe(1);
        expect(metrics.changePct).toBe(0.36);
    });

    it('봉이 한 개뿐이면 변화율은 null이고 던지지 않는다', () => {
        const one = barsOf([100], [10]);
        const metrics = computeScanMetrics(
            one,
            calculateIndicators(one),
            '1Day',
            closedClock(one)
        );
        expect(metrics.changePct).toBeNull();
        expect(metrics.volumeRatio).toBeNull();
    });
});

describe('computeScanMetrics — 봉 주기', () => {
    // 천천히 오르다 마지막 봉만 내린다: 종가가 이동평균의 2% 안이지만 0.5 ATR보다는 멀다.
    const closes = Array.from(
        { length: 80 },
        (_, i) => 100 + i * 0.05 - (i === 79 ? 0.45 : 0)
    );
    const bars = barsOf(
        closes,
        closes.map(() => 100)
    );
    const indicators = calculateIndicators(bars);

    it('분봉은 지지·저항 근접을 ATR 기준으로 보고, 일봉은 2% 기준으로 본다', () => {
        const daily = computeScanMetrics(
            bars,
            indicators,
            '1Day',
            closedClock(bars)
        );
        const intraday = computeScanMetrics(
            bars,
            indicators,
            '5Min',
            closedClock(bars)
        );
        expect(daily.bullishSignals).toBe(intraday.bullishSignals + 1);
        expect(daily.bearishSignals).toBe(intraday.bearishSignals);
    });
});

describe('rankScanRows', () => {
    const rows = [
        row({
            symbol: 'A',
            rsi: 40,
            volumeRatio: 1.2,
            bullishSignals: 3,
            bearishSignals: 2,
            changePct: -1,
        }),
        row({
            symbol: 'B',
            rsi: 70,
            volumeRatio: 3,
            bullishSignals: 0,
            bearishSignals: 4,
            changePct: 2,
        }),
        row({
            symbol: 'C',
            rsi: null,
            volumeRatio: null,
            bullishSignals: 2,
            bearishSignals: 0,
            changePct: null,
        }),
        row({
            symbol: 'D',
            rsi: 55,
            volumeRatio: 3,
            bullishSignals: 1,
            bearishSignals: 1,
            changePct: 0.5,
        }),
    ];
    const order = (key: (typeof SCAN_SORT_KEYS)[number]) =>
        rankScanRows(rows, key).map(r => r.symbol);

    it('기준마다 큰 값이 먼저이고, 값이 없는 줄은 맨 뒤다', () => {
        expect(order('rsi')).toEqual(['B', 'D', 'A', 'C']);
        expect(order('change')).toEqual(['B', 'D', 'A', 'C']);
        expect(order('volume_ratio')).toEqual(['B', 'D', 'A', 'C']);
    });

    it('신호 기준은 상승 수 − 하락 수이고 값이 없는 줄이 없다', () => {
        // A +1, B -4, C +2, D 0
        expect(order('signals')).toEqual(['C', 'A', 'D', 'B']);
    });

    it('같은 값은 입력 순서를 지키고 입력 배열을 바꾸지 않는다', () => {
        // volume_ratio에서 B와 D는 같은 3 — 입력에서 B가 먼저다.
        expect(order('volume_ratio').slice(0, 2)).toEqual(['B', 'D']);
        const reversed = [...rows].reverse();
        expect(
            rankScanRows(reversed, 'volume_ratio')
                .map(r => r.symbol)
                .slice(0, 2)
        ).toEqual(['D', 'B']);
        expect(rows.map(r => r.symbol)).toEqual(['A', 'B', 'C', 'D']);
    });

    it('순위 기준 문구가 정렬 기준마다 있고 모두 방향을 밝힌다', () => {
        for (const key of SCAN_SORT_KEYS)
            expect(SCAN_SORT_BASIS[key]).toContain('highest first');
    });
});

describe('scanRanking', () => {
    const changes = (values: Record<string, number | null>) =>
        Object.entries(values).map(([symbol, changePct]) =>
            row({ symbol, changePct })
        );

    it('양 끝을 셋씩 싣고 값이 없는 종목은 unranked다', () => {
        expect(
            scanRanking(
                changes({ A: 1, B: 5, C: null, D: -3, E: 2, F: 0, G: 4 }),
                'change'
            )
        ).toEqual({
            byChangePct: { highest: ['B', 'G', 'E'], lowest: ['D', 'F', 'A'] },
            unranked: ['C'],
        });
    });

    it('모두 같은 값이면 아무도 빠지지 않고 tied로 밝힌다', () => {
        const all = ['A', 'B', 'C', 'D'];
        expect(
            scanRanking(changes({ A: 1, B: 1, C: 1, D: 1 }), 'change')
        ).toEqual({
            byChangePct: { highest: all, lowest: all },
            tied: [all],
            unranked: [],
        });
    });

    it('마지막으로 실은 종목과 같은 값은 이어 싣고, 입력 순서를 지킨다', () => {
        expect(
            scanRanking(
                changes({ A: 9, X: 5, B: 8, Y: 5, Z: 5, L: 1, M: 0, N: -1 }),
                'change'
            )
        ).toEqual({
            byChangePct: {
                highest: ['A', 'B', 'X', 'Y', 'Z'],
                lowest: ['N', 'M', 'L'],
            },
            tied: [['X', 'Y', 'Z']],
            unranked: [],
        });
    });

    it('한 끝은 여섯까지만 싣고 같은 값인 나머지는 수로 알린다', () => {
        const names = Array.from({ length: 9 }, (_, i) => `T${i}`);
        const tied = Object.fromEntries(names.map(name => [name, 2]));
        expect(
            scanRanking(
                changes({ TOP: 5, ...tied, LOW: 0, NONE: null }),
                'change'
            )
        ).toEqual({
            byChangePct: {
                highest: ['TOP', 'T0', 'T1', 'T2', 'T3', 'T4'],
                lowest: ['LOW', 'T0', 'T1', 'T2', 'T3', 'T4'],
            },
            tied: [['T0', 'T1', 'T2', 'T3', 'T4']],
            tiedMore: { highest: 4, lowest: 4 },
            unranked: ['NONE'],
        });
    });

    it('순위 이름은 정렬 기준을 따르고, 높은 쪽은 줄의 순서와 같다', () => {
        const rows = [
            row({ symbol: 'A', rsi: 40, volumeRatio: 9, bullishSignals: 1 }),
            row({ symbol: 'B', rsi: 70, volumeRatio: 3, bearishSignals: 1 }),
        ];
        const names = SCAN_SORT_KEYS.map(key => {
            const ranking = scanRanking(rows, key) ?? {};
            const [name = ''] = Object.keys(ranking);
            expect(ranking).toMatchObject({
                [name]: {
                    highest: rankScanRows(rows, key).map(r => r.symbol),
                },
            });
            return name;
        });
        expect(names).toEqual([
            'byRsi',
            'byVolumeRatio',
            'byNetSignals',
            'byChangePct',
        ]);
    });

    it('값이 있는 종목이 둘이 안 되면 null이다', () => {
        expect(scanRanking(changes({ A: 1 }), 'change')).toBeNull();
        expect(scanRanking(changes({ A: 1, B: null }), 'change')).toBeNull();
        expect(scanRanking([], 'change')).toBeNull();
    });
});

describe('formatScanLine', () => {
    it('종목·이름, 추세, RSI, 신호 수, 거래량 배수, 변화율을 한 줄에 싣는다', () => {
        expect(
            formatScanLine(
                row({
                    symbol: 'AAPL',
                    name: '애플',
                    trend: 'uptrend',
                    rsi: 58.2,
                    bullishSignals: 2,
                    bearishSignals: 1,
                    volumeRatio: 1.3,
                    changePct: 0.8,
                })
            )
        ).toBe(
            'AAPL 애플 | uptrend | RSI 58.2 | sig +2/-1 | vol 1.3x | chg +0.8%'
        );
    });

    it('값이 없으면 -이고, 음수 변화율은 부호를 그대로 둔다', () => {
        expect(
            formatScanLine(
                row({
                    symbol: 'X',
                    rsi: null,
                    volumeRatio: null,
                    changePct: null,
                })
            )
        ).toBe('X | sideways | RSI - | sig +0/-0 | vol - | chg -');
        expect(formatScanLine(row({ symbol: 'Y', changePct: -2.5 }))).toContain(
            'chg -2.5%'
        );
        expect(formatScanLine(row({ symbol: 'Z', changePct: 0 }))).toContain(
            'chg 0%'
        );
    });

    it('긴 이름은 16자(말줄임표 포함)로 줄인다', () => {
        const line = formatScanLine(
            row({ symbol: 'LONG', name: 'iShares Trust 0-5 Year High Yield' })
        );
        expect(line.startsWith('LONG iShares Trust 0…')).toBe(true);
        expect(line.split(' | ')[0]).toHaveLength('LONG '.length + 16);
    });

    it('열 설명은 한 줄의 열 순서와 같다', () => {
        const columns = SCAN_COLUMNS_NOTE.split(' | ').map(
            c => c.split(' ')[0]
        );
        expect(columns).toEqual([
            'symbol',
            'trend',
            'RSI(14)',
            'sig',
            'vol',
            'chg',
        ]);
    });
});
