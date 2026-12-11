import type { QuoteRow } from '@/entities/market-article/model';
import { LOCALE_HREFLANG, type Locale } from '@/shared/i18n/locales';
import { quotePrefixFor } from '@/shared/lib/priceFormat';
import { IndexCard } from '@/widgets/dashboard/ui/market-summary/IndexCard';
import { INDEX_GRID_CLASS } from '@/widgets/dashboard/utils/marketGridClasses';
import { toIndexCardData } from '../lib/toIndexCardData';

interface IndexCardGridProps {
    readonly rows: readonly QuoteRow[];
    readonly locale: Locale;
    /** 가격의 소수 자릿수 고정. 선물 카드처럼 `773.8`과 `819.05`가 섞여 보이면 안 되는 묶음에 넘긴다. */
    readonly priceFractionDigits?: number;
}

/**
 * 지수 카드 묶음. 대시보드(`/market`)와 같은 `IndexCard`를 그대로 쓴다(`UX.md#UX-11`). 카드는 화면 로케일을 따라
 * 이름과 문구가 바뀌므로, 한국어 본문(`lang="ko"`) 안에서도 이 묶음만 화면 로케일 `lang`을 달아 언어 표시가 맞게 한다.
 * 지수 값은 포인트라 통화 기호를 붙이지 않는다(`quotePrefixFor`가 `^` 심볼을 가른다).
 */
export function IndexCardGrid({
    rows,
    locale,
    priceFractionDigits,
}: IndexCardGridProps) {
    return (
        <div lang={LOCALE_HREFLANG[locale]} className={INDEX_GRID_CLASS}>
            {rows.map(row => {
                const data = toIndexCardData(row);
                return (
                    <IndexCard
                        key={data.fmpSymbol}
                        data={data}
                        currencySymbol={quotePrefixFor(data.fmpSymbol, '$')}
                        tickerIsReadable={false}
                        hideTicker
                        priceFractionDigits={priceFractionDigits}
                    />
                );
            })}
        </div>
    );
}
