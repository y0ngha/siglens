import 'server-only';
import {
    detectEarlySessionEnd,
    type BarsData,
    type EarlySessionEnd,
    type MarketSessionSpec,
    type Timeframe,
} from '@y0ngha/siglens-core';

/**
 * 봉 데이터 객체별 판정. 메모리 봉 캐시(`getCachedBarsWithIndicators`)는 TTL 동안 같은 객체를 주므로 봉을 한 번 읽을 때
 * 한 번만 판정한다. 판정은 봉마다 거래소 현지 시각을 구하는 동기 계산이라, 봉이 많은 분봉을 재조회마다 다시 돌리지 않는다.
 * 키가 약한 참조라 봉이 캐시에서 빠지면 판정도 함께 사라진다.
 */
const readings = new WeakMap<BarsData, EarlySessionEnd | null>();

/**
 * 이 봉들이 정규장 마감 전에 끝나는가(core `detectEarlySessionEnd`). `null`이면 알릴 것이 없다.
 *
 * `now`는 이 봉 객체를 처음 판정한 때다. 판정은 `now`로 어느 세션이 끝났는지 가르므로, 같은 봉이라도 오늘 마감 전에는
 * 오늘을 빼고 마감 뒤에는 넣는다(세션 수, "대부분" 문구, 세션이 적으면 `null` 여부까지 달라질 수 있다). 메모리 캐시가 같은
 * 봉 객체를 주는 동안 처음 판정을 다시 쓰므로, 마감보다 늦어지는 폭은 길어야 그 캐시 항목의 수명(`barsMemoryTtlSeconds`)이다.
 */
export function readEarlySessionEnd(
    data: BarsData,
    timeframe: Timeframe,
    session: MarketSessionSpec,
    now: Date
): EarlySessionEnd | null {
    const known = readings.get(data);
    if (known !== undefined) return known;
    const reading = detectEarlySessionEnd(data.bars, timeframe, session, now);
    readings.set(data, reading);
    return reading;
}
