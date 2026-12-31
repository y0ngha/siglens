# Domain

## 개요

분석 도메인 로직의 단일 진실 공급원은 `@y0ngha/siglens-core`다.
이 문서는 core가 제공하는 타입, 계산 규칙, 프롬프트/Skills 계약을 정리한다.
siglens 앱 레포에는 FSD 구조에 따라 UI, Server Action, 데이터 어댑터, 표현 계층 보조 함수만 둔다.

순수 계산 로직은 외부 의존성이 없어야 한다. 데이터 fetch, SDK 호출, 파일 I/O는 siglens 앱의
`entities/`, `features`, `shared` 어댑터나 core의 infrastructure 계층에 둔다.

---

## 공통 타입

```typescript
// @y0ngha/siglens-core public types

export type Timeframe = '1Min' | '5Min' | '15Min' | '1Hour' | '1Day';

export interface TickerBase {
    symbol: string;
    name: string;
    exchange: string;
    exchangeFullName: string;
}

export interface KoreanTickerEntry extends TickerBase {
    koreanName: string;
}

export interface TickerSearchResult extends TickerBase {
    koreanName?: string;
}

export interface Bar {
    time: number;   // Unix timestamp (초)
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
    vwap?: number;  // provider가 제공하는 경우에만 사용
}

export interface VolumeProfileRow {
    price: number;    // bucket 중심가
    volume: number;   // 해당 구간 누적 거래량
}

export interface VolumeProfileResult {
    poc: number;                 // Point of Control 가격
    vah: number;                 // Value Area High
    val: number;                 // Value Area Low
    profile: VolumeProfileRow[]; // 가격대별 거래량 분포 (price 오름차순)
}

export interface IndicatorResult {
    macd: MACDResult[];
    bollinger: BollingerResult[];
    dmi: DMIResult[];
    stochastic: StochasticResult[];
    stochRsi: StochRSIResult[];
    rsi: (number | null)[];
    cci: (number | null)[];
    vwap: (number | null)[];
    ma: Record<number, (number | null)[]>;
    ema: Record<number, (number | null)[]>;
    volumeProfile: VolumeProfileResult | null;
    ichimoku: IchimokuResult[];
    atr: (number | null)[];
    obv: (number | null)[];
    parabolicSar: ParabolicSARResult[];
    williamsR: (number | null)[];
    supertrend: SupertrendResult[];
    mfi: (number | null)[];
    keltnerChannel: KeltnerChannelResult[];
    cmf: (number | null)[];
    donchianChannel: DonchianChannelResult[];
    buySellVolume: BuySellVolumeResult[];
    smc: SMCResult;
    squeezeMomentum: SqueezeMomentumResult[];
}

export interface MACDResult {
    macd: number | null;
    signal: number | null;
    histogram: number | null;
}

export interface BollingerResult {
    upper: number | null;
    middle: number | null;
    lower: number | null;
}

export interface DMIResult {
    diPlus: number | null;
    diMinus: number | null;
    adx: number | null;
}

export interface StochasticResult {
    percentK: number | null;
    percentD: number | null;
}

export interface StochRSIResult {
    k: number | null;
    d: number | null;
}
```

---

## 마켓 상수

```typescript
// @y0ngha/siglens-core market constants

export const DEFAULT_TIMEFRAME: Timeframe = '1Day';

// 유효한 타임프레임 전체 목록 — URL 파라미터 검증 등 모든 검증은 이 상수를 기준으로 한다.
export const TIMEFRAMES: readonly Timeframe[] = ['1Min', '5Min', '15Min', '1Hour', '1Day'];

// URL 쿼리 파라미터 등 외부 입력에서 Timeframe을 검증할 때 사용한다.
export function isValidTimeframe(value: string | undefined | null): value is Timeframe;
```

`isValidTimeframe`은 `TIMEFRAMES` 배열을 유일한 진실 공급원으로 삼는다.
호출 측에서 유효 타임프레임을 하드코딩하지 않는다.

---

## 인디케이터 상수

```typescript
// @y0ngha/siglens-core indicator constants

export const RSI_DEFAULT_PERIOD = 14;
export const RSI_OVERBOUGHT_LEVEL = 70;
export const RSI_OVERSOLD_LEVEL = 30;

export const MACD_FAST_PERIOD = 12;
export const MACD_SLOW_PERIOD = 26;
export const MACD_SIGNAL_PERIOD = 9;

export const BOLLINGER_DEFAULT_PERIOD = 20;
export const BOLLINGER_DEFAULT_STD_DEV = 2;

export const DMI_DEFAULT_PERIOD = 14;

export const STOCHASTIC_K_PERIOD = 14;
export const STOCHASTIC_D_PERIOD = 3;
export const STOCHASTIC_SMOOTHING = 3;
export const STOCHASTIC_OVERBOUGHT_LEVEL = 80;
export const STOCHASTIC_OVERSOLD_LEVEL = 20;

export const STOCH_RSI_RSI_PERIOD = 14;
export const STOCH_RSI_STOCH_PERIOD = 14;
export const STOCH_RSI_K_PERIOD = 3;
export const STOCH_RSI_D_PERIOD = 3;
export const STOCH_RSI_OVERBOUGHT_LEVEL = 0.8;
export const STOCH_RSI_OVERSOLD_LEVEL = 0.2;

export const CCI_DEFAULT_PERIOD = 20;
export const CCI_NORMALIZATION_CONSTANT = 0.015;
export const CCI_OVERBOUGHT_LEVEL = 100;
export const CCI_OVERSOLD_LEVEL = -100;
export const CCI_ZERO_LEVEL = 0;

export const MA_DEFAULT_PERIODS = [5, 20, 60, 120, 200] as const;
export const EMA_DEFAULT_PERIODS = [9, 20, 21, 60] as const;

export const EMA_SUPPORT_RESISTANCE_SHORT_INDEX = 1; // 20기간 EMA
export const EMA_SUPPORT_RESISTANCE_LONG_INDEX = 3;  // 60기간 EMA

export const VP_DEFAULT_ROW_SIZE = 24;
export const VP_VALUE_AREA_PERCENTAGE = 0.7;
export const VP_MIN_BARS = 30;

export const SQUEEZE_MOMENTUM_BB_LENGTH = 20;
export const SQUEEZE_MOMENTUM_KC_LENGTH = 20;
export const SQUEEZE_MOMENTUM_KC_MULT = 1.5;

export const SMC_SWING_PERIOD = 5;
export const SMC_EQUAL_LEVEL_ATR_MULTIPLIER = 0.5;
export const SMC_ATR_PERIOD = 14;
export const SMC_PREMIUM_RATIO = 0.75;
export const SMC_DISCOUNT_RATIO = 0.25;
```

---

## 인디케이터 계산 명세

### RSI (Relative Strength Index)

```
기본 기간: 14
계산 방식: Wilder's Smoothing Method (EMA 방식)

알고리즘:
1. 전일 대비 변화량 계산 (diff = close[i] - close[i-1])
2. 상승분(gain)과 하락분(loss) 분리
3. 초기 avgGain, avgLoss = 첫 period개의 단순 평균
4. 이후: avgGain = (avgGain * (period - 1) + gain) / period (Wilder)
5. RS = avgGain / avgLoss
6. RSI = 100 - (100 / (1 + RS))

경계값:
- avgLoss === 0 이면 RSI = 100
- 초기 period개 미만 구간 = null
```

### MACD (Moving Average Convergence Divergence)

```
기본 설정: fastPeriod=12, slowPeriod=26, signalPeriod=9
계산 방식: EMA

알고리즘:
1. fastEMA = EMA(close, 12)
2. slowEMA = EMA(close, 26)
3. macdLine = fastEMA - slowEMA
4. signalLine = EMA(macdLine, 9)
5. histogram = macdLine - signalLine

초기 slowPeriod + signalPeriod - 2개 구간 = null
```

### Bollinger Bands

```
기본 설정: period=20, stdDev=2

알고리즘:
1. middle = SMA(close, 20)
2. std = 표준편차(close, 20)
3. upper = middle + (stdDev * std)
4. lower = middle - (stdDev * std)

초기 period - 1개 구간 = null
```

### DMI (Directional Movement Index)

```
기본 설정: period=14

알고리즘:
1. TR = max(high - low, |high - prevClose|, |low - prevClose|)
2. +DM = high - prevHigh (if > 0 and > prevLow - low, else 0)
3. -DM = prevLow - low (if > 0 and > high - prevHigh, else 0)
4. Wilder Smoothing 적용 (period=14)
5. +DI = 100 * (+DM14 / ATR14)
6. -DI = 100 * (-DM14 / ATR14)
7. DX = 100 * |+DI - -DI| / (+DI + -DI)
8. ADX = Wilder Smoothing(DX, period=14)

초기 period * 2 - 1개 구간 = null
```

### Stochastic Oscillator

```
기본 설정: kPeriod=14, dPeriod=3, smoothing=3

알고리즘 (Slow Stochastic):
1. Fast %K = (close - lowest_low_N) / (highest_high_N - lowest_low_N) * 100
   (N = kPeriod = 14)
2. Slow %K = SMA(Fast %K, smoothing=3)
3. %D = SMA(Slow %K, dPeriod=3)

범위: 0 ~ 100
과매수: 80 이상, 과매도: 20 이하
초기 kPeriod + smoothing - 2개 구간의 %K = null
초기 kPeriod + smoothing + dPeriod - 3개 구간의 %D = null
```

### Stochastic RSI

```
기본 설정: rsiPeriod=14, stochPeriod=14, kSmoothing=3, dPeriod=3

알고리즘:
1. RSI = calculateRSI(closes, rsiPeriod=14)
2. Stochastic RSI = (현재 RSI - stochPeriod 기간 RSI 최저값) / (RSI 최고값 - RSI 최저값)
3. %K = SMA(Stochastic RSI, kSmoothing=3)
4. %D = SMA(%K, dPeriod=3)

범위: 0.0 ~ 1.0 (100을 곱하지 않음)
과매수: 0.8 이상, 과매도: 0.2 이하
RSI range가 0이면 Stochastic RSI = 0
초기 rsiPeriod + stochPeriod - 1 + kSmoothing - 1개 구간의 K = null
초기 위 + dPeriod - 1개 구간의 D = null

StochRSIResult: { k: number | null; d: number | null }
```

### CCI (Commodity Channel Index)

```
기본 설정: period=20
표준화 상수: 0.015

알고리즘:
1. TP (Typical Price) = (고가 + 저가 + 종가) / 3
2. SMA(TP, period) = period개 TP의 단순이동평균
3. Mean Deviation = 평균(|TP - SMA(TP)|)
4. CCI = (TP - SMA(TP, period)) / (0.015 × Mean Deviation)

경계값:
- Mean Deviation === 0 이면 CCI = 0
- 초기 period - 1개 구간 = null
- 비한정형 오실레이터 (범위 제한 없음, 일반적으로 ±300 이내)

시그널:
- +100 이상: 과매수 / 강한 상승 추세
- -100 이하: 과매도 / 강한 하락 추세
- 0선 돌파: 추세 전환 초기 신호

반환 타입: (number | null)[]
```

### Ichimoku Cloud (일목균형표)

