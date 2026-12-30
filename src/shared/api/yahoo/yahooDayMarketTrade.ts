import 'server-only';
import { isE2EFakeMode } from '@/shared/api/e2eEnv';
import { toFiniteNumber } from '@/shared/api/fmp/toFiniteNumber';
import { getYahooClient } from '@/shared/api/yahoo/createYahooClient';
import { toIsoOrNull } from '@/shared/api/yahoo/yahooValues';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { isRecord } from '@/shared/lib/isRecord';
import { toYahooSymbol } from '@/shared/lib/yahooSymbol';

/** 데이장 마지막 체결. */
export interface YahooDayMarketTrade {
    price: number;
    timestampMs: number;
}

/**
 * yahoo-finance2의 옵션 타입에 없는 값이다. Yahoo는 이 값이 있을 때만 `marketState: OVERNIGHT`와
 * `overnightMarket*` 필드를 준다. 타입을 `object`로 둬야 초과 속성 검사에 걸리지 않는다.
 */
const OVERNIGHT_QUOTE_OPTIONS: object = { overnightPrice: true };

/**
 * 미국 종목의 데이장 마지막 체결(Yahoo `overnightMarketPrice`·`overnightMarketTime`). 필드가 없거나 값이 깨졌거나 조회가
 * 실패하면 `null`이고 던지지 않는다.
 *
 * 두 필드는 문서에 없고, 2026-12-30 데이장에 AAPL 등 다섯 종목을 직접 조회해 확인했다. 예고 없이 바뀔 수 있어 시각이 없으면 가격도 버리고,
 * 호출부(`loadDayMarketTrade`)가 체결 시각이 지금 데이장 안인지 다시 본다. 봉·지표·분석에는 섞지 않는다.
 *
 * 라이브러리는 모르는 옵션을 거절하므로 `validateOptions: false`, 모르는 결과 필드는 타입이 없으므로
 * `validateResult: false`로 받아 직접 좁힌다.
 */
export async function getYahooDayMarketTrade(
    symbol: string
): Promise<YahooDayMarketTrade | null> {
    if (isE2EFakeMode()) return null;
    try {
        const raw: unknown = await getYahooClient().quote(
            toYahooSymbol(symbol),
            OVERNIGHT_QUOTE_OPTIONS,
            { validateOptions: false, validateResult: false }
        );
        if (!isRecord(raw)) return null;
        const price = toFiniteNumber(raw.overnightMarketPrice);
        const tradedAt = toIsoOrNull(raw.overnightMarketTime);
        if (price === null || price <= 0 || tradedAt === null) return null;
        return { price, timestampMs: Date.parse(tradedAt) };
    } catch (error) {
        console.warn(
            '[yahooDayMarketTrade] failed',
            symbol,
            redactDbErrorForLog(error)
        );
        return null;
    }
}
