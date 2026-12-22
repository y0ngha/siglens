import { useTranslations } from 'next-intl';
import type { SessionClose } from '@/entities/bars/lib/sessionClose';
import { getDescriptor } from '@/shared/config/marketProfile/registry';
import type { MarketProfileId } from '@/shared/config/marketProfile/types';
import { useResolvedLocale } from '@/shared/i18n/useResolvedLocale';
import { cn } from '@/shared/lib/cn';
import { formatSessionMonthDay } from '@/shared/lib/formatSessionMonthDay';
import {
    formatPrice,
    formatPriceChange,
    formatSignedPercent,
} from '@/shared/lib/priceFormat';

/** 등락률 소수 자릿수. 차트 탭의 현재가 줄(`ChartQuoteLine`)과 같다. */
const CHANGE_FRACTION_DIGITS = 2;

interface SymbolHeaderPriceProps {
    close: SessionClose;
    marketProfile: MarketProfileId;
}

/**
 * 차트가 아닌 탭의 종목 머리에 크게 보이는 마지막 종가. 실시간 값이 아니므로 언제 종가인지 날짜를 함께 적는다.
 * 헤더 칩과 같은 세션 캐시에서 오는 값이라 시세 호출이 늘지 않는다.
 */
export function SymbolHeaderPrice({
    close,
    marketProfile,
}: SymbolHeaderPriceProps) {
    const t = useTranslations('views.symbol.headerPrice');
    const tMisc = useTranslations('shared.ui.misc');
    const locale = useResolvedLocale();
    const price = formatPrice(
        close.price,
        getDescriptor(marketProfile).priceFormat
    );
    // 부호·색·보합은 화면에 찍히는 반올림한 값으로 정한다(`-0.0005`가 하락색 `+0.00%`가 되지 않게).
    const changePercent =
        close.changePercent === null
            ? null
            : Number(close.changePercent.toFixed(CHANGE_FRACTION_DIGITS));
    const change =
        changePercent === null ? null : formatPriceChange(changePercent);
    return (
        <p
            data-symbol-header-price=""
            className="mt-1 flex flex-wrap items-baseline gap-x-2 px-4 whitespace-nowrap tabular-nums"
        >
            <span className="text-2xl font-semibold text-secondary-50">
                {price}
            </span>
            {changePercent !== null && change !== null && (
                <span
                    className={cn(
                        'text-sm font-medium',
                        changePercent === 0
                            ? 'text-secondary-300'
                            : change.colorClass
                    )}
                >
                    {changePercent === 0
                        ? tMisc('flatChange')
                        : formatSignedPercent(
                              changePercent,
                              CHANGE_FRACTION_DIGITS
                          )}
                </span>
            )}
            <time dateTime={close.date} className="text-xs text-secondary-400">
                {t('asOf', { date: formatSessionMonthDay(close.date, locale) })}
            </time>
        </p>
    );
}