```
기본 설정: conversionPeriod=9, basePeriod=26, spanBPeriod=52, displacement=26

구성 요소:
- 전환선 (Tenkan-sen): N기간(9) 최고가+최저가 / 2
- 기준선 (Kijun-sen): N기간(26) 최고가+최저가 / 2
- 선행스팬A (Senkou Span A): (전환선 + 기준선) / 2, 26봉 선행 표시
- 선행스팬B (Senkou Span B): 52기간 최고가+최저가 / 2, 26봉 선행 표시
- 후행스팬 (Chikou Span): 현재 종가, 26봉 후행 표시

알고리즘:
- periodMidpoint(bars, endIndex, period) = 해당 기간 (최고가+최저가) / 2
- tenkan[i] = periodMidpoint(bars, i, 9)
- kijun[i] = periodMidpoint(bars, i, 26)
- senkouA[i] = (tenkan[i-26] + kijun[i-26]) / 2  (소스 인덱스 i-26)
- senkouB[i] = periodMidpoint(bars, i-26, 52)  (소스 인덱스 i-26)
- chikou[i] = bars[i+26].close

null 조건:
- tenkan: i < 8 (conversionPeriod - 1)
- kijun: i < 25 (basePeriod - 1)
- senkouA: i < 51 (displacement + basePeriod - 1)
- senkouB: i < 77 (displacement + spanBPeriod - 1)
- chikou: i > bars.length - displacement - 1

배열 크기: bars.length (기존 지표와 동일)

반환 타입: IchimokuResult[]

IchimokuResult: {
  tenkan: number | null;
  kijun: number | null;
  senkouA: number | null;
  senkouB: number | null;
  chikou: number | null;
}

calculateIchimokuFutureCloud 함수:
  목적: 현재 시점 이후 displacement개 미래 포인트의 선행스팬A/B 값을 계산
        (차트에서 구름대를 displacement봉 앞에 투영하기 위해 사용)
  시그니처: calculateIchimokuFutureCloud(
    bars: Bar[],
    conversionPeriod = 9,
    basePeriod = 26,
    spanBPeriod = 52,
    displacement = 26
  ): IchimokuFuturePoint[]

  반환 타입: IchimokuFuturePoint[]
  IchimokuFuturePoint: {
    senkouA: number | null;
    senkouB: number | null;
  }

  배열 크기: bars가 빈 배열인 경우 빈 배열을 반환. 그 외에는 항상 displacement (기본값 26) 길이의 배열
  계산 방식: bars의 마지막 displacement 구간(bars.length - displacement ~ bars.length - 1)에서
             각 sourceIndex에 대해 senkouA / senkouB 계산

렌더링 규칙:
- SenkouA/B는 반드시 displacement(26)봉 미래로 투영하여 표시
- 구름대(SenkouA~SenkouB 사이)는 bullish(SenkouA > SenkouB)와 bearish(SenkouA < SenkouB)를 구분하여 색상 표시
```

### Volume Profile

```
기본 설정: rowSize=24, valueAreaPercentage=0.7, minBars=30

반환 타입: VolumeProfileResult | null
- bars 수가 VP_MIN_BARS(30) 미만이면 null 반환

알고리즘:
1. bars 전체에서 high 최댓값, low 최솟값으로 가격 범위 산출
2. 가격 범위를 rowSize(기본 24)개 bucket으로 균등 분할
3. 각 bar에 대해: bar의 high~low 범위에 걸치는 bucket들에 volume을 비례 배분
4. POC = 거래량 최대 bucket의 중심가
5. Value Area = POC bucket부터 좌우로 확장하며 전체 거래량의 70% 도달 시 VAH/VAL 결정
6. profile은 price 오름차순 정렬로 반환

주의사항:
- 변수명 window 사용 금지 → priceRange 등으로 대체 (브라우저 글로벌 쉐도잉)
- priceRange === 0이면 null 반환
```

### VWAP (Volume Weighted Average Price)

```
계산 방식: 일 단위 누적 (장 시작부터 현재까지)

알고리즘:
1. typicalPrice = (high + low + close) / 3
2. cumulativeTPV += typicalPrice * volume
3. cumulativeVolume += volume
4. vwap = cumulativeTPV / cumulativeVolume

주의: 봉 데이터에 날짜 변경 시 누적값 초기화
```

### EMA (Exponential Moving Average)

```
기본 기간: [9, 20, 21, 60]  ← EMA_DEFAULT_PERIODS (전체 상수)

타임프레임별 실제 사용 기간:
- 1Min       → [9, 21]   (EMA_DEFAULT_PERIODS에서 9, 21만 선택)
- 5Min~1Day  → [20, 60]  (EMA_DEFAULT_PERIODS에서 20, 60만 선택)

EMA_DEFAULT_PERIODS는 모든 타임프레임에서 사용 가능한 기간의 합집합이다.
구현체는 EMA_DEFAULT_PERIODS 전체를 계산하지 않고,
타임프레임별 인디케이터 설정표에 따라 해당 기간만 필터링하여 계산한다.

알고리즘:
1. 첫 번째 값 = 초기 period개의 SMA
2. multiplier = 2 / (period + 1)
3. EMA = close * multiplier + prevEMA * (1 - multiplier)

초기 period - 1개 구간 = null
```

### MA (Simple Moving Average)

```
기본 기간: [5, 20, 60, 120, 200]

알고리즘:
1. MA = 최근 period개 close의 단순 평균

초기 period - 1개 구간 = null
```

### ATR (Average True Range)

```
기본 기간: 14

알고리즘:
1. TR(i) = max(High - Low, |High - PrevClose|, |Low - PrevClose|)
2. 초기 ATR = 첫 period개 TR의 SMA
3. 이후 Wilder 평활: ATR(i) = (ATR(i-1) × (period-1) + TR(i)) / period

초기 period개 구간 = null
```

### OBV (On-Balance Volume)

```
기간: 없음 (누적 지표)

알고리즘:
1. OBV(0) = 0  (TradingView 등 표준 관례 — 첫 봉은 이전 종가가 없어 방향 판정 불가)
2. Close > PrevClose: OBV += Volume
3. Close < PrevClose: OBV -= Volume
4. Close = PrevClose: OBV 유지

null 없음 (첫 봉부터 값 존재 — 첫 봉은 0)
```

### Parabolic SAR (Stop and Reverse)

```
기본 파라미터: afStart=0.02, afIncrement=0.02, afMax=0.20

알고리즘 (상태 기반):
1. 초기: bars[1].close >= bars[0].close이면 상승 추세, 그렇지 않으면 하락 추세로 시작. 상승 추세: SAR = bars[0].low, EP = bars[1].high. 하락 추세: SAR = bars[0].high, EP = bars[1].low
2. SAR(i+1) = SAR(i) + AF × (EP - SAR(i))
3. 반전 조건: 상승 추세에서 Low < SAR → 하락 전환, 하락 추세에서 High > SAR → 상승 전환
4. 새 EP 갱신 시 AF += afIncrement (최대 afMax)

반환 타입: ParabolicSARResult { sar, trend: 'up' | 'down' | null }
첫 번째 봉 = null
```

### Williams %R

```
기본 기간: 14

알고리즘:
1. %R = (HH - Close) / (HH - LL) × (-100)
2. HH = period 구간 최고 High, LL = period 구간 최저 Low
3. HH = LL이면 -50 반환

범위: 0 ~ -100
초기 period - 1개 구간 = null
```

### Supertrend

```
기본 파라미터: atrPeriod=10, multiplier=3.0

알고리즘:
1. HL2 = (High + Low) / 2
2. BasicUpperBand = HL2 + multiplier × ATR
3. BasicLowerBand = HL2 - multiplier × ATR
4. FinalUpperBand/FinalLowerBand: 이전 밴드와 비교하여 조정
5. trend = 'up'이면 supertrend = FinalLowerBand, 'down'이면 FinalUpperBand

의존성: calculateATR
반환 타입: SupertrendResult { supertrend, trend: 'up' | 'down' | null }
초기 atrPeriod개 구간 = null
```

### MFI (Money Flow Index)

```
기본 기간: 14

알고리즘:
1. TP = (High + Low + Close) / 3
2. RawMF = TP × Volume
3. TP > 이전 TP: Positive MF, TP < 이전 TP: Negative MF
4. MFR = Σ PositiveMF(period) / Σ NegativeMF(period)
5. MFI = 100 - 100 / (1 + MFR)

범위: 0 ~ 100
초기 period개 구간 = null
```

### Keltner Channel

```
기본 파라미터: emaPeriod=20, atrPeriod=10, multiplier=2.0

알고리즘:
1. Middle = EMA(Close, emaPeriod)
2. Upper = Middle + multiplier × ATR(atrPeriod)
3. Lower = Middle - multiplier × ATR(atrPeriod)

의존성: computeEMAValues, calculateATR
반환 타입: KeltnerChannelResult { upper, middle, lower }
초기 max(emaPeriod, atrPeriod) - 1개 구간 = null
```

### CMF (Chaikin Money Flow)

```
기본 기간: 21

알고리즘:
1. CLV = ((Close - Low) - (High - Close)) / (High - Low)
2. High = Low이면 CLV = 0
3. CMF = Σ(CLV × Volume, period) / Σ(Volume, period)

범위: -1 ~ +1
초기 period - 1개 구간 = null
```

### Donchian Channel

```
기본 기간: 20

알고리즘:
1. Upper = max(High, period)
2. Lower = min(Low, period)
3. Middle = (Upper + Lower) / 2

반환 타입: DonchianChannelResult { upper, middle, lower }
초기 period - 1개 구간 = null
```

### Buy/Sell Volume

```
출처: TradingView PineScript "BS" 인디케이터 기반

알고리즘:
1. range = high - low
2. if range === 0: { buyVolume: 0, sellVolume: 0 }
3. else: { buyVolume: volume × (close - low) / range, sellVolume: volume × (high - close) / range }

반환 타입: BuySellVolumeResult { buyVolume, sellVolume }
초기 null 없음 (모든 봉에 값 반환)
```

### SMC (Smart Money Concepts)

```
참고: ICT (Inner Circle Trader) / Smart Money Concepts 방법론
원본 TradingView 인디케이터: "Smart Money Concepts [LuxAlgo]" by LuxAlgo
독립적인 TypeScript 재구현 — PineScript 소스 코드의 직접 포팅 아님

파라미터: swingPeriod=5, atrPeriod=14, equalLevelAtrMult=0.5,
          premiumRatio=0.75, discountRatio=0.25

반환 타입: SMCResult (단일 객체, 배열 아님)

구성 요소 및 알고리즘:

1. Swing Points (스윙 고점/저점)
   - 인덱스 i가 스윙 고점: bars[i-period..i+period] 범위에서 high 최댓값
   - 인덱스 i가 스윙 저점: bars[i-period..i+period] 범위에서 low 최솟값
   - 양 끝에서 period개 봉은 미확정 → 제외
   - 결과: swingHighs[], swingLows[] (각각 { index, price, type })

2. Fair Value Gap (공정가치 갭, FVG)
   - 상승 FVG (bar i): bars[i].low > bars[i-2].high
     → 갭 구간: [bars[i-2].high, bars[i].low]
   - 하락 FVG (bar i): bars[i].high < bars[i-2].low
     → 갭 구간: [bars[i].high, bars[i-2].low]
   - 완화(mitigation): 이후 봉이 갭 구간을 재진입하면 isMitigated=true
   - 결과: fairValueGaps[] (각각 { index, high, low, type, isMitigated })

3. Structure Breaks (구조 이탈: BOS / CHoCH)
   상태머신 방식으로 스윙 레벨 돌파를 추적:
   - BOS (Break of Structure): 현재 추세 방향의 스윙 레벨 돌파 (추세 지속)
   - CHoCH (Change of Character): 현재 추세 반대 방향 스윙 레벨 돌파 (추세 전환 가능)
   - 판단 기준: close 가격이 활성 스윙 레벨을 돌파하면 기록
   - 결과: structureBreaks[] (각각 { index, price, type, breakType })

4. Order Blocks (주문 블록)
   - 각 구조 이탈(structureBreak)에 대해:
     - 상승 이탈: 이탈 직전 마지막 하락 봉 (close < open)
     - 하락 이탈: 이탈 직전 마지막 상승 봉 (close > open)
   - 완화(mitigation):
     - 상승 OB: 이후 봉의 low가 OB.low 하회
     - 하락 OB: 이후 봉의 high가 OB.high 상회
   - 결과: orderBlocks[] (각각 { startIndex, high, low, type, isMitigated })

5. Equal Highs / Equal Lows (EQH / EQL)
   - 두 스윙 고점의 가격 차이 ≤ ATR × equalLevelAtrMult(0.5) → Equal High
   - 두 스윙 저점의 가격 차이 ≤ ATR × equalLevelAtrMult(0.5) → Equal Low
   - 가격: 두 피벗의 중간값
   - 결과: equalHighs[], equalLows[] (각각 { price, firstIndex, secondIndex, type })

6. Premium / Equilibrium / Discount Zones
   - 최근 구조 이탈(BOS/CHoCH)을 앵커로 range 를 산출 (resolveZoneRange)
     a. Bullish break 이후:
        - top    = max(이탈 가격, 이탈 시점 이후 형성된 swing high 가격들)
        - bottom = min(이탈 시점 이후 형성된 swing low 가격들)
                   (post-break low 가 없으면 이탈 이전 swing low 로 fallback)
     b. Bearish break 이후:
        - top    = max(이탈 시점 이후 형성된 swing high 가격들)
                   (post-break high 가 없으면 이탈 이전 swing high 로 fallback)
        - bottom = min(이탈 가격, 이탈 시점 이후 형성된 swing low 가격들)
     c. 구조 이탈 미발생:
        - top    = max(전체 swingHighs 가격)
        - bottom = min(전체 swingLows 가격)
   - range = top − bottom
   - Premium zone:     [top, bottom + 0.75 × range]               (상단 25%)
   - Equilibrium zone: [bottom + 0.75 × range, bottom + 0.25 × range]  (중간 50%)
   - Discount zone:    [bottom + 0.25 × range, bottom]            (하단 25%)
   - range ≤ 0 이거나 앵커 해석 실패 시 세 zone 모두 null
   - 결과: premiumZone, equilibriumZone, discountZone (각각 { high, low, type } | null)

의존성: calculateATR (swingPeriod × 2 + 1 미만 봉은 빈 결과 반환)
```

