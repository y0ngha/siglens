/**
 * 캔들 데모는 손으로 정한 OHLC 몇 개 + 앞쪽 추세 봉이다.
 * 각 항목이 core `detectCandlePatternEntries`로 실제 그 패턴으로 잡히는지는
 * `__tests__/candlesticks.test.ts`가 단언한다 (설명과 그림이 엔진과 어긋나지 않게).
 */
import {
    candle,
    concatBars,
    pathToBars,
    trendBars,
} from '@/views/guide/demos/generators';
import type {
    DemoBar,
    DemoOverlay,
    GuideDemo,
} from '@/views/guide/demos/types';

type Direction = 'up' | 'down';

/** 패턴 앞의 추세 봉. `end`는 마지막 종가로, 방향이 `down`이면 위에서 내려온다. */
function lead(
    direction: Direction,
    count: number,
    end: number,
    seed: number,
    perBar = 1.6
): DemoBar[] {
    const travel = count * perBar;
    return direction === 'down'
        ? trendBars(count, end + travel, end, {
              seed,
              rangePct: 0.012,
              noisePct: 0.002,
          })
        : trendBars(count, end - travel, end, {
              seed,
              rangePct: 0.012,
              noisePct: 0.002,
          });
}

function marker(
    i: number,
    label: string,
    tone: 'bull' | 'bear' | 'neutral',
    position: 'above' | 'below'
): DemoOverlay {
    return { kind: 'marker', i, label, tone, position };
}

/**
 * core는 패턴 앞의 추세(ATR(14) 워밍업 15봉)를 읽어야 패턴을 이름 붙인다. 손으로 정한 봉과
 * 짧은 추세 봉만으로는 그 문맥이 모자라서, 데모 앞에 같은 방향의 추세 봉을 이 개수만큼 덧붙인다.
 * 덧붙인 만큼 마커·강조 구간의 인덱스도 밀리므로 `build`가 함께 옮긴다(데모 정의는 덧붙이기 전 인덱스로 쓴다).
 */
export const DEMO_LEAD_PAD = 15;

/** 첫 봉 앞에 데모 초반 방향을 잇는 추세 봉을 덧붙인다. 마지막 종가가 첫 시가로 이어진다. */
function padLead(bars: readonly DemoBar[]): DemoBar[] {
    const [first] = bars;
    const probe = bars[Math.min(4, bars.length - 1)];
    const falling = probe.close < first.open;
    const travel = DEMO_LEAD_PAD * 1.6;
    return trendBars(
        DEMO_LEAD_PAD,
        falling ? first.open + travel : first.open - travel,
        first.open,
        { seed: 41, rangePct: 0.012, noisePct: 0.002 }
    );
}

/** 테스트가 `padOverride` 길이와 인덱스 이동을 직접 확인한다. */
export function build(
    parts: readonly (readonly DemoBar[])[],
    overlays: readonly DemoOverlay[],
    highlight?: { fromIndex: number; toIndex: number },
    padOverride?: readonly DemoBar[]
): GuideDemo {
    const body = concatBars(...parts);
    const pad = padOverride ?? padLead(body);
    // 밀어내는 폭은 상수가 아니라 실제로 덧붙인 봉 수다 — 길이가 다른 `padOverride`가 와도 마커가 어긋나지 않는다.
    const shift = pad.length;
    return {
        bars: concatBars(pad, body),
        overlays: overlays.map(overlay =>
            overlay.kind === 'marker'
                ? { ...overlay, i: overlay.i + shift }
                : overlay
        ),
        highlight: highlight && {
            fromIndex: highlight.fromIndex + shift,
            toIndex: highlight.toIndex + shift,
        },
    };
}

const bullishEngulfing = (): GuideDemo => {
    const pre = lead('down', 8, 100, 11);
    return build(
        [pre, [candle(100.4, 101, 97.5, 98), candle(97.4, 101.9, 97, 101.6)]],
        [marker(9, 'Bullish engulfing', 'bull', 'below')],
        { fromIndex: 8, toIndex: 9 }
    );
};

const bearishEngulfing = (): GuideDemo => {
    const pre = lead('up', 8, 100, 12);
    return build(
        [pre, [candle(99.6, 102.5, 99, 102), candle(102.6, 103.1, 98.8, 99)]],
        [marker(9, 'Bearish engulfing', 'bear', 'above')],
        { fromIndex: 8, toIndex: 9 }
    );
};

