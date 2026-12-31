'use server';

/**
 * ⚠️ 인증 없이 호출 가능한 서버 액션이다. 등급은 세션에서만 풀고(`resolveCallerTier`, 실패하면 무료) 그 등급으로 거른
 * 분석 캐시만 읽는다 — 비회원의 응답에는 가격대가 실리지 않는다.
 *
 * **심볼마다 Next 캐시 항목을 만들지 않는다.** 누구나 아무 종목 형상의 문자열이나 보낼 수 있으므로, `unstable_cache`로 감싼
 * 읽기(`peekAnalysisStatic`, `isCryptoSymbolStatic`, `getAssetInfoStatic`)를 거치면 보낸 심볼마다 캐시 핸들러(Upstash)에
 * 새 항목이 생겨 저장소가 끝없이 늘 수 있다. 그래서 분석은 core `peekAnalysisCache`(Redis 읽기만)로 직접 읽고, 시장 판정은
 * 형상과 이미 캐시된 FMP 크립토 전체 목록(인스턴스 메모리와 Redis 한 키, `fmpCryptoMembership`)으로 하고, 시장 기대
 * 맥락은 시장을 넘겨 전역 사본 하나만 읽게 한다(`resolvePeekMarketOptions`). 상품 종류도 저장된 이름과 캐시된
 * 상장 유형만 읽는 `loadStoredInstrumentProfile`로 정한다.
 */

import {
    DEEPSEEK_V4_1_FLASH_MODEL,
    peekAnalysisCache,
    type Tier,
} from '@y0ngha/siglens-core';
import { resolveCallerTier } from '@/entities/auth/server/resolveCallerTier';
import { resolvePeekMarketOptions } from '@/entities/market-expectations/api/resolvePeekMarketOptions';
import { fmpCryptoMembership } from '@/entities/ticker/server/fmpCryptoMembership';
import { loadStoredInstrumentProfile } from '@/entities/ticker/server/loadInstrumentProfile';
import { DEFAULT_TIMEFRAME } from '@/shared/config/market';
import { benchmarkFor } from '@/shared/config/marketProfile/benchmark';
import { isKrEquitySymbol } from '@/shared/config/marketProfile/registry';
import type { MarketProfileId } from '@/shared/config/marketProfile/types';
import { isAdmissibleSymbolShape } from '@/shared/config/ticker';
import {
    HOME_WATCHLIST_DESKTOP_COUNT,
    HOME_WATCHLIST_MOBILE_COUNT,
} from '@/shared/config/watchlist';
import { redactDbErrorForLog } from '@/shared/db/redactDbErrorForLog';
import { DEFAULT_LOCALE, isLocale, type Locale } from '@/shared/i18n/locales';
import { withConcurrencyLimit } from '@/shared/lib/withConcurrencyLimit';
import { withTimeout } from '@/shared/lib/withTimeout';
import type { ChartConclusionPeek } from '../lib/chartConclusionPeek';
import { toChartConclusionPeek } from '../lib/toChartConclusionPeek';

/** 한 번에 받는 종목 수의 상한 — 홈 카드가 한 화면에 그리는 최대 행 수다. */
const MAX_SYMBOLS = Math.max(
    HOME_WATCHLIST_DESKTOP_COUNT,
    HOME_WATCHLIST_MOBILE_COUNT
);
/** 동시에 읽는 종목 수. */
const CONCURRENCY = 3;
/** 종목 하나를 기다리는 시간. 넘기면 그 행의 흐름만 비운다. */
const PEEK_TIMEOUT_MS = 2_000;

/** 클라이언트가 보낸 목록을 믿지 않는다 — 문자열이고 종목 형상인 것만, 대문자로, 겹침 없이, 상한까지. */
function sanitizeSymbols(symbols: unknown): string[] {
    if (!Array.isArray(symbols)) return [];
    const valid = symbols
        .filter(
            (symbol): symbol is string =>
                typeof symbol === 'string' && isAdmissibleSymbolShape(symbol)
        )
        .map(symbol => symbol.toUpperCase());
    return [...new Set(valid)].slice(0, MAX_SYMBOLS);
}

/**
 * 종목의 시장. 한국 종목은 형상으로, 크립토는 FMP 크립토 전체 목록에 있는지로 가른다. 비교 지수(`benchmarkFor`)가 분석
 * 캐시 키(`:bm=`)에 들어가므로 쓰는 쪽과 같은 시장이어야 적중한다.
 *
 * shortcut: `crypto_assets`에만 있고 FMP 목록에 없는 코인은 미국 주식으로 보아 비교 지수가 어긋나 흐름이 비는 것으로
 * 끝난다(틀린 단어를 보이지는 않는다). 그런 코인이 생기면 DB 크립토 목록 전체를 한 키로 캐시해 함께 본다.
 */