### Squeeze Momentum Indicator

```
원작자: LazyBear (PineScript "Squeeze Momentum Indicator [LazyBear]")
출처: https://kr.tradingview.com/script/nqQ1DT5a-Squeeze-Momentum-Indicator-LazyBear/
독립적인 TypeScript 재구현 — PineScript 소스 코드의 직접 포팅 아님

파라미터: bbLength=20, kcLength=20, kcMult=1.5
          (주의: BB 표준편차에도 kcMult=1.5 적용 — 원본 스크립트 동일)

반환 타입: SqueezeMomentumResult[]

알고리즘:

1. Bollinger Bands
   basis = SMA(close, bbLength=20)
   dev   = kcMult(1.5) × stdDev(close, bbLength)
   upperBB = basis + dev
   lowerBB = basis - dev

2. Keltner Channel
   ma      = SMA(close, kcLength=20)
   rangema = SMA(trueRange, kcLength)
   upperKC = ma + rangema × kcMult(1.5)
   lowerKC = ma - rangema × kcMult(1.5)

3. Squeeze 상태 (세 상태는 상호 배타적)
   sqzOn  = lowerBB > lowerKC AND upperBB < upperKC  (BB가 KC 안에 압축)
   sqzOff = lowerBB < lowerKC AND upperBB > upperKC  (BB가 KC 밖으로 팽창)
   noSqz  = NOT sqzOn AND NOT sqzOff                 (전환 중간 상태)

4. 모멘텀 값 (momentum)
   delta[i] = close[i] - avg(avg(highest(high, kcLength), lowest(low, kcLength)), SMA(close, kcLength))
   momentum = linreg(delta_window[i-kcLength+1 .. i], kcLength)

   momentum > 0: 상승 모멘텀, momentum < 0: 하락 모멘텀
   momentum 부호 전환: 모멘텀 방향 반전 신호

5. increasing
   momentum > prevMomentum: true (모멘텀 강화)
   momentum < prevMomentum: false (모멘텀 약화)
   첫 번째 유효 momentum: null

초기 max(bbLength, kcLength) - 1개 구간 = null
```

### calculateIndicators 통합 함수

```typescript
// @y0ngha/siglens-core indicator exports

function calculateIndicators(bars: Bar[]): IndicatorResult {
    // MA_DEFAULT_PERIODS, EMA_DEFAULT_PERIODS 상수를 사용해
    // 각 기간별로 계산 후 Record<number, (number | null)[]> 형태로 반환
    // volumeProfile: calculateVolumeProfile(bars) — bars < VP_MIN_BARS면 null
    // smc: calculateSmc(bars) — 단일 SMCResult 객체 (배열 아님)
    // squeezeMomentum: calculateSqueezeMomentum(bars) — SqueezeMomentumResult[]
}
```

---

## 핵심 레벨 검증 명세

### 위치

`@y0ngha/siglens-core`의 key-level 검증 로직 — 순수 함수로 구현, 외부 의존성 없음.

```typescript
validateKeyLevels(keyLevels: KeyLevels): KeyLevels
```

- `price <= 0` 이거나 `reason`이 빈 문자열인 지지/저항 항목을 제거
- `poc`가 유효하지 않으면 `undefined`로 변환
- 순수 함수 — 사이드 이펙트 없음

---

## 캔들 패턴 감지 명세

### 위치

`@y0ngha/siglens-core`의 candle analysis 로직 — 순수 함수로 구현, 외부 의존성 없음.

### 단봉 패턴 (CandlePattern)

```typescript
type CandlePattern =
    // Doji 계열
    | 'flat'              // 시고저종 동일
    | 'gravestone_doji'   // 위꼬리만 긴 도지
    | 'dragonfly_doji'    // 아래꼬리만 긴 도지
    | 'doji'              // 일반 도지
    // Marubozu 계열
    | 'bullish_marubozu'  // 상승 마루보주 (몸통 90% 이상)
    | 'bearish_marubozu'  // 하락 마루보주
    // 반전 패턴
    | 'shooting_star'     // 유성형 (위꼬리 긴 하락 전환)
    | 'inverted_hammer'   // 역망치 (위꼬리 긴 상승 전환)
    | 'hammer'            // 망치형 (아래꼬리 긴 상승 전환)
    | 'hanging_man'       // 교수형 (아래꼬리 긴 하락 전환)
    | 'bullish_belt_hold' // 상승 벨트홀드
    | 'bearish_belt_hold' // 하락 벨트홀드
    // 기본 형태
    | 'spinning_top'      // 팽이형 (몸통 작고 꼬리 양쪽)
    | 'bullish'           // 일반 양봉
    | 'bearish';          // 일반 음봉
```

### 다봉 패턴 (MultiCandlePattern)

```typescript
type MultiCandlePattern =
    // 상승 반전 (16종)
    | 'bullish_engulfing'        // 상승 장악형
    | 'bullish_harami'           // 상승 잉태형
    | 'bullish_harami_cross'     // 상승 십자 잉태형
    | 'piercing_line'            // 관통형
    | 'bullish_counterattack_line' // 상승 반격선
    | 'morning_star'             // 샛별형
    | 'morning_doji_star'        // 도지 샛별형
    | 'bullish_abandoned_baby'   // 상승 버려진 아기
    | 'three_white_soldiers'     // 적삼병
    | 'three_inside_up'          // 상승 삼내형
    | 'three_outside_up'         // 상승 삼외형
    | 'bullish_triple_star'      // 상승 삼성형
    | 'ladder_bottom'            // 사다리바닥
    | 'tweezers_bottom'          // 족집게 바닥
    | 'downside_gap_two_rabbits' // 하락갭 투래빗
    | 'above_the_stomach'        // 어보브 더 스토막
    // 하락 반전 (16종)
    | 'bearish_engulfing'        // 하락 장악형
    | 'bearish_harami'           // 하락 잉태형
    | 'bearish_harami_cross'     // 하락 십자 잉태형
    | 'dark_cloud_cover'         // 먹구름형
    | 'bearish_counterattack_line' // 하락 반격선
    | 'evening_star'             // 석별형
    | 'evening_doji_star'        // 도지 석별형
    | 'bearish_abandoned_baby'   // 하락 버려진 아기
    | 'three_black_crows'        // 흑삼병
    | 'three_inside_down'        // 하락 삼내형
    | 'three_outside_down'       // 하락 삼외형
    | 'bearish_triple_star'      // 하락 삼성형
    | 'advance_block'            // 전진 저지형
    | 'tweezers_top'             // 족집게 천장
    | 'upside_gap_two_crows'     // 상승갭 까마귀 2마리
    | 'below_the_stomach'        // 빌로우 더 스토막
    // 지속 패턴 (8종)
    | 'upside_gap_tasuki'        // 상승갭 타스키
    | 'downside_gap_tasuki'      // 하락갭 타스키
    | 'on_neck'                  // 온넥
    | 'in_neck'                  // 인넥
    | 'rising_three_methods'     // 상승 삼법형
    | 'falling_three_methods'    // 하락 삼법형
    | 'bullish_three_line_strike' // 상승 삼선 타격형
    | 'bearish_three_line_strike'; // 하락 삼선 타격형
```

> **삼선 타격형 방향 주의**: `bullish_three_line_strike`/`bearish_three_line_strike`는 이름이 아니라
> **실측 방향**으로 트렌드가 매핑된다 — Bulkowski(*Encyclopedia of Candlestick Charts*) 실측 결과
> "bullish" 삼선 타격형이 65%는 하락 반전으로, "bearish" 삼선 타격형이 84%는 상승 반전으로 작동해
> core `getMultiPatternTrend`는 `bullish_three_line_strike` → `'bearish'`, `bearish_three_line_strike`
> → `'bullish'`로 반환한다. 이름은 차티스트가 검색하는 전통 명칭을 유지하고, trend는 실측 결과를 따른다.

### 감지 함수

```typescript
// 단봉: 현재 봉 1개로 판별
detectCandlePattern(bar: Bar): CandlePattern

// 다봉: 최근 2~3봉으로 판별 (감지 안 되면 null)
detectMultiCandlePattern(bars: Bar[]): MultiCandlePattern | null
```

### 다봉 > 단봉 우선순위

동일 봉에서 다봉 패턴과 단봉 패턴이 동시에 감지될 경우, 다봉 패턴이 우선한다.
다봉 패턴에 관여한 봉들의 단봉 패턴은 억제한다.

```
예: 봉 A, B, C에서 morning_star(다봉) 감지
  → 봉 A, B, C의 단봉 패턴(doji, hammer 등)은 표시하지 않음
```

### 감지 기준 상수

```
DOJI_BODY_RATIO = 0.1       — 몸통이 전체의 10% 이하이면 도지
DOJI_TAIL_RATIO = 0.1       — 꼬리 최소 비율
LONG_SHADOW_RATIO = 2       — 긴 꼬리 판정 배율
SHORT_SHADOW_RATIO = 1      — 짧은 꼬리 판정 배율
MARUBOZU_BODY_RATIO = 0.9   — 몸통이 90% 이상이면 마루보주
SPINNING_TOP_BODY_RATIO = 0.4 — 몸통 40% 이하이면 팽이
LONG_DAY_BODY_RATIO = 0.6   — 몸통 60% 이상이면 장대봉
BELT_HOLD_TAIL_RATIO = 0.1  — 벨트홀드 꼬리 허용 비율
NEAR_PRICE_TOLERANCE = 0.002 — 가격 근접 판정 허용오차 (0.2%)
IN_NECK_RATIO = 0.05        — 인넥 허용 비율
```

---

## 대규모 패턴 감지 (Skills 기반)

헤드앤숄더, 이중천장 등 대규모 차트 패턴은 알고리즘이 아닌 **AI + Skills 파일** 기반으로 수행한다.
`type: pattern`인 skill 파일이 활성화되면 AI가 해당 패턴 기준에 따라 직접 감지한다.
별도의 도메인 감지 함수는 존재하지 않는다.

### 현재 등록된 패턴 Skills

| skill 파일 | 패턴 | 신뢰도 |
|---|---|---|
| `patterns/head-and-shoulders.md` | head_and_shoulders (하락 반전) | 0.8 |
| `patterns/inverse-head-and-shoulders.md` | inverse_head_and_shoulders (상승 반전) | 0.8 |
| `patterns/double-top.md` | double_top (하락 반전) | 0.75 |
| `patterns/double-bottom.md` | double_bottom (상승 반전) | 0.75 |
| `patterns/ascending-wedge.md` | ascending_wedge (하락 반전) | 0.7 |
| `patterns/descending-wedge.md` | descending_wedge (상승 반전) | 0.7 |
| `patterns/rounding-top.md` | rounding_top (하락 반전) | 0.7 |
| `patterns/high-tight-flag.md` | high_tight_flag (상승 지속) | 0.7 |
| `patterns/ascending-channel.md` | ascending_channel (중립 — 이탈 방향에 따름) | 0.5 |
| `patterns/descending-channel.md` | descending_channel (중립 — 이탈 방향에 따름) | 0.5 |
| `patterns/broadening-formation.md` | broadening_formation (중립 — 이탈 방향에 따름) | 0.6 |

---

## 인디케이터 신호 가이드 (Skills 기반)

