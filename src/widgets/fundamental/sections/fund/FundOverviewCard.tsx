/**
 * 펀드 개요 표: 운용사, 총보수, 순자산처럼 이 펀드가 어떤 상품인지 말하는 값. 모르는 값의 줄은 그리지 않고, 한 줄도 없으면
 * 카드도 그리지 않는다.
 */
import { useTranslations } from 'next-intl';
import type { FundOverview } from '@/entities/fund-profile/model';
import { useResolvedLocale } from '@/shared/i18n/useResolvedLocale';
import { cn } from '@/shared/lib/cn';
import {
    formatCompactCurrency,
    formatCurrencyForSymbol,
} from '@/shared/lib/priceFormat';
import { SURFACE_CARD } from '@/shared/lib/surfaceStyles';
import { HEADING_SECTION } from '@/shared/lib/typographyStyles';
import { useFundNameLabels } from '@/widgets/fundamental/hooks/useFundNameLabels';
import {
    formatFactCount,
    formatFactDate,
} from '@/widgets/fundamental/utils/factsFormat';
import { formatExpenseRatio } from '@/widgets/fundamental/utils/fundFormat';

const HEADING_ID = 'fund-overview-heading';

interface FundOverviewCardProps {
    symbol: string;
    overview: FundOverview;
    /** 공급자가 이 값들을 고친 시각(ISO). 모르면 기준 줄을 그리지 않는다. */
    asOf: string | null;
}

export function FundOverviewCard({
    symbol,
    overview,
    asOf,
}: FundOverviewCardProps) {
    const t = useTranslations('widgets.fundamental.fund');
    const locale = useResolvedLocale();
    const labels = useFundNameLabels();
    const {
        issuer,
        expenseRatioPct,
        aum,
        nav,
        inceptionDate,
        assetClass,
        holdingsCount,
        tracks,
        leverage,
    } = overview;
    const rows: readonly (readonly [string, string | null])[] = [
        [t('overview.issuer'), issuer],
        [
            t('overview.expenseRatio'),
            expenseRatioPct === null
                ? null
                : formatExpenseRatio(expenseRatioPct, locale),
        ],
        [
            t('overview.aum'),
            aum === null ? null : formatCompactCurrency(aum, symbol, locale),
        ],
        [
            t('overview.nav'),
            nav === null ? null : formatCurrencyForSymbol(nav, symbol, locale),
        ],
        [
            t('overview.inceptionDate'),
            inceptionDate === null
                ? null
                : formatFactDate(inceptionDate, locale),
        ],
        [
            t('overview.assetClass'),
            assetClass === null
                ? null
                : (labels.assetClass[assetClass] ?? assetClass),
        ],
        [
            t('overview.holdingsCount'),
            holdingsCount === null
                ? null
                : formatFactCount(holdingsCount, locale),
        ],
        [
            t('overview.tracks'),
            tracks === null ? null : (labels.tracks[tracks] ?? tracks),
        ],
        [
            t('overview.leverage'),
            leverage === null
                ? null
                : t('overview.leverageValue', { multiple: String(leverage) }),
        ],
    ];
    const shown = rows.filter(
        (row): row is readonly [string, string] => row[1] !== null
    );
    if (shown.length === 0) return null;

    return (
        <section
            aria-labelledby={HEADING_ID}
            className={cn(SURFACE_CARD, 'p-6')}
        >
            <h2 id={HEADING_ID} className={cn('mb-2', HEADING_SECTION)}>
                {t('overview.heading')}
            </h2>
            <dl>
                {shown.map(([label, value]) => (
                    <div
                        key={label}
                        className="flex items-baseline justify-between gap-4 border-b border-secondary-700/50 py-2.5 text-sm last:border-b-0"
                    >
                        <dt className="shrink-0 text-secondary-400">{label}</dt>
                        <dd className="min-w-0 text-right break-words tabular-nums">
                            {value}
                        </dd>
                    </div>
                ))}
            </dl>
            {asOf !== null && (
                <p className="mt-2 text-xs text-secondary-400">
                    {t('overview.asOf', { date: formatFactDate(asOf, locale) })}
                </p>
            )}
        </section>
    );
}
