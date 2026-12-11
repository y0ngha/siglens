import {
    currencyForSymbol,
    getDescriptor,
} from '@/shared/config/marketProfile/registry';
import type {
    MarketProfileId,
    PriceFormatConfig,
} from '@/shared/config/marketProfile/types';
import { INTL_LOCALE, type Locale } from '@/shared/i18n/locales';
import { cachedNumberFormat } from '@/shared/lib/intlFormatCache';

type PriceSign = '+' | '';
type PriceArrow = '▲' | '▼';
/** `shared.lib.priceMove` 키. */
type PriceArrowLabelKey = 'up' | 'down';

export interface PriceChangeDisplay {
    isUp: boolean;
    sign: PriceSign;
    colorClass: string;
    arrow: PriceArrow;
    arrowLabelKey: PriceArrowLabelKey;
}

export function formatUsdPrice(price: number): string {
    return price.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

/**
 * 기호를 붙인 금액(`$154.20`, `-$0.03`). 음수 부호는 기호 앞에 오고(`$-0.03`이 아니다) 소수는 둘째 자리로 맞춘다.
 * 기호가 비어 있고 자릿수도 정하지 않았으면(지수 포인트) 숫자만 `formatUsdPrice`로 낸다. `fractionDigits`를 넘기면 기호가 없어도
 * 그 자릿수로 고정하고(`773.80`) 원화처럼 소수가 없는 통화는 0을 넘긴다.
 */
export function formatPrefixedMoney(
    value: number,
    prefix: string,
    fractionDigits?: number
): string {
    // 자릿수를 따로 정하지 않았고 기호도 없으면(지수 포인트) 끝자리 0을 접는 기본 표기다.
    if (prefix === '' && fractionDigits === undefined)
        return formatUsdPrice(value);
    const digits = fractionDigits ?? 2;
    // 센트 경계(150.005)에서 `toLocaleString` 자체 반올림은 이진 부동소수 때문에 1센트 어긋난다. 상대 epsilon만큼
    // 밀어 올린 뒤 먼저 센트로 맞추고, 문자열 변환은 이미 맞춘 값에만 쓴다(`roundMoney`와 같은 규칙, NC-2).
    // 원화처럼 소수 단위가 없는 통화는 `fractionDigits`를 0으로 넘긴다(`currencyFractionDigits`).
    const scale = 10 ** digits;
    const cents =
        Math.round(Math.abs(value) * (1 + Number.EPSILON) * scale) / scale;
    const body = cents.toLocaleString('en-US', {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
    });
    // 반올림하면 0이 되는 음수(-0.001)는 `-$0.00`이 아니라 `$0.00`이다.
    const negative = value < 0 && Number(body.replaceAll(',', '')) !== 0;
    return `${negative ? '-' : ''}${prefix}${body}`;
}

/**
 * Fraction digits for a currency amount. KRW has no minor unit (원화는
 * 소수점을 쓰지 않는다); every other currency in this app is priced in USD
 * cents (2 decimals). Single source for the `currency === 'KRW' ? 0 : 2`
 * rule — promoted here after it was duplicated across 5+ call sites.
 */
export function currencyFractionDigits(currency: string): number {
    return currency === 'KRW' ? 0 : 2;
}

// "$123.45" 형식 (Intl currency style, 소수점 2자리 고정).
const USD_CURRENCY_FORMATTER = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});

export function formatUsdCurrency(price: number): string {
    return USD_CURRENCY_FORMATTER.format(price);
}

// "US$1.2조" 형식 (시가총액/현금흐름 등 큰 금액). 포매터 생성은 비싸므로
// 모듈 스코프에 한 번만 만든다 — 렌더마다 new Intl.NumberFormat 금지.
/**
 * 로케일별 캐시.
 *
 * 예전에는 `'ko-KR'` 고정이었다 — `notation: 'compact'`가 **로케일 단위 체계**를
 * 쓰기 때문에, `/en/AAPL`의 시가총액이 `US$3.5조`로 나갔다(`조`는 한국어 단위다).
 * 영어는 `$3.5T`, 일본어는 `$3.5兆`, 중국어는 `$3.5万亿`가 맞다.
 *
 * 포매터 생성은 비싸므로 렌더마다 만들지 않고 캐시한다.
 */