인디케이터의 신호 해석 기준은 **AI + Skills 파일** 기반으로 수행한다.
`type: indicator_guide`인 skill 파일이 활성화되면 AI가 해당 가이드에 따라 인디케이터 수치를 해석한다.

> **참고**: `indicators` 필드에 명시된 인디케이터가 `IndicatorResult`에서 계산되어 전달되는 경우, AI는 정확한 수치를 기반으로 해석한다.
> 계산되지 않는 인디케이터의 경우, AI는 raw bar 데이터(OHLCV)에서 근사 분석을 수행할 수 있다.

### 현재 등록된 인디케이터 신호 가이드 Skills

| skill 파일 | 인디케이터 | 용도 | 신뢰도 |
|---|---|---|---|
| `indicators/rsi.md` | RSI(14) | 과매수/과매도, 다이버전스 | 0.9 |
| `indicators/macd.md` | MACD(12,26,9) | 크로스오버, 히스토그램, 다이버전스 | 0.9 |
| `indicators/bollinger-bands.md` | Bollinger Bands(20,2) | 스퀴즈, 밴드워크, 평균회귀 | 0.85 |
| `indicators/adx.md` | ADX(14) | 추세 강도 측정, 시장 국면 | 0.85 |
| `indicators/dmi.md` | DMI(14) | +DI/-DI 크로스, 추세 방향 | 0.85 |
| `indicators/stochastic.md` | Stochastic(14,3,3) | 과매수/과매도, 크로스오버 | 0.85 |
| `indicators/stochastic-rsi.md` | StochRSI(14,14,3,3) | RSI 기반 모멘텀 극값 | 0.8 |
| `indicators/cci.md` | CCI(20) | 과매수/과매도, 추세 | 0.8 |
| `indicators/ema.md` | EMA | 추세 방향, 동적 지지/저항 | 0.85 |
| `indicators/ma.md` | MA | 추세 방향, 골든/데드 크로스 | 0.85 |
| `indicators/vwap.md` | VWAP | 기관 공정가치, 장중 편향 | 0.85 |
| `indicators/volume-profile.md` | Volume Profile | POC, VAH/VAL, 거래량 분포 | 0.85 |
| `indicators/ichimoku-cloud.md` | Ichimoku Cloud | 구름, 전환선/기준선 | 0.85 |
| `indicators/atr.md` | ATR(14) | 변동성 측정, 손절 설정 | 0.85 |
| `indicators/obv.md` | OBV | 거래량 누적, 다이버전스 | 0.8 |
| `indicators/parabolic-sar.md` | Parabolic SAR(0.02, 0.20) | 추세 방향, 트레일링 스톱 | 0.8 |
| `indicators/williams-r.md` | Williams %R(14) | 과매수/과매도, 모멘텀 | 0.8 |
| `indicators/supertrend.md` | Supertrend(10, 3.0) | ATR 기반 추세 추종 | 0.8 |
| `indicators/mfi.md` | MFI(14) | 거래량 가중 과매수/과매도 | 0.8 |
| `indicators/keltner-channel.md` | Keltner Channel(20, 10, 2.0) | ATR 채널, 스퀴즈 | 0.8 |
| `indicators/cmf.md` | CMF(21) | 자금 흐름 방향/강도 | 0.75 |
| `indicators/donchian-channel.md` | Donchian Channel(20) | 브레이크아웃, Turtle Trading | 0.8 |
| `indicators/buy-sell-volume.md` | Buy/Sell Volume | 캔들 내 매수/매도 압력 분해 | 0.75 |
| `indicators/squeeze-momentum.md` | Squeeze Momentum(BB:20,KC:20,mult:1.5) | BB/KC 스퀴즈 감지, 모멘텀 방향 | 0.8 |
| `indicators/relative-volume.md` | 상대 거래량 | 완성 봉 기준 배수, 같은 시각 대비 누적 배수 | 0.5 |
| `indicators/smart-money-concepts.md` | 스마트 머니 컨셉 (SMC) | BOS/CHoCH 구조, 오더 블록, FVG, 프리미엄·디스카운트 존 해석 | 0.85 |

> **SMC**는 `smc` 필드(`IndicatorResult.smc`)를 참조한다.
> `indicators: ['atr', 'smc']`로 선언되어 있으며, AI는 Swing Points, Order Blocks, FVG,
> Structure Breaks, Premium/Discount Zone 데이터를 직접 해석한다.

---

## 전략 Skills (Strategy Skills)

투자 전략 분석은 **AI + Skills 파일** 기반으로 수행한다.
`type: strategy`인 skill 파일이 활성화되면 AI가 해당 전략 기준에 따라 차트를 해석한다.

### 현재 등록된 전략 Skills

| skill 파일 | 전략 | 신뢰도 |
|---|---|---|
| `strategies/ma-cycle.md` | 이동평균선 대순환 분석 (카드를 코드가 만들고 다이제스트는 주입되지 않는다) | 0.55 |
| `strategies/macd-cycle.md` | MACD 대순환 분석 (위와 같음) | 0.55 |
| `strategies/multi-timeframe.md` | 다중 시간대 분석 | 0.6 |
| `strategies/breakout.md` | 브레이크아웃 전략 | 0.5 |
| `strategies/divergence.md` | 다이버전스 전략 (계산된 RSI 다이버전스 목록만) | 0.55 |
| `strategies/mean-reversion.md` | 평균 회귀 전략 (종가 > MA200 ∧ Williams %R(14) ≤ -90, 일봉 — 근거: `docs/superpowers/specs/2026-09-25-mean-reversion-evidence-design.md`) | 0.8 |
| `strategies/elliott-wave.md` | 엘리어트 파동 | 0.4 |
| `strategies/52-week-high-momentum.md` | 52주 신고가 모멘텀 (new_52w_high, new_52w_low, 일봉과 주봉) | 0.65 |
| `strategies/gap-analysis.md` | 갭 분석 (gap_up, gap_down, 일봉) | 0.45 |
| `strategies/fibonacci.md` | 피보나치 전략 | 0.5 |
| `strategies/volatility-squeeze.md` | 변동성 수축 전략 (서술용, 방향 판단 없음) | 0.5 |
| `strategies/trend-pullback.md` | 추세 눌림목 전략 (support_proximity_bullish, 서술용) | 0.5 |
| `strategies/intraday-session.md` | 장중 세션 분석 (5분~1시간봉, 서술용) | 0.5 |

### 현재 등록된 지지/저항 Skills

| skill 파일 | 도구 | 신뢰도 |
|---|---|---|
| `support-resistance/pivot-points.md` | 피봇 포인트 | 0.75 |
| `support-resistance/anchored-vwap.md` | 앵커드 VWAP (스윙 고점, 저점 기준 평균 체결가) | 0.5 |

### 현재 등록된 펀더멘털, 뉴스 Skills

`type` 없이 `category`만 갖고 각 프롬프트에 항상 주입된다(`always_on`).

| skill 파일 | 프레임 | 신뢰도 |
|---|---|---|
| `fundamental/value-investing.md` | 가치 투자 | 0.7 |
| `fundamental/quality-investing.md` | 퀄리티 투자 | 0.7 |
| `fundamental/growth-investing.md` | 성장 투자 | 0.7 |
| `fundamental/sector-fit.md` | 업종별 지표 선별 | 0.7 |
| `news/earnings-reaction.md` | 어닝 반응 분석 | 0.8 |
| `news/event-driven.md` | 이벤트 드리븐 | 0.82 |
| `news/macro-impact.md` | 매크로 영향 분석 | 0.78 |
| `news/corporate-actions.md` | 기업 행위 분석 | 0.7 |
| `news/geopolitics-trade.md` | 지정학과 무역 분석 | 0.6 |

---

## AI 프롬프트 구성 명세

### 입력 데이터

```typescript
// buildAnalysisPrompt 파라미터
function buildAnalysisPrompt(
    symbol: string,
    bars: Bar[],
    indicators: IndicatorResult,
    skills: Skill[] = [],
    timeframe: Timeframe = '1Day'
): string
// timeframe 은 PromptConfig (trendSampleCount / recentBarsCount /
// squeezeZeroCrossLookback) 를 해석하는 데 사용된다. 자세한 맵은
// prompt.ts 의 resolvePromptConfig 참조.
```

### 프롬프트 구조

```
1. 종목명
2. 현재 시장 상황 요약 (현재가, 변화율, 거래량)
3. 최근 봉 데이터 (최근 30봉) — 각 봉에 캔들 패턴 태깅 + 다봉 패턴 감지
4. 거래량 분석 (평균 대비 비율)
5. 인디케이터 수치 (RSI, MACD, 볼린저, DMI, Stochastic, StochRSI, CCI, Volume Profile POC/VAH/VAL, Ichimoku 전환선/기준선/SpanA/SpanB/후행스팬)
6. 인디케이터 신호 가이드 (type='indicator_guide' skills)
7. 패턴 분석 (type='pattern' skills)
8. 전략 분석 (type='strategy' skills)
9. 활성화된 Skills (type 없는 skills)
10. 분석 가이드라인 (지지/저항 판단 기준, 가격 목표 산출 기준)
11. 분석 요청 및 JSON 응답 형식 지시
```

### siglens가 넘기는 맥락 입력

기술적 분석을 만드는 경로(차트 탭 스트림, AI 에이전트, 공개 API, 프리웜)는 `loadTechnicalPromptInputs`(`src/entities/analysis/server/technicalPromptInputs.ts`)로 같은 입력을 읽는다. 종합 분석의 기술 축도 같은 이벤트 조회와 같은 상품 종류 로더를 쓴다. 읽지 못한 입력은 넘기지 않고, 분석은 계속한다.

| core 옵션 | 내용 | 캐시 키 |
|---|---|---|
| `priorAnalyses` | 지난 기술적 분석 | 들어간다 |
| `marketEvents` | 지금 캐시 창이 시작되기 전에 발행되고 분류된 high·medium 영향 기사(분류와 원제목 한 줄) | 들어간다(제목은 제외) |
| `freshMarketEvents` | 그 뒤에 발행됐거나 분류된 기사. 장중 기사와 주말, 휴장일 기사가 여기 든다 | 들어가지 않는다 |
| `earningsDates` | 회사의 지난 실적 발표일과 예정일. 펀드와 코인에는 넘기지 않는다 | 들어가지 않는다 |
| `instrument` | 상품 종류와 배수, 추종 대상. 미국 상장은 영문 이름으로 판별한다. 국내 상장은 펀드인지를 상장 유형(`resolveKrxTickTable`)으로 정하고, 이름에서는 ETN 여부, 방향, 배수, 추종 대상만 읽는다(`resolveInstrumentProfile`). 그래서 이 중 하나가 영문명이나 한글명 한쪽에만 적힌 국내 상품은 그 이름이 저장될 때 값이 바뀔 수 있다. ETN 여부, 방향, 배수는 종류까지 바꾸고 추종 대상은 바꾸지 않는다. 모르면 넘기지 않는다 | 종류(`kind`)만 들어간다 |

`freshMarketEvents`는 분석을 실제로 만드는 요청에만 실린다. 같은 창의 다른 요청은 만들어진 분석을 그대로 받는다. 이 기사들을 `marketEvents`로 옮기면 새 기사마다 분석을 다시 만들게 된다.

분석 캐시를 읽는 쪽(`peekAnalysisCache`)은 만든 쪽과 같은 `instrument.kind`를 `instrumentKind`로 넘겨야 ETF와 코인의 분석을 찾는다.

결과의 `instrumentNotice`가 ETF, 레버리지, 인버스이면 차트 탭의 결론 카드 위에 읽는 법을 한 줄로 알린다.

### 응답 형식 (JSON)

