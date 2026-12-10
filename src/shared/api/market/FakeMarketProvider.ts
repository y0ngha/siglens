import type { Bar, GetBarsOptions, MarketQuote } from '@y0ngha/siglens-core';
import {
    MS_PER_SECOND,
    SECONDS_PER_DAY,
    SECONDS_PER_YEAR,
} from '@/shared/config/time';
import bars from '@e2e/fixtures/bars.json';
import type {
    QuoteSnapshot,
    SiglensMarketProvider,
} from './marketProvider.types';

// bars.json is authored to match the core Bar shape (time/open/high/low/close/volume).
const FIXTURE_BARS = bars as Bar[];

const SECONDS_PER_WEEK = SECONDS_PER_DAY * 7;

/**
 * 픽스처 봉을 "실행 시점보다 약 1년 전"으로 옮길 때의 이동량(초). 주 단위로만 옮긴다.
 *
 * 고정 날짜를 그대로 내보내면 core의 일봉 조회 창(2년)이 지나는 날부터 봉이 통째로 걸러져, 가격이 필요한
 * 화면(숏스퀴즈 점수·기술적 사실 요약·포지션 가격대)이 날짜만으로 사라진다. 마지막 봉이 늘 1년 전쯤이면 "이미 마감된
 * 지난 봉"이라는 픽스처의 원래 성격은 유지되고 창 밖으로 밀려나지 않는다. 주 단위로만 옮겨 요일 배치도 바뀌지 않는다.
 * 봉 시각에 맞춰 둔 다른 E2E 픽스처(분석 오버레이 좌표 — `e2eAnalysisStub`)도 같은 이동량으로 옮겨야 차트 범위 안에 남는다.
 */
export function fixtureTimeOffsetSeconds(
    fixture: readonly Bar[],
    nowMs: number
): number {
    const last = fixture.at(-1);
    if (last === undefined) return 0;
    const nowSec = Math.floor(nowMs / MS_PER_SECOND);
    const targetLast = nowSec - (nowSec % SECONDS_PER_DAY) - SECONDS_PER_YEAR;
    const weeks = Math.floor((targetLast - last.time) / SECONDS_PER_WEEK);
    return weeks * SECONDS_PER_WEEK;
}

/** E2E 봉 픽스처(`e2e/fixtures/bars.json`)의 현재 이동량 — 봉에 맞춘 다른 픽스처가 같은 값을 쓴다. */
export function e2eFixtureTimeOffsetSeconds(nowMs: number): number {
    return fixtureTimeOffsetSeconds(FIXTURE_BARS, nowMs);
}

/** 픽스처 봉의 시각만 `fixtureTimeOffsetSeconds`만큼 옮긴다. 값(OHLCV)과 봉 간격·요일은 그대로다. */
export function rebaseFixtureBars(
    fixture: readonly Bar[],
    nowMs: number
): Bar[] {
    const offset = fixtureTimeOffsetSeconds(fixture, nowMs);
    return fixture.map(bar => ({ ...bar, time: bar.time + offset }));
}

/**
 * E2E-only MarketDataProvider returning deterministic fixture data instead of
 * calling FMP. Reached only when E2E_TEST=1 (see getMarketDataProvider).
 */
export class FakeMarketProvider implements SiglensMarketProvider {
    async getBars(_options: GetBarsOptions): Promise<Bar[]> {
        return rebaseFixtureBars(FIXTURE_BARS, Date.now());
    }

    async getQuote(symbol: string): Promise<MarketQuote | null> {
        const last = FIXTURE_BARS.at(-1);
        if (last === undefined) return null;
        return {
            symbol,
            price: last.close,
            changesPercentage: 1.23,
            name: symbol,
        };
    }

    async getTodayBar(_symbol: string): Promise<Bar | null> {
        return null;
    }

    async getQuoteSnapshot(symbol: string): Promise<QuoteSnapshot> {
        const [quote, todayBar] = await Promise.all([
            this.getQuote(symbol),
            this.getTodayBar(symbol),
        ]);
        return { quote, todayBar };
    }
}