const hammerShootingStar = (): GuideDemo => {
    const down = lead('down', 6, 99, 13);
    const rebound = trendBars(6, 100.5, 111, {
        seed: 14,
        rangePct: 0.012,
        noisePct: 0.002,
    });
    return build(
        [
            down,
            [candle(99.2, 101.6, 94.6, 101.2)],
            rebound,
            [candle(112.6, 117.4, 111.4, 111.6)],
        ],
        [
            marker(6, 'Hammer', 'bull', 'below'),
            marker(13, 'Shooting star', 'bear', 'above'),
        ]
    );
};

const doji = (): GuideDemo =>
    build(
        [
            [
                candle(100, 103, 98.6, 101.4),
                candle(101.6, 104.4, 100.9, 103.2),
                candle(103.2, 106.2, 99.6, 103.3),
                candle(103.2, 104.6, 101.4, 102.2),
                candle(102.4, 102.7, 98, 102.5),
                candle(102.6, 106.4, 100.6, 104.2),
                candle(104.2, 108.6, 104.0, 104.1),
                candle(104.0, 105.2, 101.6, 102.6),
                candle(102.8, 106.0, 99.6, 104.4),
                candle(104.2, 106.6, 101.8, 103.3),
            ],
        ],
        [
            marker(2, 'Doji', 'neutral', 'above'),
            marker(4, 'Dragonfly', 'bull', 'below'),
            marker(6, 'Gravestone', 'bear', 'above'),
            marker(9, 'Spinning top', 'neutral', 'above'),
        ],
        undefined,
        // 잠자리형(4)은 하락 뒤, 비석형(6)은 상승 뒤라야 이름이 붙는다. 데모 초반이 짧게 오르내려
        // 한 방향 추세 봉으로는 둘을 다 못 만족시키므로, 먼저 내려온 뒤 바닥에서 올라오는 모양으로 깐다.
        pathToBars(
            [
                { i: 0, price: 110 },
                { i: 8, price: 106 },
                { i: 10, price: 100.2 },
                { i: DEMO_LEAD_PAD - 1, price: 100 },
            ],
            { seed: 41, rangePct: 0.012, noisePct: 0.002 }
        )
    );

const harami = (): GuideDemo => {
    const pre = lead('down', 5, 104, 15);
    return build(
        [
            pre,
            [
                candle(104.2, 104.6, 99.4, 99.8),
                candle(100.9, 102.9, 100.5, 102.2),
                candle(102.2, 103.1, 100.4, 100.9),
                candle(100.9, 101.2, 98.2, 98.7),
                candle(98.7, 99, 96.9, 97.3),
                candle(97.4, 97.6, 91.6, 92),
                candle(94.2, 96.6, 89.8, 94.3),
            ],
        ],
        [
            marker(6, 'Harami', 'bull', 'below'),
            marker(11, 'Harami cross', 'bull', 'below'),
        ],
        { fromIndex: 5, toIndex: 6 }
    );
};

const marubozu = (): GuideDemo =>
    build(
        [
            [
                candle(100.2, 101.6, 99.4, 100.6),
                candle(100.6, 101.4, 99.7, 100.2),
                candle(101, 106.2, 101, 106.2),
                candle(106.3, 107.4, 105.4, 106.1),
                candle(106.1, 107.1, 105.2, 106.4),
                candle(106.4, 107.2, 105.6, 106.6),
                candle(106.4, 106.4, 101.3, 101.3),
                candle(101, 101.8, 99.6, 100.2),
                candle(100.2, 101.4, 99.4, 100.9),
            ],
        ],
        [
            marker(2, 'Bullish marubozu', 'bull', 'above'),
            marker(6, 'Bearish marubozu', 'bear', 'above'),
        ]
    );

const morningEveningStar = (): GuideDemo => {
    const pre = lead('down', 6, 100.4, 16);
    return build(
        [
            pre,
            [
                candle(100.6, 100.9, 96.3, 96.8),
                candle(95.4, 96.5, 94.4, 95.8),
                candle(96, 101, 95.8, 100.6),
            ],
            trendBars(3, 101.4, 103.6, {
                seed: 17,
                rangePct: 0.012,
                noisePct: 0.002,
            }),
        ],
        [marker(8, 'Morning star', 'bull', 'below')],
        { fromIndex: 6, toIndex: 8 }
    );
};