```typescript
type Trend = 'bullish' | 'bearish' | 'neutral';
type RiskLevel = 'low' | 'medium' | 'high';
type SignalStrength = 'strong' | 'moderate' | 'weak';
type SignalType = 'skill';

interface Signal {
    type: SignalType;
    description: string;
    strength: SignalStrength;
}

interface IndicatorGuideResult {
    indicatorName: string;     // indicator_guide skill 표시 이름 (예: 'RSI Signal Guide')
    signals: Signal[];
}

interface KeyPrice {
    label: string;          // 가격대 레이블 (예: 'neckline', 'breakout point')
    price: number;          // 해당 가격
}

interface KeyLevel {
    price: number;
    reason: string;         // 해당 가격이 지지/저항인 근거
}

interface KeyLevels {
    support: KeyLevel[];
    resistance: KeyLevel[];
    poc?: KeyLevel;         // Point of Control (거래 집중 가격대, 선택적)
}

interface PriceTarget {
    price: number;
    basis: string;          // 목표가 산출 근거
}

interface PriceScenario {
    targets: PriceTarget[];
    condition: string;      // 해당 시나리오의 전제 조건 (예: '110 돌파 시')
}

interface PriceTargets {
    bullish: PriceScenario;
    bearish: PriceScenario;
}

// 감지된 패턴별 개별 요약 (type='pattern' skill 결과)
interface PatternSummary {
    id: string;                          // 고유 ID (patternName_index 형식, React key 및 가시성 제어용)
    patternName: string;                 // skill의 pattern 식별자 (예: 'double_top')
    skillName: string;                   // skill 표시 이름 (예: '이중고점')
    detected: boolean;                   // 현재 차트에서 감지 여부
    trend: Trend;                        // 해당 패턴이 시사하는 방향
    summary: string;                     // AI가 작성한 패턴별 요약
    keyPrices?: KeyPrice[];              // 패턴의 주요 가격대 목록 (선택적)
    timeRange?: { start: number; end: number }; // 패턴이 감지된 시간 범위 (Unix timestamp, 선택적)
    confidenceWeight: number;            // skill의 confidence_weight 값 (0~1)
}

// 캔들 패턴별 감지 결과
interface CandlePatternSummary {
    id: string;            // 고유 ID (patternName_index 형식, React key용)
    patternName: string;   // 캔들 패턴 식별자
    detected: boolean;     // 현재 차트에서 감지 여부
    trend: Trend;          // 해당 패턴이 시사하는 방향
    summary: string;       // AI가 작성한 패턴별 요약
}

// 전략 skill별 분석 결과 (type='strategy' skill)
interface StrategyResult {
    id: string;                 // 고유 ID (strategyName_index 형식, React key용)
    strategyName: string;       // 전략 skill 표시 이름 (예: '엘리어트 파동')
    trend: Trend;               // 해당 전략 분석이 시사하는 방향
    summary: string;            // AI가 작성한 전략 요약 (markdown **label**: value 형식)
    confidenceWeight: number;   // skill의 신뢰도 가중치 (0~1)
}

// 현재가 기준 검산 — AI가 아니라 도메인이 계산한다.
//
// `riskReward`는 AI가 쓰는 산문이고, 그 계산의 기준은 AI가 제안한 **진입가**다.
// 현재가가 그 자리를 이미 지났으면 문장은 맞은 채로 쓸모가 없어진다. 이 블록은
// 같은 손절가·목표가를 현재가에 놓고 다시 계산한 것이라 둘이 어긋나는 순간을 잡는다.
//
// 보정(reconciledLevels)이 일어난 경우 그쪽 값을 우선 쓴다 — 도메인이 이미 무효
// 판정한 AI 원본 레벨로 재면 안 되기 때문이다.
interface PlanCheck {
    currentPrice: number;         // 검산 기준 가격 (분석 시점의 마지막 종가). 항상 양수
    entryZoneTop: number | null;  // 권장 진입 구간 상단. 쓸 수 있는 진입가가 없으면 null
    exceedsEntryZone: boolean;    // 현재가가 진입 구간 상단을 1% 넘어섰는가
    belowStopLoss: boolean;       // 현재가가 손절가 아래인가 = 이 계획은 이미 무효
    riskRewardAtEntry: number | null;    // 계획 진입가 기준 손익비
    riskRewardAtCurrent: number | null;  // 현재가 기준 손익비
}
// ⚠️ riskRewardAt*의 0과 null은 다른 답이다.
//    0    = 목표가는 있는데 현재가 위에 남은 것이 없다 (노릴 수익 구간 없음) → 발견
//    null = 비율을 낼 입력이 없다 (손절가 없음 / 손절가가 가격 이상 / 목표가 없음) → 판단 불가
//    둘을 합치면 사실이 침묵으로 바뀐다. UI는 0에만 경고를 띄운다.
// ⚠️ entryZoneTop은 non-null이면 양수다 (core가 양수만 골라 max를 취한다).
//    다만 캐시·공유 스냅샷에 옛 페이로드가 남으므로 소비자는 방어 가드를 둔다.

interface ActionRecommendation {
    positionAnalysis: string;  // 현재 가격의 지지/저항 대비 위치
    entry: string;             // 구체적 가격대를 포함한 진입 전략
    exit: string;              // 익절/손절 가격대를 포함한 청산 전략
    riskReward: string;        // 손익비 계산 (예: "1:3") — AI가 쓴 산문. 검산은 planCheck
    entryRecommendation?: EntryRecommendation;  // 'enter' | 'wait' | 'avoid'
    entryPrices?: number[];       // 권장 진입 가격대
    stopLoss?: number;            // 손절가
    takeProfitPrices?: number[];  // 익절 목표가 (오름차순)
    reconciledLevels?: ReconciledActionLevels;  // AI 레벨이 무효일 때의 도메인 보정값
    planCheck?: PlanCheck;        // 현재가 기준 검산. 현재가를 알 수 없으면 없음
}

interface AnalysisResponse {
    summary: string;
    trend: Trend;
    indicatorResults: IndicatorGuideResult[]; // indicator_guide skill 기반 신호 (indicatorName별 그룹핑) — "보조지표" 섹션에 렌더링
    riskLevel: RiskLevel;
    keyLevels: KeyLevels;
    priceTargets: PriceTargets;     // 강세/약세 시나리오별 가격 목표
    patternSummaries: PatternSummary[];         // 차트 패턴 결과 (type='pattern' skill) — "차트 패턴" 섹션에 렌더링
    strategyResults: StrategyResult[];          // 전략 skill 분석 결과 (type='strategy' skill) — "전략" 섹션에 렌더링
    candlePatterns: CandlePatternSummary[];     // 캔들 패턴 감지 결과
    trendlines: Trendline[];                    // AI가 고른 추세선(0~3개) — core가 후보 좌표에서 채운다(하위 호환)
    actionRecommendation?: ActionRecommendation; // 매매 전략 추천 (optional)
    chartOverlays?: ChartOverlay[];             // 차트 작도 — AI가 참조한 로직 후보만 (core 2.0.0, p20)
}

// 차트 작도 (siglens-core 2.0.0, spec 2026-09-28-chart-overlays).
// 좌표는 core 로직이 봉 시각(unix초)으로 계산하고, AI는 결과 항목에 후보 id만 적는다
// (patternSummaries[].candidateId / strategyResults[].candidateIds / 모델 출력 trendlineIds).
type OverlayKind = 'pattern' | 'trendline' | 'divergence' | 'fibonacci' | 'elliott';

interface OverlayPoint { time: number; price: number }        // time: bar Unix 초 (index 아님)

interface OverlaySegment {
    from: OverlayPoint;
    to: OverlayPoint;
    role: string;                   // 닫힌 union이 아니라 core가 정하는 문자열. 알려진 값:
                                    //   패턴: 'pattern' | 'neckline' | 'boundary_upper' | 'boundary_lower' | 'pole' | 'channel_upper' | 'channel_lower'
                                    //   추세선: 'support' | 'resistance' · 피보나치: 'anchor' · 다이버전스: 'price' | 'rsi'
                                    //   엘리엇: 'wave_1'~'wave_5' | 'wave_A'~'wave_E' | 'wave_W' | 'wave_X' | 'wave_Y' | 'wave_X2' | 'wave_Z'
                                    //         + 경계선 'boundary_13' | 'boundary_24' (쐐기형 대각선) · 'boundary_ac' | 'boundary_bd' (삼각형)
    style: 'solid' | 'dashed';
    pane: 'price' | 'rsi';          // 다이버전스의 RSI 쪽 선만 'rsi'
}

interface OverlayLevel { price: number; fromTime: number; label: string }  // fromTime → 차트 오른쪽 끝 수평선. label은 언어 중립 키('breakout', '61.8%')
interface OverlayLabel { at: OverlayPoint; text: string; position: 'above' | 'below' }  // 'LS'·'H'·'RS', '1'~'5', 'A'~'C'

interface ChartOverlay {
    id: string;                     // 결정적 후보 id — 예: 'pattern:double_bottom:1714521600'
    kind: OverlayKind;
    skill: string;                  // 스킬 파일 stem(예: 'double-bottom', 'elliott-wave') 또는 'trendline'
    sourceRef: string;              // 참조한 결과 항목 id(patternSummaries[].id / strategyResults[].id) 또는 'trendlines'
    variant: 'primary' | 'alternate'; // 엘리어트 대안 카운트만 'alternate'
    segments: OverlaySegment[];
    levels: OverlayLevel[];
    labels: OverlayLabel[];
}
```

### 필드 ↔ UI 렌더링 매핑

```
actionRecommendation.planCheck
                    → AnalysisPanel "현재가 기준 검산" 블록 (PlanCheckBlock)
                       경고 4종: 손절가 이탈 / 남은 목표 없음 / 손익비 1 미만 / 진입 구간 초과
                       경고도 없고 잴 수 있는 비율도 없으면 아무것도 렌더하지 않는다
                       stoploss+target 티어 게이트를 따른다 (무료 티어에는 내려가지 않음)

indicatorResults[]  → AnalysisPanel "보조지표" 섹션
                       indicator_guide skill의 시그널 결과
                       indicatorName으로 그룹핑 (예: "RSI Signal Guide")

strategyResults[]   → AnalysisPanel "전략" 섹션
                       strategy skill의 분석 결과
                       strategyName으로 식별 (예: "엘리어트 파동")

patternSummaries[]  → AnalysisPanel "차트 패턴" 섹션
                       pattern skill의 차트 패턴 감지 결과
                       skillName으로 식별 (예: "Head and Shoulders")

chartOverlays[]     → StockChart 차트 작도 오버레이 (헤더 띠 "차트 작도 · N" 드롭다운)
                       kind별 카테고리 on/off(localStorage, 기본: 차트 패턴·추세선)
                       기준 시각이 로드된 봉에 없으면 그리지 않는다(다른 timeframe·좁은 창)
                       sourceRef → '원본' 보기 카드의 "차트에서 보기"로 강조(나머지 흐림)
                       tier: 추세선은 full_detail, 나머지는 skill_detection 필요(core 필터)
```

---

## 타임프레임별 인디케이터 설정

분석 주기마다 MA/EMA 설정이 달라진다.

| 타임프레임 | RSI | MACD | 볼린저 | EMA |
|------------|-----|------|--------|-----|
| 1Min       | 14  | 12/26/9 | 20/2 | 9/21 |
| 5Min       | 14  | 12/26/9 | 20/2 | 20/60 |
| 15Min      | 14  | 12/26/9 | 20/2 | 20/60 |
| 1Hour      | 14  | 12/26/9 | 20/2 | 20/60 |
| 1Day       | 14  | 12/26/9 | 20/2 | 20/60 |

---

## 봉 개수 기준

```
타임프레임별 최초 로딩 봉 개수 (RSC)

1Min   → 200봉 (약 3.3시간)
5Min   → 288봉 (약 1일)
15Min  → 200봉 (약 2.5일)
1Hour  → 200봉 (약 1.2개월)
1Day   → 500봉 (약 2년)

스크롤 추가 로딩: 매번 200봉씩 prepend
```

---

## IndicatorResult 타입 규칙

### IndicatorResult 필드 추가 규칙

IndicatorResult에 새 인디케이터 필드를 추가하는 시점은
해당 인디케이터의 계산 함수 구현이 완료된 이후다.

❌ 금지
- 계산 함수 없이 타입 필드만 먼저 추가
- 빈 배열(`[]`) 또는 빈 객체(`{}`)로 하드코딩
- TODO 주석으로 대체

✅ 올바른 순서
1. 계산 함수 구현 (예: calculateRSI)
2. 테스트 작성 및 통과 확인
3. IndicatorResult에 필드 추가
4. 호출부에서 실제 계산 결과 연결

### MA/EMA 기간별 결과 구조

MA/EMA 기간을 `ma20`, `ema60` 등 고정 필드로 정의하지 않는다.
기간별 데이터는 `Record<number, (number | null)[]>` 구조로 관리한다.

