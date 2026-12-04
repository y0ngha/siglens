import type { DemoOverlay, DemoPane, GuideDemo } from '../demos/types';

/**
 * 시연 차트 라벨(영어 원문) → 카탈로그 키(`views.guide.demoLabel.*`). 시연 데이터(`demos/*.ts`)는 로케일을 모르는
 * 순수 생성기라 라벨을 영어로 적고, 화면에 그리기 직전에 이 표로 로케일 문구를 찾는다. 표에 없는 라벨(MACD,
 * RSI 14, POC, 숫자 눈금처럼 어느 언어에서나 같은 기술 기호)은 원문 그대로 둔다.
 *
 * 키를 변수로 읽으므로 이 네임스페이스는 추출기의 보존 목록(`messages/_meta/manualKeys.json`의 `preserve`)에
 * 올라 있다(I18N.md#I18-18).
 */
export const DEMO_LABEL_KEYS: Readonly<Record<string, string>> = {
    Open: 'open',
    Close: 'close',
    High: 'high',
    Low: 'low',
    'Upper wick': 'upperWick',
    'Lower wick': 'lowerWick',
    Support: 'support',
    Resistance: 'resistance',
    Breakout: 'breakout',
    Breakdown: 'breakdown',
    'Breakout line': 'breakoutLine',
    Retest: 'retest',
    Pullback: 'pullback',
    'Pullback low': 'pullbackLow',
    Bounce: 'bounce',
    'Big drop': 'bigDrop',
    Exit: 'exit',
    Release: 'release',
    'Lower low': 'lowerLow',
    'Higher low': 'higherLow',
    'Low 1': 'low1',
    'Swing low': 'swingLow',
    'Swing high': 'swingHigh',
    'New high': 'newHigh',
    'Near range low': 'nearRangeLow',
    'Prior bar high': 'priorBarHigh',
    Gap: 'gap',
    'Gap up': 'gapUp',
    'Golden cross': 'goldenCross',
    'Cross up': 'crossUp',
    'Bullish divergence': 'bullishDivergence',
    'Back below 70': 'backBelow70',
    'Back below': 'backBelow',
    'Back above MA5': 'backAboveMa5',
    'Above VWAP': 'aboveVwap',
    'Above the stomach': 'aboveTheStomach',
    Upper: 'upper',
    Middle: 'middle',
    Lower: 'lower',
    Cloud: 'cloud',
    Signal: 'signal',
    Trending: 'trending',
    'Mean-reverting': 'meanReverting',
    '52-week high': '52WeekHigh',
    '14-day low': '14DayLow',
    'Order block': 'orderBlock',
    'Wave 1 start': 'wave1Start',
    'Left rim': 'leftRim',
    Rim: 'rim',
    Handle: 'handle',
    'Pole top': 'poleTop',
    'Tight flag': 'tightFlag',
    Doji: 'doji',
    Dragonfly: 'dragonfly',
    Gravestone: 'gravestone',
    Hammer: 'hammer',
    'Shooting star': 'shootingStar',
    'Spinning top': 'spinningTop',
    'Bullish marubozu': 'bullishMarubozu',
    'Bearish marubozu': 'bearishMarubozu',
    'Bullish engulfing': 'bullishEngulfing',
    'Bearish engulfing': 'bearishEngulfing',
    Harami: 'harami',
    'Harami cross': 'haramiCross',
    'Piercing line': 'piercingLine',
    'Dark cloud cover': 'darkCloudCover',
    'Morning star': 'morningStar',
    'Abandoned baby': 'abandonedBaby',
    'Tweezers top': 'tweezersTop',
    'Tweezers bottom': 'tweezersBottom',
    'Three white soldiers': 'threeWhiteSoldiers',
    'Three inside up': 'threeInsideUp',
    'Three-line strike': 'threeLineStrike',
    'Rising three methods': 'risingThreeMethods',
    'Upside gap two crows': 'upsideGapTwoCrows',
    'Upside gap tasuki': 'upsideGapTasuki',
    Counterattack: 'counterattack',
    'Belt hold': 'beltHold',
    'Advance block': 'advanceBlock',
    'RSI > 70': 'rsiAbove70',
    'CCI > 100': 'cciAbove100',
    'CRSI < 10': 'crsiBelow10',
    '%B < 0.95': 'percentBBelow095',
    '%K up through %D': 'kUpThroughD',
    '%R above -80': 'rAboveMinus80',
    '+DI > -DI': 'plusDiAboveMinusDi',
    'Back below 150': 'backBelow150',
    'Bear power': 'bearPower',
    'Bull power': 'bullPower',
    'Bottom 1': 'bottom1',
    'Bottom 2': 'bottom2',
    'Bottom 3': 'bottom3',
    'Top 1': 'top1',
    'Top 2': 'top2',
    'Top 3': 'top3',
    'Buy volume': 'buyVolume',
    'Sell volume (-)': 'sellVolume',
    'Close above': 'closeAbove',
    'EWMA volatility (%)': 'ewmaVolatility',
    'Yang-Zhang volatility (%)': 'yangZhangVolatility',
    'Falling highs': 'fallingHighs',
    'Falling resistance': 'fallingResistance',
    'Rising lows': 'risingLows',
    'Rising support': 'risingSupport',
    'Higher highs': 'higherHighs',
    'Lower lows': 'lowerLows',
    Flag: 'flag',
    Pennant: 'pennant',
    Pole: 'pole',
    Flip: 'flip',
    Head: 'head',
    'L. shoulder': 'leftShoulder',
    'R. shoulder': 'rightShoulder',
    Neckline: 'neckline',
    'Long stop': 'longStop',
    Mid: 'mid',
    Momentum: 'momentum',
    Volume: 'volume',
    'Variance ratio': 'varianceRatio',
    Stochastic: 'stochastic',
    'MFI back above 20': 'mfiBackAbove20',
    'Upper < 0': 'upperBelowZero',
    'Middle < 0': 'middleBelowZero',
    'Lower < 0': 'lowerBelowZero',
    'MACD upper / middle / lower': 'macdUpperMiddleLower',
    Kijun: 'kijun',
    Tenkan: 'tenkan',
};