const piercingDarkCloud = (): GuideDemo => {
    const pre = lead('down', 5, 102, 18, 0.3);
    return build(
        [
            pre,
            [
                candle(102.4, 102.8, 97.2, 97.5),
                candle(95.8, 100.8, 95.4, 100.4),
            ],
            trendBars(3, 101.6, 106, {
                seed: 19,
                rangePct: 0.012,
                noisePct: 0.002,
            }),
            [
                candle(106.2, 111.6, 106, 111.2),
                candle(112.6, 113, 107.6, 108.2),
            ],
        ],
        [
            marker(6, 'Piercing line', 'bull', 'below'),
            marker(11, 'Dark cloud cover', 'bear', 'above'),
        ]
    );
};

const stomach = (): GuideDemo => {
    const pre = lead('down', 8, 102.4, 20);
    return build(
        [
            pre,
            [
                candle(102.4, 102.7, 97.3, 97.6),
                candle(100.4, 104.2, 100.1, 103.8),
            ],
        ],
        [marker(9, 'Above the stomach', 'bull', 'below')],
        { fromIndex: 8, toIndex: 9 }
    );
};

const threeInsideOutside = (): GuideDemo => {
    const pre = lead('down', 8, 104.2, 21);
    return build(
        [
            pre,
            [
                candle(104.4, 104.7, 99.8, 100.2),
                candle(101, 102.9, 100.8, 102.6),
                candle(102.7, 105.6, 102.5, 105.3),
            ],
        ],
        [marker(10, 'Three inside up', 'bull', 'below')],
        { fromIndex: 8, toIndex: 10 }
    );
};

const threeLineStrike = (): GuideDemo => {
    const pre = lead('down', 6, 108.6, 22);
    return build(
        [
            pre,
            [
                candle(108.4, 108.7, 105.2, 105.5),
                candle(105.4, 105.6, 102.4, 102.7),
                candle(102.6, 102.8, 99.6, 99.9),
                candle(99.4, 108.9, 99.2, 108.6),
            ],
        ],
        [marker(9, 'Three-line strike', 'bull', 'below')],
        { fromIndex: 6, toIndex: 9 }
    );
};

const threeMethods = (): GuideDemo => {
    const pre = lead('up', 6, 99.6, 23);
    return build(
        [
            pre,
            [
                candle(100, 106.2, 99.8, 106),
                candle(105.2, 105.9, 102.6, 103.6),
                candle(103.8, 104.6, 101.8, 102.4),
                candle(102.5, 104.2, 101.6, 103.6),
                candle(103.8, 110.4, 103.6, 110.2),
            ],
        ],
        [marker(10, 'Rising three methods', 'bull', 'below')],
        { fromIndex: 6, toIndex: 10 }
    );
};

const threeSoldiersCrows = (): GuideDemo => {
    const pre = lead('down', 8, 100, 24);
    return build(
        [
            pre,
            [
                candle(100.2, 103.3, 99.9, 103),
                candle(101.6, 106.2, 101.4, 105.8),
                candle(104.4, 108.8, 104.2, 108.5),
            ],
        ],
        [marker(10, 'Three white soldiers', 'bull', 'below')],
        { fromIndex: 8, toIndex: 10 }
    );
};

const tweezers = (): GuideDemo => {
    const pre = lead('down', 5, 101, 25, 0.3);
    return build(
        [
            pre,
            [candle(101.2, 101.5, 97, 97.6), candle(97.8, 102.2, 97.04, 101.8)],
            trendBars(3, 103, 108, {
                seed: 26,
                rangePct: 0.012,
                noisePct: 0.002,
            }),
            [
                candle(108.2, 111, 108, 110.5),
                candle(110.8, 111.02, 108.6, 109.6),
            ],
        ],
        [
            marker(6, 'Tweezers bottom', 'bull', 'below'),
            marker(11, 'Tweezers top', 'bear', 'above'),
        ]
    );
};

const abandonedBaby = (): GuideDemo => {
    const pre = lead('down', 7, 104.2, 27);
    return build(
        [
            pre,
            [
                candle(104.4, 104.7, 99.9, 100.2),
                candle(97.6, 98.6, 96.6, 97.55),
                candle(99, 101.9, 98.8, 101.5),
            ],
        ],
        [marker(9, 'Abandoned baby', 'bull', 'below')],
        { fromIndex: 7, toIndex: 9 }
    );
};

const advanceBlockLadderBottom = (): GuideDemo => {
    const pre = lead('up', 6, 100, 28);
    return build(
        [
            pre,
            [
                candle(100.2, 103.4, 100, 103.1),
                candle(102.6, 106.4, 102.4, 104.8),
                candle(104.6, 108.4, 104.2, 105.5),
            ],
        ],
        [marker(8, 'Advance block', 'bear', 'above')],
        { fromIndex: 6, toIndex: 8 }
    );
};