```typescript
// ❌ 금지
ema20: (number | null)[];
ema60: (number | null)[];

// ✅ 올바른 구조
ma: Record<number, (number | null)[]>;
ema: Record<number, (number | null)[]>;
```

---

## lib/chartColors.ts

차트에서 사용하는 모든 색상 상수를 정의한다.
UI 유틸리티 래퍼 레이어(`lib/`)에 위치한다.

```typescript
export const CHART_COLORS = {
    background, grid, text,
    bullish, bearish, neutral,
    volumeBullish, volumeBearish,
    period5, period10, period20, period60, period120, period200,
    bollingerUpper, bollingerMiddle, bollingerLower, bollingerBackground,
    macdLine, macdSignal, macdHistogramBullish, macdHistogramBearish,
    rsiLine, rsiOverbought, rsiOversold,
    dmiPlus, dmiMinus, dmiAdx,
    vwap,
} as const;

export function getPeriodColor(period: number): string;
```

### time.ts

```typescript
export const SECONDS_PER_DAY = 86400;
```

---

## 차트 오버레이 훅 규칙

보조지표 오버레이는 React 컴포넌트가 아닌 **커스텀 훅**으로 구현한다.

### 이유

오버레이는 DOM 요소를 렌더링하지 않는다.
기존 차트 인스턴스(`IChartApi`)에 시리즈를 추가/제거하는 사이드이펙트만 수행하므로 `return null` 컴포넌트보다 훅이 적합하다.

### 위치

```
src/widgets/chart/hooks/
```

### 훅 파라미터 패턴

```typescript
interface UseXxxOverlayParams {
    chartRef: RefObject<IChartApi | null>;
    bars: Bar[];
    indicators: IndicatorResult;
}
```

### 구현 규칙

```
- chart 소멸은 부모가 담당 → 훅에서 chart.remove() 호출 금지
- prevChartRef로 chart 인스턴스 변경 감지 → 변경 시 시리즈 refs 초기화
- Math.min(bars.length, data.length)로 인덱스 정합성 보장
- null 값은 WhitespaceData({ time })으로 변환
- 시리즈별 ON/OFF는 훅이 반환하는 toggle 함수로 제어
```

### 오버레이 목록

| 훅 | pane | 설명 |
|----|------|------|
| `useMAOverlay` | 0 (메인) | MA 실선 (기간별 ON/OFF) |
| `useEMAOverlay` | 0 (메인) | EMA 점선 (기간별 ON/OFF) |
| `useBollingerOverlay` | 0 (메인) | 볼린저 밴드 (3선 + 배경) |
| `useIchimokuOverlay` | 0 (메인) | 전환선/기준선/후행스팬/선행스팬A/선행스팬B (LineSeries 5개) + 구름대 (AreaSeries 2개) |
| `useLinePaneChart` | 동적 | 단일 선 + 점선 기준선 지표(RSI·CCI·MFI·Williams %R·CMF 등 15종) — 색·기준선·값은 `model/linePaneSpecs.ts`의 `LINE_PANE_SPECS` |
| `useMACDChart` | 동적 | MACD 라인 + 시그널 + 히스토그램 |
| `useDMIChart` | 동적 | +DI / -DI / ADX |
| `useStochasticChart` | 동적 | %K / %D + 과매수/과매도선 |
| `useStochRSIChart` | 동적 | K / D + 과매수(0.8)/과매도(0.2)선 |

> **pane 인덱스 규칙**: 메인 pane(0)에는 캔들+오버레이만 표시한다.
> 하위 인디케이터(RSI, MACD 등)의 pane 번호는 **고정값이 아니라** 현재 활성화된 인디케이터 조합에 따라
> `StockChart.tsx`의 `useMemo`에서 동적으로 계산된다 (`FIRST_INDICATOR_PANE_INDEX` + 활성 순서).
> 비활성 인디케이터는 `INACTIVE_PANE_INDEX`를 부여받아 렌더링되지 않는다.

---

## Skills 시스템

### 개요

`/skills/` 디렉토리(및 하위 폴더)에 `.md` 파일을 추가하는 것만으로 새로운 분석 기법을 정의할 수 있다.
코드 수정 없이 자연어로 작성된 파일만으로 AI가 해당 기법에 맞춰 기술적 분석을 수행한다.

**디렉토리 위치**: 프로젝트 루트의 `/skills/` (src/ 밖)
**파일 읽기 책임**: siglens 앱의 `entities/skill/api.ts`. core prompt builder는 파싱된 `Skill[]`만 받으며 파일 I/O를 하지 않는다.

### 파일 구조 (실제 파일 없이 폴더만)

```
skills/
├── patterns/
├── indicators/
├── strategies/
├── candlesticks/
└── support-resistance/
```

### Skill 타입

`type` 필드는 `'pattern'`, `'indicator_guide'`, `'strategy'`, `'candlestick'`, `'support_resistance'` 중 하나다.
`type`이 없는 경우 `undefined`로 처리된다.

| type | 설명 | 프롬프트 섹션 |
|---|---|---|
| `pattern` | 차트 패턴 감지 (헤드앤숄더, 이중천장 등) | "Pattern Analysis" |
| `indicator_guide` | 인디케이터 신호 가이드 | "Indicator Signal Guides" |
| `strategy` | 투자 전략 분석 (엘리어트 파동, 이동평균선 대순환 등) | "Strategy Analysis" |
| `candlestick` | 캔들스틱 패턴 해석 가이드 | "Candlestick Pattern Guides" |
| `support_resistance` | 지지/저항 분석 도구 (피봇 포인트, 피보나치 등) | "Support/Resistance Tool Guides" |
| (없음) | 기타 | "Active Skills" |

### 파일 형식

```markdown
---
name: string                  # skill 표시 이름 (indicatorResults[].indicatorName, strategyResults[].strategyName, patternSummaries[].skillName 등 해당 카테고리별 식별자로 사용)
description: string           # skill 설명
type: pattern | indicator_guide | strategy | candlestick | support_resistance  # 선택
category: string              # 선택. reversal_bullish | reversal_bearish | continuation_bullish | continuation_bearish | neutral
pattern: string               # type: pattern일 때 패턴 식별자
indicators: string[]          # 이 skill이 필요로 하는 인디케이터 목록
confidence_weight: number     # 0.0 ~ 1.0. 표시 가중치 — Low/Medium/High 라벨 결정 (제외 게이트 없음)
display:                      # 선택. 차트 표시 설정
  chart:
    show: boolean             # 기본 show/hide 여부 (기본값: false)
    type: line | marker | region  # 차트 표시 형태
    color: string             # 표시 색상 — 6자리 hex(#rrggbb)만. 차트 작도 흐림이 알파 hex를 덧붙인다(validate:skills가 강제)
    label: string             # 차트에 표시할 라벨
---

## 분석 기준

(AI가 적용할 분석 기준을 자연어로 서술)

## AI 분석 지시

(AI에게 이 skill 적용 시 응답에 포함해야 할 내용 지시)
```

### Skill markdown 유효성 규칙

```
type 필드: 'pattern' | 'indicator_guide' | 'strategy' | 'candlestick' | 'support_resistance' 중 하나만 유효
  → 해당하지 않으면 type 필드를 생략 (undefined 처리)

필수 필드: name, description, indicators, confidence_weight
  → 누락 시 파싱 에러. 모든 필수 필드가 frontmatter와 body에 존재해야 함

usage_roles 필드 (type='indicator_guide' 전용):
  → type='indicator_guide'이면서 gating.tier != 'always_on'인 skill은 비어있지 않은
    usage_roles 배열 필수 (누락·빈 배열 시 validator 에러).
  → 다른 type(pattern, strategy 등)에는 사용 금지.
  → 허용 값(enum): signal | confirmation | regime | measurement | risk
  → 정규 순서(canonical order): signal → confirmation → regime → measurement → risk
    (이 순서로 작성, 중복 불가)
  → 예외: gating.tier: always_on인 indicator_guide (예: skills/_core/indicator-core.md)는
    usage_roles 불필요. 개별 인디케이터가 아닌 전체 인디케이터 압축 참조를 제공하므로
    per-role 태깅이 적용되지 않는다. validator가 이 예외를 강제한다.
```

### confidence_weight 적용 규칙

`confidence_weight` (0.0–1.0)는 **표시 가중치(display weight)**다.
값의 크기에 따라 UI 라벨이 결정되며, **낮은 값이라도 프롬프트에서 제외되지 않는다**.
("분석 가중치"이지 적중률·확률이 아님에 유의.)

| 범위 | 표시 라벨 | 프롬프트 처리 |
|---|---|---|
| `< 0.5` | Low | 프롬프트에 포함, `[낮은 신뢰도]` 라벨 |
| `0.5 ~ 0.8` | Medium | 프롬프트에 포함, `[중간 신뢰도]` 라벨 |
| `>= 0.8` | High | 프롬프트에 포함, `[높은 신뢰도]` 라벨로 강조 |

### Skill 타입 (core)

siglens 앱이 파싱한 skill 파일을 core prompt builder에 전달할 때 사용하는 타입.
core는 이 타입만 받고 파일 경로나 원본 Markdown은 알지 못한다.

```typescript
// @y0ngha/siglens-core public types

type ChartDisplayType = 'line' | 'marker' | 'region';

// skill frontmatter의 display.chart 설정을 담는 타입
interface SkillChartDisplay {
    show: boolean;
    type: ChartDisplayType;
    color: string;
    label: string;
}

// skill의 차트 표시 설정 (display 필드가 없는 경우 undefined)
interface SkillDisplay {
    chart: SkillChartDisplay;
}

type SkillType = 'pattern' | 'indicator_guide' | 'strategy' | 'candlestick' | 'support_resistance';

type SkillCategory =
    | 'reversal_bullish'
    | 'reversal_bearish'
    | 'continuation_bullish'
    | 'continuation_bearish'
    | 'neutral';

interface Skill {
    name: string;
    description: string;
    type?: SkillType;           // 'pattern' | 'indicator_guide' | 'strategy'
    category?: SkillCategory;   // skill 분류 (선택)
    pattern?: string;           // type='pattern'일 때 패턴 식별자 (예: 'double_top')
    indicators: string[];
    confidenceWeight: number;
    content: string;            // frontmatter 제거 후 순수 Markdown 본문
    display?: SkillDisplay;     // 차트 표시 설정 (선택)
}

// PatternResult: AI 분석 응답에서 패턴 감지 결과와 렌더링 설정을 함께 담는 타입
// skill의 display 설정이 renderConfig에 반영된다
// PatternSummary를 extends하여 중복 필드 선언 방지
interface PatternResult extends PatternSummary {
    renderConfig?: SkillChartDisplay;  // skill의 display.chart 설정이 그대로 복사됨
}
```

### Skills 적용 흐름

```
entities/skill/api.ts
  → skills/ 디렉토리를 재귀적으로 탐색하여 모든 .md 파일 수집
  → 각 파일 파싱: YAML frontmatter → Skill 객체
  → Skill[] 반환

entities/analysis/actions/*
  → entities/skill을 통해 Skill[] 로드
  → Skill[]를 buildAnalysisPrompt()에 전달

@y0ngha/siglens-core prompt builder
  → buildAnalysisPrompt(symbol, bars, indicators, skills)
  → type='indicator_guide' skills → "Indicator Signal Guides" 섹션
  → type='pattern' skills → "Pattern Analysis" 섹션
  → type='candlestick' skills → "Candlestick Pattern Guides" 섹션
  → type='support_resistance' skills → "Support/Resistance Tool Guides" 섹션
  → type='strategy' skills → "Strategy Analysis" 섹션
  → 나머지 skills (type 없음) → "Active Skills" 섹션
  → confidenceWeight >= 0.8이면 "[높은 신뢰도]" 라벨 추가
  → 순수 함수 — 파일 접근 없음

entities/llm-provider/api/*
  → 완성된 프롬프트로 선택된 AI provider 호출
  → AnalysisResponse 파싱 후 반환
```

### indicators 필드와 계산 흐름의 관계