function compactFormatter(
    locale: Locale,
    currency: 'USD' | 'KRW'
): Intl.NumberFormat {
    return cachedNumberFormat(INTL_LOCALE[locale], {
        notation: 'compact',
        style: 'currency',
        currency,
        currencyDisplay: currencyDisplayFor(currency),
        // 최소 자릿수를 반드시 명시한다. 생략하면 구버전 엔진(Chrome ≤130 — 네이버 앱
        // 웹뷰 128, 삼성 인터넷 28)은 USD 기본 최소 2를 최대 1로 깎아 `US$3152.0만`을,
        // 서버(Node 24)와 최신 브라우저는 compact 기본 최소 0으로 `US$3152만`을 내서
        // 뉴스·재무제표 탭이 React #418(서버 텍스트 불일치)로 깨졌다.
        minimumFractionDigits: 0,
        maximumFractionDigits: 1,
    });
}

/**
 * 원화 기호는 `narrowSymbol`로 고정한다. 기본(`symbol`)이면 구버전 엔진의 zh CLDR이
 * 전각 `￦`을, 서버와 최신 브라우저가 `₩`을 내서 `/zh` 국내 종목 페이지가 하이드레이션
 * 불일치로 깨진다. ko·en·ja에서는 두 값의 출력이 같다. 달러는 `symbol`을 유지한다 —
 * `narrowSymbol`이면 ko의 `US$`가 `$`로 바뀐다.
 */
function currencyDisplayFor(
    currency: 'USD' | 'KRW'
): 'symbol' | 'narrowSymbol' {
    return currency === 'KRW' ? 'narrowSymbol' : 'symbol';
}

/**
 * 통화 금액(비축약) 포매터 — 로케일별 캐시.
 *
 * `FutureDirectionCard`가 같은 모양의 `'ko-KR'` 고정 테이블을 따로 갖고 있었다.
 * 축약 포매터와 같은 결함이라 여기로 합친다.
 */
export function formatCurrencyForSymbol(
    value: number,
    symbol: string,
    locale: Locale
): string {
    const currency = currencyForSymbol(symbol) === 'KRW' ? 'KRW' : 'USD';
    return cachedNumberFormat(INTL_LOCALE[locale], {
        style: 'currency',
        currency,
        currencyDisplay: currencyDisplayFor(currency),
        // 원화는 소수점을 쓰지 않는다.
        maximumFractionDigits: currencyFractionDigits(currency),
    }).format(value);
}

/**
 * 통화를 **직접 받는** compact 포매터.
 *
 * `formatCompactCurrency`는 심볼에서 통화를 유도하는데, 재무제표·이벤트
 * 캘린더는 통화를 이미 알고 심볼이 없다. 그 두 곳이 각자 `'ko-KR'`/`'en-US'`
 * 고정 테이블을 갖고 있었고, 그래서 `/en`이 `US$4.7조`를, ko가 `₩333T`를
 * 냈다 — 서로 반대 방향으로 틀린 같은 결함이다.
 */
export function formatCompactAmount(
    value: number,
    currency: 'USD' | 'KRW',
    locale: Locale
): string {
    return compactFormatter(locale, currency).format(value);
}

/**
 * 임의 ISO 4217 통화로 축약 표기한다. USD·KRW는 기존 축약 포매터를 그대로 써 다른 카드와
 * 표기가 같고, 그 밖의 통화(ADR의 본국 통화 TWD·JPY 등)는 `currencyDisplay: 'code'`로
 * 통화 코드를 붙인다 — 기호는 `$`를 쓰는 통화(CAD·AUD·TWD…)끼리 서로 헷갈리고 엔진별
 * CLDR 차이로 하이드레이션 불일치도 낼 수 있지만, 코드는 항상 같고 모호하지 않다.
 *
 * 형식이 잘못된 코드(`Intl`이 `RangeError`를 던지는 값)는 `null`을 돌려준다 — 호출부가
 * 상장 통화 포매터로 폴백하도록 맡긴다. 소수 자릿수는 `compactFormatter`와 같은
 * 하이드레이션 사유로 명시한다.
 */