const counterattackBeltHold = (): GuideDemo => {
    const pre = lead('down', 5, 98, 29);
    return build(
        [
            pre,
            [
                candle(99.6, 99.8, 97.7, 98),
                candle(98.4, 104.2, 98.35, 103.2),
                candle(103.3, 104.8, 102.9, 104.3),
                candle(104.1, 104.4, 101, 101.2),
                candle(98, 101.4, 97.8, 101.22),
            ],
        ],
        [
            marker(6, 'Belt hold', 'bull', 'below'),
            marker(9, 'Counterattack', 'bull', 'below'),
        ]
    );
};

const gapContinuation = (): GuideDemo => {
    const pre = lead('up', 6, 100, 30);
    return build(
        [
            pre,
            [
                candle(100.2, 103.2, 100, 103),
                candle(104.5, 107.5, 104.3, 107.2),
                candle(106.5, 106.8, 103.6, 103.8),
            ],
        ],
        [marker(8, 'Upside gap tasuki', 'bull', 'below')],
        { fromIndex: 6, toIndex: 8 }
    );
};

const gapTwoCrowsRabbits = (): GuideDemo => {
    const pre = lead('up', 6, 100, 31);
    return build(
        [
            pre,
            [
                candle(100.2, 104.8, 99.9, 104.5),
                candle(107, 107.4, 105.5, 105.8),
                // 둘째 까마귀의 몸통이 첫째의 몸통을 감싸고(107 위에서 열려 105.8 아래에서 마감), 종가는 양봉의 종가
                // (104.5) 위에 남는다. core의 판정이 이 모양을 요구한다.
                candle(107.6, 107.9, 104.8, 105),
            ],
        ],
        [marker(8, 'Upside gap two crows', 'bear', 'above')],
        { fromIndex: 6, toIndex: 8 }
    );
};

const candleBasics = (): GuideDemo => ({
    bars: concatBars([
        candle(100, 111, 97, 108),
        candle(108, 112, 99, 102),
        candle(103, 112.5, 102.2, 104.2),
    ]),
    overlays: [
        {
            kind: 'line',
            from: { i: -0.42, price: 100 },
            to: { i: -0.12, price: 100 },
            role: 'neutral',
            label: 'Open',
        },
        {
            kind: 'line',
            from: { i: 0.12, price: 108 },
            to: { i: 0.42, price: 108 },
            role: 'neutral',
            label: 'Close',
        },
        {
            kind: 'line',
            from: { i: 0.58, price: 108 },
            to: { i: 0.88, price: 108 },
            role: 'neutral',
            label: 'Open',
        },
        {
            kind: 'line',
            from: { i: 1.12, price: 102 },
            to: { i: 1.42, price: 102 },
            role: 'neutral',
            label: 'Close',
        },
        marker(0, 'High', 'neutral', 'above'),
        marker(0, 'Low', 'neutral', 'below'),
        marker(1, 'High', 'neutral', 'above'),
        marker(1, 'Low', 'neutral', 'below'),
        marker(2, 'Upper wick', 'neutral', 'above'),
        marker(2, 'Lower wick', 'neutral', 'below'),
    ],
});

/** 캔들 패턴 slug → 데모 생성 함수. 값이 아니라 함수라 요청된 항목의 데모만 만든다(`getGuideDemo`). */
export const CANDLESTICK_DEMOS: Record<string, () => GuideDemo> = {
    'abandoned-baby-tri-star': abandonedBaby,
    'advance-block-ladder-bottom': advanceBlockLadderBottom,
    'bearish-engulfing': bearishEngulfing,
    'bullish-engulfing': bullishEngulfing,
    'candle-basics': candleBasics,
    'counterattack-belt-hold': counterattackBeltHold,
    doji,
    'gap-continuation': gapContinuation,
    'gap-two-crows-rabbits': gapTwoCrowsRabbits,
    'hammer-shooting-star': hammerShootingStar,
    harami,
    marubozu,
    'morning-evening-star': morningEveningStar,
    'piercing-dark-cloud': piercingDarkCloud,
    stomach,
    'three-inside-outside': threeInsideOutside,
    'three-line-strike': threeLineStrike,
    'three-methods': threeMethods,
    'three-soldiers-crows': threeSoldiersCrows,
    tweezers,
};