skill의 `indicators` 필드는 **해당 skill이 분석에 필요로 하는 인디케이터 목록**이다.
현재 이 필드는 파싱 후 `Skill.indicators: string[]`에 저장되지만,
프롬프트 빌드 로직(`buildAnalysisPrompt`)에서 직접 소비되지는 않는다.
인디케이터 값은 `IndicatorResult` 전체가 프롬프트에 포함되어 AI가 참조한다.

```typescript
// 예시 (향후 최적화 용도 — confidenceWeight로 필터링하지 않음)
const requiredIndicators = new Set(allSkills.flatMap(s => s.indicators));

// requiredIndicators에 없는 인디케이터는 계산 생략 가능
// (현재는 전체 계산 후 전달하는 단순 구현)
```

### 패턴 skill 예시

```markdown
---
name: 이중고점
description: 비슷한 가격대에서 두 번의 고점이 형성되는 하락 반전 패턴
type: pattern
pattern: double_top
indicators: []
confidence_weight: 0.75
display:
  chart:
    show: false
    type: marker
    color: '#ef4444'
    label: 이중고점
---

## 분석 기준

- 비슷한 가격대에서 두 번의 고점이 형성된다 (3% 이내)
- 두 고점 사이에 뚜렷한 저점(넥라인)이 있어야 한다
- 두 번째 고점에서 거래량 감소 여부 (신뢰도 보강 요소)

## AI 분석 지시

패턴 감지 시 다음을 포함해 분석한다:
- 두 고점 가격 수준과 차이 비율
- 넥라인 위치와 현재 가격 대비 이탈 여부
- 목표 하락폭
```

### 신뢰도 개선 계획

```
1단계: 분석 결과 수집
   → 분석 시점의 bars, indicators, 분석 결과를 저장

2단계: 정확도 측정
   → 분석 이후 실제 가격 움직임과 예측 방향 비교
   → skill별 적중률 산출

3단계: 피드백 반영
   → 적중률 낮은 skill의 confidence_weight 조정 제안
   → 커뮤니티 리뷰를 통한 skill 업데이트
```

---

## AI Prompt Design Principles

core prompt builder와 `entities/llm-provider/api/*`를 수정할 때는 다음 원칙을 준수한다.

### 1. Determinism (결정성)

- AI provider 호출 시 `temperature`와 `top_p`는 반드시 명시적으로 전달한다.
  기본값: `temperature: 0`, `top_p: 0.95`
  환경변수로 override: `GEMINI_TEMPERATURE` / `GEMINI_TOP_P` / `CLAUDE_TEMPERATURE` / `CLAUDE_TOP_P`
- 동일 입력 → 동일 프롬프트 문자열을 보장한다.
  `buildAnalysisPrompt`는 입력 `skills` 배열의 순서와 무관하게 byte-identical 결과를 반환해야 한다.
  → active skills를 `skill.name` 기준 `localeCompare` 정렬한 뒤 type별 그룹화.
- `Object.entries`, `Set`, `Map`을 사용할 때 삽입 순서가 안정적인지 확인한다.

### 2. Grounding & Anti-fabrication (근거 기반)

- 프롬프트에 raw 수치(지표값, 패턴 검출 결과, 최근 봉)를 사전 계산하여 주입한다. AI에게 계산을 맡기지 않는다.
- 스키마 예시 값(150.00 등)은 "예시일 뿐 복사 금지"임을 프롬프트 내 `SCHEMA_PREFACE`로 명시한다.
- "데이터 부족 시 추측 금지" 규칙은 system prompt와 `## Analysis Intent` 블록 양쪽에 둔다.

### 3. Structured Output (구조화 출력)

- **Gemini**: 반드시 `generationConfig.responseMimeType: "application/json"`을 전달한다.
  향후 `responseSchema`를 추가할 수 있도록 `AnalysisResponse` 타입 변경 시 호환성을 고려한다.
- **Claude**: 향후 `tools` + `tool_choice` 기반 structured output으로 확장 가능.
- `stripMarkdownCodeBlock` 후처리는 방어 차원으로 유지하되, 1차가 아닌 2차 방어선이다.

### 4. System Prompt vs User Prompt 분리

| 위치 | 역할 |
|---|---|
| `AI_SYSTEM_PROMPT` (core 또는 `entities/llm-provider/lib` 공통 유틸) | 페르소나, 결정성, anti-fabrication, 출력 형식, 한국어·존댓말 규칙 — 모든 호출에 공통인 행동 규약 |
| `## Analysis Intent` 블록 (user prompt 상단) | 현재 호출의 데이터 grounding 규칙과 출력 의도 재확인 |
| `RESPONSE_LANGUAGE_INSTRUCTION` (user prompt 하단) | 한국어 출력 규칙 상세 지시 |

한국어 출력처럼 강하게 강제해야 하는 항목은 **system prompt + 상단 intent + 하단 instruction** 세 곳에 모두 명시한다.
긴 프롬프트에서 attention decay를 방어하는 다중 레이어 reinforcement다.

### 5. 결정적 Skills 정렬

- `entities/skill/api.ts`의 `readdir`는 OS·inode 순서를 보장하지 않는다.
- `buildAnalysisPrompt`가 active skills를 `skill.name` 기준으로 정렬하여 호출자 의존성을 제거한다.
- 새 skill 타입 그룹이 추가될 때 그룹 내 정렬이 유지되는지 확인한다.

### 6. 한국어 출력 규칙

응답 JSON의 모든 자유 텍스트 필드(`summary`, `description`, `reason`, `basis`, `condition`,
`positionAnalysis`, `entry`, `exit`, `riskReward`)는 한국어 존댓말이다.

이 규칙은 다음 세 곳에 명시한다. 하나라도 누락하지 않는다:

1. `AI_SYSTEM_PROMPT` — "All text content … MUST be written in Korean (한국어)"
2. `ANALYSIS_INTENT_BLOCK` — "All text fields MUST be Korean (한국어)"
3. `RESPONSE_LANGUAGE_INSTRUCTION` — 필드별 상세 지시

### 7. 회귀 방지

- core prompt builder의 섹션 순서를 변경할 때는 해당 core 테스트의
  position assertion(예: Analysis Guidelines → Analysis Request 순서) 이 깨지지 않는지 확인한다.
- AI provider 호출 옵션을 변경할 때는 `src/entities/llm-provider/__tests__/`의
  spy 검증을 함께 갱신한다.

## Options Domain

옵션 분석에 필요한 핵심 도메인 로직(체인 타입, 스냅샷 정규화, Max Pain / Put-Call Ratio / ATM IV / Implied Move 계산, 만기 슬롯 매핑, `OptionsDataProvider` 인터페이스, AI 응답 스키마)은 **`@y0ngha/siglens-core` 에 정의**되어 있다.
siglens 레포의 `entities/options-chain`과 `widgets/options`는 데이터 어댑터, Server Action, UI 계층 보조 헬퍼만 보관한다.

### 위치

`src/entities/options-chain/` — yahoo-finance2 어댑터, 옵션 체인 Server Action, 표현 계층 선택 헬퍼.
`src/widgets/options/` — 옵션 페이지 UI, React hooks, 차트/테이블 전용 유틸.

```
src/entities/options-chain/
├── actions/optionsActions.ts
├── server/YahooOptionsAdapter.ts
├── lib/findNearestStrike.ts
├── lib/pickActiveChain.ts
├── server/optionsDataCache.ts
├── server/optionsLastGoodStore.ts
└── lib/yahooNormalize.ts
```

### 타입

```typescript
// src/entities/options-chain/lib/types.ts

/**
 * 만기 선택 UI(ExpirationSelector) 와 그 하위(metrics row, OI 차트,
 * chain table) 가 공유하는 selector 값.
 * - 'YYYY-MM-DD' ISO 문자열: 해당 만기 단일 선택
 * - 'all': 모든 만기 합산
 *
 * `(string & {})` intersection 은 TypeScript 가 union 을 `string` 으로
 * 넓혀 'all' 자동완성을 잃는 것을 방지하기 위한 IDE-DX trick 이다.
 * Runtime 동작은 `string | 'all'` 과 동일.
 * Mirrors siglens-core의 `OptionsExpirationFilter`.
 */
export type OptionsExpirationSelector = (string & {}) | 'all';
```

### 함수

```typescript
// src/entities/options-chain/lib/findNearestStrike.ts

/**
 * `strikes` 배열에서 `target` 가격과 가장 가까운 strike의 인덱스를 반환.
 * - 빈 배열: -1
 * - 등거리: 더 낮은 인덱스(먼저 순회되는 값) 우선
 *
 * OI 차트(x축 위치 산출)와 chain table(ATM row 하이라이트) 양쪽에서 쓰이므로
 * 인덱스를 노출한다. 호출 측이 strike 값 자체가 필요하면 `strikes[result]` 로 접근.
 */
export function findNearestStrikeIndex(
    strikes: ReadonlyArray<number>,
    target: number
): number;
```

```typescript
// src/entities/options-chain/lib/pickActiveChain.ts

import type { OptionsChain, OptionsSnapshot } from '@y0ngha/siglens-core';

/**
 * selector 값에 해당하는 chain 을 스냅샷에서 골라 반환.
 *
 * 규칙:
 * - chains 가 비어 있으면 null
 * - `'all'` → 가장 가까운 만기(chains[0])
 * - ISO 만기 문자열 → 정확히 일치하는 chain 우선, 없으면 가장 가까운 만기
 *
 * 옵션 페이지에는 metrics row · OI 차트 · chain table 세 표현이 동일한
 * selection 축을 공유한다. 각 표면이 각자 lookup 을 들고 있으면
 * 동기화 오류가 생기므로 이 한 함수로 통일한다.
 */
export function pickActiveChain(
    snapshot: OptionsSnapshot,
    expirationDate: OptionsExpirationSelector
): OptionsChain | null;
```

### siglens-core 가 담당하는 옵션 도메인 로직

다음은 모두 `@y0ngha/siglens-core` 에 위치하므로 siglens 레포에 재구현하지 않는다:

| 항목 | core export |
|---|---|
| 체인/스냅샷 타입 | `OptionsChain`, `OptionsSnapshot`, `OptionsContract`, `OptionsExpirationFilter` |
| 데이터 어댑터 인터페이스 | `OptionsDataProvider` (siglens 레포의 `YahooOptionsAdapter` 가 구현) |
| 시그널 계산 | `computeOptionsSignals` (Max Pain · Put/Call · ATM IV · Implied Move) |
| 만기 슬롯 매핑 | `mapExpirationsToSlots` (이번주/다음주/월간/분기 등) |
| AI 응답 스키마 | `OptionsAnalysisResponse` 및 axis별 type |

### 데이터 소스 어댑터 (Phase 1)

```
entities/options-chain/
├── server/YahooOptionsAdapter.ts # OptionsDataProvider 구현 (yahoo-finance2)
├── lib/yahooNormalize.ts        # yahoo 응답 → siglens-core 타입
├── lib/optionsCacheLife.ts      # ET 시계 → open / closed / weekend 프로파일 선택
├── server/optionsDataCache.ts   # 'use cache' 래퍼 + hasOptionsMarket
├── server/optionsLastGoodStore.ts # last-good 스냅샷 Redis 저장소
└── actions/optionsActions.ts    # chain · signals · submit · poll · cancel Server Action
```

**Phase 1 한계** (siglens-core 후속 작업 대기):
- yfinance only — Tradier fallback adapter 미구현 (인터페이스만 마련)
- Snapshot only — historical OI / IV 누적 파이프라인 없음
- IV Rank 미산출 — ATM IV 값으로 대체 표시

> 종합 분석(`/overall`)의 5축 통합(기술 + 펀더 + 뉴스 + 공포탐욕 + 옵션)은 라이브 완료.

---

## LLM Provider Domain

LLM 호출과 모델 선택의 핵심 타입 / 상수는 `@y0ngha/siglens-core`와 `src/shared/config/llmProviders.ts`를 기준으로 한다.
실제 provider SDK 호출은 `src/entities/llm-provider/api/`에서 담당하며, 사용자 API 키 저장/검증은 `entities/api-key`가 소유한다.

```
src/entities/llm-provider/
├── api/                # Anthropic / Gemini / OpenAI adapter
├── lib/                # JSON parse, provider defaults, utilities
└── index.ts            # slice public exports

src/shared/config/llmProviders.ts
```

### 핵심 타입