export function formatCompactInCurrency(
    value: number,
    isoCurrency: string,
    locale: Locale
): string | null {
    const currency = isoCurrency.trim().toUpperCase();
    if (currency === 'USD' || currency === 'KRW') {
        return formatCompactAmount(value, currency, locale);
    }
    try {
        return cachedNumberFormat(INTL_LOCALE[locale], {
            notation: 'compact',
            style: 'currency',
            currency,
            currencyDisplay: 'code',
            minimumFractionDigits: 0,
            maximumFractionDigits: 1,
        }).format(value);
    } catch (error) {
        if (error instanceof RangeError) return null;
        throw error;
    }
}

/**
 * 시가총액·현금흐름 같은 큰 금액을 통화 기호와 함께 축약 표기한다.
 *
 * **통화는 심볼에서 유도한다.** 예전에는 USD로 고정돼 있어서, 국내 상장 종목의 원화
 * 금액이 `시가총액 US$1802.5조`·`목표 주가 US$450,000`처럼 나갔다 — 같은 사이트가
 * 차트 탭에서는 `₩274,500`으로 표시하는 값이다. 금융 정보라 표기 오류의 대가가 크고,
 * 그 페이지들은 색인 대상이다.
 *
 * 심볼을 받는 이유: 호출부는 어차피 심볼을 들고 있고, 통화 판정은 `currencyForSymbol`
 * (`shared/config/marketProfile/registry.ts`) 한 곳에서만 이뤄진다 — `getDescriptor`가
 * 읽는 REGISTRY가 3개 프로필 전체를 exhaustive하게 갖고 있는 유일한 소스라, 새 호출부가
 * 생겨도 그 함수를 호출하기만 하면 자동으로 맞는다(형상 판정이라 조회도 async도 필요 없다).
 */
export function formatCompactCurrency(
    value: number,
    symbol: string,
    // 기본값을 두지 않는다 — 두면 호출부에서 빠져도 컴파일이 통과하고, 그
    // 카드만 조용히 한국어 단위(`조`)로 되돌아간다.
    locale: Locale
): string {
    return compactFormatter(
        locale,
        currencyForSymbol(symbol) === 'KRW' ? 'KRW' : 'USD'
    ).format(value);
}

/**
 * 임의 ISO 4217 통화로 비축약 금액을 표기한다 — EPS처럼 축약하면 의미가 사라지는 주당 금액용.
 * USD·KRW는 기존 표기(`$`·`₩`)를 그대로 쓰고, 그 밖의 통화는 `currencyDisplay: 'code'`로
 * 통화 코드를 붙인다(`formatCompactInCurrency`와 같은 사유). 소수 자릿수는
 * `currencyFractionDigits`를 따르며(원화 0, 그 외 2) 하이드레이션 일치를 위해 최소·최대를
 * 함께 명시한다.
 *
 * 형식이 잘못된 코드(`Intl`이 `RangeError`를 던지는 값)는 `null`을 돌려준다 — 호출부가
 * 상장 통화로 폴백하도록 맡긴다.
 */
export function formatInCurrency(
    value: number,
    isoCurrency: string,
    locale: Locale
): string | null {
    const currency = isoCurrency.trim().toUpperCase();
    const digits = currencyFractionDigits(currency);
    const currencyDisplay =
        currency === 'USD' || currency === 'KRW'
            ? currencyDisplayFor(currency)
            : 'code';
    try {
        return cachedNumberFormat(INTL_LOCALE[locale], {
            style: 'currency',
            currency,
            currencyDisplay,
            minimumFractionDigits: digits,
            maximumFractionDigits: digits,
        }).format(value);
    } catch (error) {
        if (error instanceof RangeError) return null;
        throw error;
    }
}