/** 라벨 하나를 로케일 문구로 바꾸는 함수. 표에 없거나 번역이 없으면 원문을 돌려준다. */
export type DemoLabelTranslator = (label: string) => string;

function localizeOverlay(
    overlay: DemoOverlay,
    translate: DemoLabelTranslator
): DemoOverlay {
    return overlay.label === undefined
        ? overlay
        : { ...overlay, label: translate(overlay.label) };
}

function localizePane(
    pane: DemoPane,
    translate: DemoLabelTranslator
): DemoPane {
    return {
        ...pane,
        label: translate(pane.label),
        ...(pane.lines === undefined
            ? {}
            : {
                  lines: pane.lines.map(line => ({
                      ...line,
                      label: translate(line.label),
                  })),
              }),
        ...(pane.levels === undefined
            ? {}
            : {
                  levels: pane.levels.map(level =>
                      level.label === undefined
                          ? level
                          : { ...level, label: translate(level.label) }
                  ),
              }),
    };
}

/**
 * 시연 차트의 모든 라벨(오버레이·보조 패널 제목·선 범례·눈금 라벨)을 `translate`로 바꾼 사본. 순수 함수다.
 * 봉·값·배치 정보는 그대로라 차트 모양은 같고 글자만 바뀐다. 라벨 폭은 그리는 쪽이 글자 종류(한·중·일 글자는
 * 한 칸)로 다시 재므로(`estimateLabelWidth`) 긴 한국어 라벨도 겹침 회피가 그대로 동작한다.
 */
export function localizeDemoLabels(
    demo: GuideDemo,
    translate: DemoLabelTranslator
): GuideDemo {
    return {
        ...demo,
        ...(demo.overlays === undefined
            ? {}
            : {
                  overlays: demo.overlays.map(overlay =>
                      localizeOverlay(overlay, translate)
                  ),
              }),
        ...(demo.panes === undefined
            ? {}
            : { panes: demo.panes.map(pane => localizePane(pane, translate)) }),
    };
}