```typescript
// @y0ngha/siglens-core 에서 export — domain 측에서 그대로 사용
type AIProvider = 'claude' | 'gemini' | 'chatgpt' | 'deepseek';
// ModelId·tier 배치의 원본은 core `MODEL_SPECS`·`TIER_CONFIG`다. 모델이 자주 바뀌어
// 여기에 목록을 복사하지 않는다(복사본은 매번 낡았다).
type ModelId = keyof typeof MODEL_SPECS;

type UserTier = 'free' | 'member' | 'pro';
```

### Tier 게이팅 규칙

`@y0ngha/siglens-core` 의 `getAllowedModels(tier)` 가 단일 진실 공급원이다.
UI(`useModelGate`) 는 잠금 해제 모달만 책임지고, 어떤 모델이 어떤 tier에 허용되는지는 도메인 정책에 위임.

- Free 모델: 모든 사용자가 선택 가능
- Pro 모델: `member` 이상 + BYOK 등록 사용자에게 잠금 해제
- 모델 선택은 페이지마다 독립적이며, 사용자가 마지막으로 고른 모델이 `localStorage` 에 저장

### BYOK (Bring Your Own Key)

- 지원 provider: Anthropic, Google, OpenAI (`@y0ngha/siglens-core` provider 타입 + `src/shared/config/llmProviders.ts`)
- 키 저장: `LLM_API_KEY_ENCRYPTION_KEY` 로 암호화하여 DB에 저장
- 등록/조회/삭제: `src/entities/api-key/actions/` 의 Server Action
- core 정책은 키 자체를 보지 않으며, provider 식별자만 다룬다

### SigLens 공개 API (`/api/v1/*`)

- 외부 에이전트·스크립트가 Bearer 키(`slk_…`)로 시그렌즈 데이터를 읽는 REST API. 키는 이메일 인증을 마친 회원만 발급한다(회원당 활성 5개).
- 키 원문은 발급 응답에서 한 번만 보이고 DB에는 sha256 해시만 저장한다. 폐기는 소프트 삭제이며 인증 캐시 항목을 바로 지운다.
- 도구 표면은 ai.siglens.io 에이전트와 같은 실행기·스펙을 쓰되 서버 비용을 쓰지 않는다: `web_search`(서버 검색 키)는 내보내지 않고, `get_news`의 서버 키 적재·분석 갱신은 끄고 저장된 기사만 돌려준다. 결과 상한은 API 전용 값이며 잘리면 `meta.truncated`가 붙는다. 노출 목록은 `src/app/api/v1/publicApiTools.ts`가 단일 출처다.
- `run_fresh_analysis`는 에이전트 구현(서버 키)이 아니라 **사용자 BYOK 키 전용** 구현(`src/app/api/v1/runByokFreshAnalysis.ts`)으로 간다. `model` 인자(없으면 계정 화면의 "API 기본 모델" `users.api_default_model`, 둘 다 없으면 400 `model_required`)를 정한 뒤: (1) 공유 분석 캐시만 확인 — 적중이면 LLM 미호출·`ai` 한도 미소비로 `meta.source: "cache"`; (2) 미스면 그 모델 provider의 사용자 키가 필수(없으면 400 `byok_key_required { provider }`, 서버 키 fallback 없음), `ai` 버킷(회원 단위, 숫자는 `publicApi.ts`) 소비 후 사용자 키로 생성; (3) provider의 키 거절·한도 오류는 502 `provider_error { provider, status }`.
- core는 `free`·`member` 등급 모델이거나 `pro` tier면 사용자 키를 무시하고 서버 키를 고른다. 그래서 생성은 `byok` 등급 모델만 되고(`api_default_model`도 그 모델만 저장할 수 있다), core에 넘기는 tier는 `pro`를 `member`로 내린다(`shared/lib/byokOnly.ts`). `free`/`member` 등급 모델은 캐시 적중 읽기만 된다.
- 수용한 예외: 처음 보는 심볼의 회사명 한글 번역(`getAssetInfo`의 lazy 번역)은 서버 Gemini 키로 나간다 — 심볼당 최초 1회, 결과는 전 사용자 공유, 웹·데이터 도구도 같은 경로. 공개 API 호출이 그 번역을 먼저 일으킬 수는 있어도 사용자별 비용 경로가 아니다.
- 생성이 시작되면(모든 사전 검사 통과 후) `POST /api/v1/tools/run_fresh_analysis`는 200 `application/json`을 먼저 열고 `HEARTBEAT_INTERVAL_MS`(SSE 라우트와 같은 값)마다 공백 한 바이트를 흘리다가 최종 JSON을 쓴다 — 30~250초 침묵이 Cloudflare Proxy Read Timeout(125.9초 실측)에 끊기지 않게 한다. 시작 뒤 실패는 상태가 200으로 확정돼 본문의 `{ error }`로 나간다. 캐시 적중과 사전 오류는 일반 상태·본문이다. 클라이언트가 끊으면 스트림만 닫힌다 — 생성은 core의 공유 생성(`dedupeInFlight`: 사이트·에이전트·다른 호출이 같은 캐시 키로 공유)이라 취소하지 않고 끝까지 돌며, 사용자 키로 과금되고 공유 캐시를 채운다(슬롯은 생성이 끝나면 반납). 도구 마감(`TOOL_TIMEOUT_MS.expensive`)은 **응답만** 닫는다 — 스트림 시작 전에 마감이 오면 504 `tool_timeout`/`aborted`, 시작 뒤에는 이미 200이 나갔으므로 200 본문의 `{ error: tool_timeout }`(또는 `aborted`)다. 생성 자체의 상한이 아니다. 이 라우트에는 `maxDuration` 설정이 없다(SSE 라우트도 없다). 생성 응답에는 `data` 버킷 헤더와 함께 소비한 `ai` 버킷 상태가 `X-RateLimit-AI-Limit/Remaining/Reset`으로 실린다(캐시 적중은 `ai`를 읽지 않아 없다).
- API 기본 로케일은 앱 기본(`ko`)이다 — 캐시 키 접미가 없는 웹 분석과 같은 항목을 읽으려는 것이며 `X-Siglens-Locale`로 바꾼다.
- 분석 본문은 세션 쿠키를 읽지 않는 함수(`entities/{analysis,news-article,options-chain}/server/*Runner.ts`)로 추출돼 쿠키 액션과 공개 API가 공유한다. 주체(`userId`·`tier`·`userApiKey`)와 BYOK 전용 여부는 호출부가 넘긴다.
- 한도는 회원 단위 고정 창(분·일, 키를 폐기·재발급하거나 돌려써도 같은 카운터)이며 숫자는 `src/shared/config/publicApi.ts` 한 곳에 있다. 한도 저장소(Redis) 장애는 fail-open이 아니라 503이다.
- 계정 화면에서 키를 만들고 폐기하며 API 기본 모델(등록한 BYOK provider의 모델만)을 고른다. `GET /api/v1/skill`(인증 없음)이 도구 스펙에서 생성한 `SKILL.md`를 내려준다.

---

## Free Analysis Tier Gating

`@y0ngha/siglens-core` 0.35.0부터 기술 분석 응답 자체에 timeframe·정보 깊이 게이팅을
적용한다. core가 게이팅 정책의 단일 진실 공급원이며, 앱은 비활성 컨트롤·잠금 티저 같은
사용성 계층만 담당한다.

### 핵심 타입 (core exports)

```typescript
type Tier = 'free' | 'member' | 'pro';
type TierInfoDepth =
    | 'direction' | 'summary' | 'partial_detail' | 'full_detail'
    | 'entry' | 'stoploss' | 'target' | 'confidence';

interface FilteredAnalysisResult {
    result: AnalysisResponse;
    /** tier가 허용하지 않아 result에서 제거된 TierInfoDepth 조각 목록. */
    lockedInfoDepth: readonly TierInfoDepth[];
}
```

### TIER_CONFIG / 게이팅 함수 (core exports)

- `TIER_CONFIG.timeframes`: tier별 허용 timeframe. `free`는 `1Day`만, `member`/`pro`는
  분·시간을 포함한 전체 등록 timeframe
- `TIER_CONFIG.infoDepth`: tier별 허용 정보 깊이. `free`는 `direction`(trend)과
  `summary`만, `member`/`pro`는 `partial_detail`/`entry`/`stoploss`/`target`/
  `full_detail`/`confidence`를 포함한 전체 깊이
- `isTimeframeAllowed(tier, timeframe)`: 제출·캐시읽기·정적 peek·폴링 네 경로가 모두
  공유하는 단일 timeframe 게이트
- `filterAnalysisResult(result, tier, config?)`: 원본 분석에서 tier가 허용하지 않는
  필드를 `null`로 치환하고, 제거된 필드 목록을 담은 `FilteredAnalysisResult`
  (`result` + `lockedInfoDepth`)를 반환한다

### 앱 측 소비 지점

- `src/app/api/analysis/stream/route.ts`(technical) 및 `src/entities/*/actions/run*Action.ts`:
  호출자 tier를 해석해 core의 `run*` 함수에 전달한다. tier 해석 실패 시 항상 `free`로 fail-closed 처리한다(잠재적 상위 tier로
  오인해 잠긴 상세를 노출하는 쪽보다 안전).
- `src/views/symbol/hooks/useAnalysis.ts`: `lockedInfoDepth`를 상태로 보관한다.
  free 호출자가 캐시/폴링 결과에서 `lockedInfoDepth`가 비어 있는 구버전(롤링 배포 중)
  응답을 받으면 안전 기본값(전체 잠금)으로 대체하고, member/pro 호출자가 같은 구버전
  응답에서 `lockedInfoDepth` 필드 자체가 없으면 빈 배열로 기본값 처리한다.
- `src/widgets/analysis/AnalysisPanel.tsx`: `lockedInfoDepth.length > 0`만으로
  리스크 배지·매매 전략·주요 레벨을 SSR부터 숨기고 회원가입 유도 티저를 그 자리에
  렌더한다. tier hydration 완료 여부에는 의존하지 않으므로, 크롤러를 포함한 첫 SSR
  페인트에서도 실제 값을 노출하지 않는다.

---

## Signal Detection

Market signal detection logic is exported by `@y0ngha/siglens-core` and consumed by the `/market` dashboard.

### Types (core exports)

- `Signal` — `{ type, direction: 'bullish'|'bearish', phase: 'confirmed'|'expected', detectedAt }`
- `TrendState` — `'uptrend' | 'downtrend' | 'sideways'`
- `StockSignalResult` — per-stock result including price, changePercent, trend, and raw signals
- `SectorSignalsResult` — aggregate payload (computedAt + stocks[])

### Modules

- `trend.ts` — `classifyTrend(bars, indicators): TrendState` using EMA20 slope over 20 bars (±3% threshold)
- `confirmed.ts` — 8 detectors: RSI oversold/overbought, Golden/Death cross, MACD bullish/bearish cross, Bollinger lower bounce / upper breakout
- `anticipation.ts` — 8 detectors: RSI regular divergence (bullish/bearish), MACD histogram convergence (bullish/bearish), Bollinger squeeze (bullish/bearish), Support/Resistance proximity (bullish/bearish)
- `index.ts` — `detectSignals(bars, indicators)` aggregator

### Key Constants (core exports)

- `CROSS_LOOKBACK_BARS = 3` — max bar distance to accept golden/death/MACD cross as recent
- `DIVERGENCE_LOOKBACK_BARS = 20`, `DIVERGENCE_FRESHNESS_BARS = 5`, `PIVOT_WINDOW = 2`
- `HISTOGRAM_CONVERGENCE_BARS = 5`
- `SQUEEZE_LOOKBACK_BARS = 120`, `SQUEEZE_PERCENTILE = 0.1`, `SQUEEZE_PCT_B_THRESHOLD = 0.5`
- `TREND_SLOPE_LOOKBACK = 20`, `TREND_SLOPE_THRESHOLD = 0.03`
- `SR_PROXIMITY_PCT = 0.02`, `SR_APPROACH_LOOKBACK = 5`

### Trend Gate (Strict Mode)

Anticipation signals are NOT gated at the domain level. The UI applies a strict-mode filter:
- Strict ON + `expected` bullish → only visible when `trend !== 'uptrend'`
- Strict ON + `expected` bearish → only visible when `trend !== 'downtrend'`
- Strict OFF → all signals visible
- Confirmed signals → always visible
