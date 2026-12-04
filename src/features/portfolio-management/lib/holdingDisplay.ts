import { currencyForSymbol } from '@/shared/config/marketProfile/registry';
import { INTL_LOCALE, type Locale } from '@/shared/i18n/locales';
import { cachedNumberFormat } from '@/shared/lib/intlFormatCache';
import { trimTrailingZeros } from '@/shared/lib/trimTrailingZeros';

/** `useAssetLabel`이 돌려주는 조회 함수. 카탈로그에 없으면 `fallback`을 그대로 돌려준다. */
export type AssetLabelLookup = (symbol: string, fallback: string) => string;

/**
 * 보유종목의 표시명. 카탈로그 이름(ko는 한글명) → 저장된 회사명 → 심볼 순이다. 관심종목 행
 * (`watchlistDisplayName`)과 같은 규칙이라 두 화면에서 같은 종목이 같은 이름으로 보인다.
 */
export function holdingDisplayName(
    holding: { symbol: string; companyName: string | null },
    assetLabel: AssetLabelLookup
): string {
    return assetLabel(holding.symbol, holding.companyName ?? holding.symbol);
}

/** 정수부에 세 자리마다 쉼표를 넣는다. 네 로케일(ko·en·ja·zh) 모두 쉼표가 자릿수 구분자다. */
function groupThousands(integer: string): string {
    return integer.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** 그 로케일이 그 통화 앞에 붙이는 기호(ko의 `US$`, en의 `$`, 원화 `₩`). */
function currencyPrefix(currency: 'USD' | 'KRW', locale: Locale): string {
    const parts = cachedNumberFormat(INTL_LOCALE[locale], {
        style: 'currency',
        currency,
        currencyDisplay: currency === 'KRW' ? 'narrowSymbol' : 'symbol',
    }).formatToParts(0);
    return parts.find(part => part.type === 'currency')?.value ?? '';
}

/**
 * 저장된 평단(소수 문자열)을 통화 기호와 자릿수 쉼표를 붙여 보인다: `US$95.50`, `₩71,000`.
 *
 * 숫자로 바꾸지 않고 문자열 그대로 다룬다. 보유종목 값은 소수 8자리까지 정확히 저장되므로
 * `Intl.NumberFormat`을 거치면 코인의 1센트 미만 평단이 반올림돼 사라진다(`trimTrailingZeros` 참고).
 * 달러는 센트 두 자리를 늘 채우고(`95.5` → `95.50`, `150` → `150.00`), 그보다 긴 소수는 그대로 둔다.
 */
export function formatHoldingPrice(
    value: string,
    symbol: string,
    locale: Locale
): string {
    const currency = currencyForSymbol(symbol) === 'KRW' ? 'KRW' : 'USD';
    const [integer = '0', fraction = ''] = trimTrailingZeros(value).split('.');
    // 달러는 늘 센트 두 자리까지 보인다(`150` → `150.00`). 원화는 소수를 붙이지 않는다.
    const paddedFraction =
        currency === 'USD' && fraction.length < 2
            ? fraction.padEnd(2, '0')
            : fraction;
    const body = groupThousands(integer);
    return `${currencyPrefix(currency, locale)}${paddedFraction ? `${body}.${paddedFraction}` : body}`;
}