/**
 * Number of significant digits to preserve after the leading zeros when
 * formatting a sub-1 price (e.g. $0.000123 → 4 sig-figs → 8 decimal places).
 * Kept as a named constant so the intent is self-documenting and the value is
 * easy to change in one place.
 */
const DYNAMIC_DECIMAL_SIGNIFICANT_OFFSET = 4;

/**
 * Hard ceiling on decimal places. Prevents absurdly long fraction strings for
 * extremely small values (e.g. $0.0000000000001 → capped at 12).
 */
const MAX_DYNAMIC_DECIMAL_PLACES = 12;

/** Decimal places for a value under the dynamic-by-magnitude rule. */
export function dynamicDecimals(value: number): number {
    // 비유한값(NaN/Infinity) 방어: log10 경로가 NaN을 반환하면 formatPrice가
    // Intl.NumberFormat에 NaN fraction-digits를 넘겨 RangeError를 던진다.
    if (!Number.isFinite(value)) return 2;
    const abs = Math.abs(value);
    // Single guard covers both >= 1 and >= 1000 (same result, so >= 1000 was dead).
    if (abs >= 1) return 2;
    if (abs === 0) return 2;
    const leadingZeros = Math.floor(-Math.log10(abs));
    return Math.min(
        leadingZeros + DYNAMIC_DECIMAL_SIGNIFICANT_OFFSET,
        MAX_DYNAMIC_DECIMAL_PLACES
    );
}

/** Format a price as currency, applying the descriptor's precision rule. */
export function formatPrice(value: number, spec: PriceFormatConfig): string {
    const digitsOf = (): number => {
        if (spec.precision.kind === 'fixed') return spec.precision.digits;
        return spec.precision.kind === 'integer' ? 0 : dynamicDecimals(value);
    };
    const digits = digitsOf();
    return cachedNumberFormat(spec.locale, {
        style: 'currency',
        currency: spec.currency,
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
    }).format(value);
}

/** {@link formatSignedPercent}의 기본 소수 자릿수. */
const DEFAULT_SIGNED_PERCENT_DIGITS = 1;

/**
 * "+12.3%" / "-4.5%" — 기본 소수 1자리의 부호 있는 퍼센트.
 * `fractionDigits`로 자릿수를 바꾼다(예: 2자리면 평균 0.36%가 0.4%로 뭉개지지 않는다).
 *
 * 부호는 반올림한 값으로 정한다. 원값으로 정하면 `-0.001`이 `-0.00%`로 찍힌다.
 * 반올림해서 0이 되면 0과 똑같이 `+0.0%`로 낸다(음의 0 금지).
 */
export function formatSignedPercent(
    value: number,
    fractionDigits = DEFAULT_SIGNED_PERCENT_DIGITS
): string {
    // 반올림 결과가 `-0`이어도 `-0 >= 0`은 참이고 `(-0).toFixed`는 `"0.00"`이라 `+0.00%`가 된다.
    const rounded = Number(value.toFixed(fractionDigits));
    const sign = rounded >= 0 ? '+' : '';
    return `${sign}${rounded.toFixed(fractionDigits)}%`;
}

/**
 * "+$12.34" / "-$12.34" — signed USD delta with dynamic-by-magnitude decimals
 * (sub-$1 safe via dynamicDecimals, e.g. "+$0.00012345" for a sub-cent
 * position). Companion to formatSignedPercent for delta displays like
 * unrealized P&L, where formatUsdCurrency's fixed 2dp would flatten small
 * tokens to "$0.00".
 */
export function formatSignedUsd(value: number): string {
    const sign = value >= 0 ? '+' : '-';
    const digits = dynamicDecimals(value);
    const magnitude = Math.abs(value).toLocaleString('en-US', {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
    });
    return `${sign}$${magnitude}`;
}

