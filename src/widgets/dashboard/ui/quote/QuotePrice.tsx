/**
 * 시세 카드의 가격 줄.
 */
import { useTranslations } from 'next-intl';
import { formatPrefixedMoney, formatUsdPrice } from '@/shared/lib/priceFormat';

interface QuotePriceProps {
    price: number;
    /** 가격 앞에 붙일 통화 기호. 시장마다 다르다. */
    currencySymbol: string;
    /** 소수 자릿수를 고정한다(`773.80`). 생략하면 끝자리 0을 접는다(`773.8`) — 같은 줄의 카드끼리 자릿수를 맞출 때만 넘긴다. */
    fractionDigits?: number;
}

/**
 * 통화 기호 + 포맷된 가격. 가격 0은 실제 시세가 아니라 조회 실패의 신호라(`hasMissingQuotes`)
 * `₩0`처럼 그리지 않고 `-`를 보인다.
 */
export function QuotePrice({
    price,
    currencySymbol,
    fractionDigits,
}: QuotePriceProps) {
    const t = useTranslations('widgets.dashboard');
    if (price === 0) {
        return (
            <p className="font-mono text-sm text-secondary-100 tabular-nums">
                <span aria-hidden="true">-</span>
                <span className="sr-only">{t('QuotePrice.unavailable')}</span>
            </p>
        );
    }
    return (
        <p className="font-mono text-sm text-secondary-100 tabular-nums">
            {fractionDigits === undefined ? (
                <>
                    {currencySymbol}
                    {formatUsdPrice(price)}
                </>
            ) : (
                formatPrefixedMoney(price, currencySymbol, fractionDigits)
            )}
        </p>
    );
}
