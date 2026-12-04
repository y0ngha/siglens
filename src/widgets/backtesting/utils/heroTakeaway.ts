import type { BacktestStats } from '@/entities/backtest-case/model';
import { PERCENT_DIGITS } from './percentText';

/**
 * 히어로 한 줄 요약의 갈래. 수익률이 계속 보유보다 높았나(`higher`/`lower`)와 가장 크게 떨어진 폭이 계속 보유보다
 * 작았나(`smaller`/`larger`)를 한 값으로 묶는다. 두 비교의 연결어("~지만", "~고")가 조합마다 달라서 조각을 잇지
 * 않고 갈래마다 문장 하나짜리 키를 고른다(I18N.md#I18-14).
 */
export type HeroTakeawayCase =
    | 'higherSmaller'
    | 'higherLarger'
    | 'lowerSmaller'
    | 'lowerLarger';

/** 화면에 찍히는 자릿수로 반올림한 값. 히어로와 카드가 찍을 때 쓰는 `PERCENT_DIGITS`와 같은 값이다. */
const printed = (value: number): number =>
    Number(value.toFixed(PERCENT_DIGITS));

/**
 * 화면에 이미 있는 숫자(포트폴리오 수익률·매일 평가 최대 낙폭과 계속 보유한 값)로 갈래를 정한다. 생성기가 낸 값을
 * 비교만 하고 새로 계산하지 않는다. 비교는 화면에 찍힌 반올림 값으로 한다(CONVENTIONS.md#CS-23): 원값으로 정하면
 * "+12.3% 대 +12.3%"를 두고 "높았고"라고 쓰게 된다. 반올림해서 같으면 AI 전략에 불리한 쪽으로 읽는다(수익률 같음은
 * `lower`, 낙폭 같음은 `larger`).
 */
export function heroTakeawayCase(stats: BacktestStats): HeroTakeawayCase {
    const { benchmarks } = stats;
    const higher =
        printed(stats.portfolioReturnPct) >
        printed(benchmarks.holdPortfolio.returnPct);
    // 낙폭은 음수다. 덜 떨어진 쪽이 절댓값이 작다.
    const smaller =
        Math.abs(printed(benchmarks.strategyMarkToMarketMaxDrawdownPct)) <
        Math.abs(printed(benchmarks.holdPortfolio.maxDrawdownPct));
    if (higher) return smaller ? 'higherSmaller' : 'higherLarger';
    return smaller ? 'lowerSmaller' : 'lowerLarger';
}