/**
 * "+₩1,250,000" / "-$12.34" — currency-aware counterpart to `formatSignedUsd`
 * for signed delta displays (e.g. unrealized P&L). Currency is derived from
 * the symbol via `currencyForSymbol` — the same single source `formatAmount`
 * (`widgets/portfolio-position/utils/buildingPriceFormat.ts`) and
 * `PortfolioChip` use, so a hardcoded `$` doesn't leak onto KR-equity
 * symbols (`005930.KS`). KRW has no fractional digits (원화 호가 관례,
 * `KR_EQUITY_DESCRIPTOR.priceFormat.precision`); non-KRW delegates to
 * `formatSignedUsd` for its existing dynamic-by-magnitude precision.
 */
export function formatSignedAmount(value: number, symbol: string): string {
    if (currencyForSymbol(symbol) === 'KRW') {
        const sign = value >= 0 ? '+' : '-';
        const magnitude = Math.abs(value).toLocaleString('en-US', {
            maximumFractionDigits: currencyFractionDigits('KRW'),
        });
        return `${sign}₩${magnitude}`;
    }
    return formatSignedUsd(value);
}

/**
 * 부호 → 텍스트 색. ≥0이면 성공, <0이면 위험 — AA 텍스트 변형 토큰(DESIGN.md §AA),
 * `chart-*`는 그래픽 전용이라 쓰지 않는다. 0을 중립색으로 칠해야 하는 곳(3상태)은
 * 이 함수가 아니라 호출부에서 따로 분기한다.
 */
export function signColorClass(value: number): string {
    return value >= 0 ? 'text-ui-success-text' : 'text-ui-danger-text';
}

/** 지수 심볼의 접두 문자(`^GSPC`, `^KS11`, `^VIX`). */
const INDEX_SYMBOL_PREFIX = '^';

/**
 * 시세 카드에서 가격 앞에 붙일 통화 기호를 고른다.
 *
 * 지수 값은 **통화가 아니라 포인트**다 — `S&P 500 $6,740`·`KOSPI ₩2,650`·`VIX $18.3`은
 * 달러·원으로 읽혀 틀린 말이다. 공급자 심볼이 `^`로 시작하면(지수) 기호를 붙이지 않는다.
 * 환율(`KRW=X`)과 ETF·종목은 그 시장의 통화로 표시한다.
 *
 * @param providerSymbol - 시세 공급자 심볼(`IndexTicker.fmpSymbol`). 지수는 `^…`.
 * @param scopeCurrency - 시장 범위의 통화 기호(`DashboardScope.currencySymbol`).
 */
export function quotePrefixFor(
    providerSymbol: string,
    scopeCurrency: string
): string {
    return providerSymbol.startsWith(INDEX_SYMBOL_PREFIX) ? '' : scopeCurrency;
}

export function formatPriceChange(percent: number): PriceChangeDisplay {
    const isUp = percent >= 0;
    return {
        isUp,
        sign: isUp ? '+' : '',
        colorClass: signColorClass(percent),
        arrow: isUp ? '▲' : '▼',
        // `shared.lib.priceMove` **키**다 — 소비 컴포넌트가 `t()`로 푼다.
        arrowLabelKey: isUp ? 'up' : 'down',
    };
}

/**
 * Resolve the number of price decimals for a market profile.
 *
 * fixed/integer descriptors are static; dynamic (crypto) derives significant
 * digits from the latest close magnitude so sub-cent tokens aren't flattened.
 *
 * Placed in priceFormat (rather than widgets/) because it is a pure function
 * that depends only on shared/config/marketProfile and dynamicDecimals — no
 * React or widget graph dependency. Co-locating with dynamicDecimals keeps
 * related price-formatting utilities together and allows shared/ consumers to
 * import it without a cross-layer violation.
 *
 * @param marketProfile - The market profile id (e.g. 'us-equity', 'crypto').
 * @param lastClose - The most recent close price; used only for 'dynamic-by-magnitude'
 *   precision. Defaults to 1 (returns 2 decimals) when undefined.
 */
export function resolvePriceDecimals(
    marketProfile: MarketProfileId,
    lastClose: number | undefined
): number {
    const precision = getDescriptor(marketProfile).priceFormat.precision;
    if (precision.kind === 'fixed') return precision.digits;
    if (precision.kind === 'integer') return 0;
    return dynamicDecimals(lastClose ?? 1);
}