async function profileFor(symbol: string): Promise<MarketProfileId> {
    if (isKrEquitySymbol(symbol)) return 'kr-equity';
    return (await fmpCryptoMembership(symbol)) !== null
        ? 'crypto'
        : 'us-equity';
}

async function peekOutlook(
    symbol: string,
    locale: Locale,
    tier: Tier
): Promise<ChartConclusionPeek | null> {
    const profile = await profileFor(symbol);
    // 시장을 넘기면 프로필 캐시(`getAssetInfoStatic`)를 읽지 않는다. 스위치가 꺼져 있거나 맥락을 못 만들면 빈 옵션이다.
    const [marketOptions, instrument] = await Promise.all([
        resolvePeekMarketOptions(symbol, profile),
        loadStoredInstrumentProfile(symbol, profile),
    ]);
    // 차트 탭(`peekAnalysisStatic`)과 같은 키 입력(기본 시간대·기본 모델·추론 끔·호출자 등급·
    // 보유 구간 없음·요청 로케일·같은 비교 지수, 시장 맥락, 상품 종류)다. 읽기 전용이라 캐시가 없어도 새 분석을 만들지 않는다.
    const read = (keyTier: Tier) =>
        peekAnalysisCache(
            symbol,
            DEFAULT_TIMEFRAME,
            undefined,
            DEEPSEEK_V4_1_FLASH_MODEL,
            false,
            keyTier,
            undefined,
            undefined,
            locale,
            {
                benchmarkSymbol: benchmarkFor(profile, symbol)?.symbol,
                instrumentKind: instrument?.kind,
                ...marketOptions,
            }
        );
    // 회원 키가 비면 비회원 키를 읽는다(`peekChartConclusionForCaller`와 같다). 그 항목은 가격대가 가려져 추세만 남는다.
    const own = await read(tier);
    const hit = own ?? (tier === 'free' ? null : await read('free'));
    const outlook = hit === null ? null : toChartConclusionPeek(hit);
    return outlook?.trend ? outlook : null;
}

/**
 * 홈 "내 관심종목" 카드 행의 흐름과 가격대. 종목 목록을 받아 캐시된 분석의 추세와, 등급이 허용하면 저항선과 지지선을
 * 돌려준다.
 *
 * - 캐시만 읽는다(`peekAnalysisCache`). 캐시가 없거나 읽지 못하거나 늦으면 그 종목은 결과에서 빠지고, 행은
 *   흐름을 비운다. 보낸 심볼마다 Next 캐시 항목을 만들지 않는다(파일 머리 주석).
 * - 한 번에 카드 최대 행 수까지만 받고, 세 종목씩 읽으며, 종목마다 시간 제한을 둔다.
 * - 던지지 않는다(`SERVER.md#SA-1`) — 어떤 실패도 빈 결과다.
 *
 * @returns 심볼(대문자) → 추세와 가격대. 흐름이 있는 종목만 담는다.
 */
export async function peekCachedTrendsAction(
    symbols: readonly string[],
    locale: string
): Promise<Record<string, ChartConclusionPeek>> {
    try {
        const list = sanitizeSymbols(symbols);
        const resolvedLocale =
            typeof locale === 'string' && isLocale(locale)
                ? locale
                : DEFAULT_LOCALE;
        if (list.length === 0) return {};
        const tier = await withTimeout(
            resolveCallerTier('peekCachedTrends'),
            PEEK_TIMEOUT_MS,
            'free'
        );
        const settled = await withConcurrencyLimit(list, CONCURRENCY, symbol =>
            // 늦은 종목은 로그 없이 비운다. 흐름 한 단어는 선택 보강이고, 캐시 읽기가 느린 날 종목마다 경고가 쌓이면
            // 실제 실패(아래 rejected) 로그가 묻힌다.
            withTimeout(
                peekOutlook(symbol, resolvedLocale, tier),
                PEEK_TIMEOUT_MS,
                null
            )
        );
        return Object.fromEntries(
            settled.flatMap((result, index) => {
                const symbol = list[index];
                if (result.status === 'rejected') {
                    console.warn(
                        `[peekCachedTrends] ${symbol} 읽기 실패 — 흐름을 비운다`,
                        redactDbErrorForLog(result.reason)
                    );
                    return [];
                }
                return result.value === null ? [] : [[symbol, result.value]];
            })
        );
    } catch (error) {
        console.error(
            '[peekCachedTrends] 흐름 조회 실패:',
            redactDbErrorForLog(error)
        );
        return {};
    }
}
