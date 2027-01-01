/**
 * 상위 보유 종목 표. 주식 밖 자산을 담는 펀드는 공급자가 목록을 주지 않아 자산 구성 한 줄만 보인다.
 */
import { useTranslations } from 'next-intl';
import type { FundView } from '@/entities/fund-profile/model';
import { useResolvedLocale } from '@/shared/i18n/useResolvedLocale';
import { cn } from '@/shared/lib/cn';
import { SURFACE_CARD } from '@/shared/lib/surfaceStyles';
import { HEADING_SECTION } from '@/shared/lib/typographyStyles';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';
import { MISSING_VALUE } from '@/widgets/fundamental/utils/displayConstants';
import { formatFundWeight } from '@/widgets/fundamental/utils/fundFormat';
import { buildFundHoldingRows } from '@/widgets/fundamental/utils/fundHoldingRows';

const HEADING_ID = 'fund-holdings-heading';
const HEADING_CLASS_NAME = cn('mb-4', HEADING_SECTION);

type FundHoldingsCardProps = Pick<FundView, 'holdings' | 'assetMix'>;

/** 보유 종목이 있으면 표, 없고 자산 구성만 있으면 한 줄, 둘 다 없으면 아무것도 그리지 않는다. */
export function FundHoldingsCard({
    holdings,
    assetMix,
}: FundHoldingsCardProps) {
    const t = useTranslations('widgets.fundamental.fund');
    const locale = useResolvedLocale();
    if (holdings.length === 0) {
        if (assetMix === null) return null;
        return (
            <section
                aria-labelledby={HEADING_ID}
                className={cn(SURFACE_CARD, 'p-6')}
            >
                <h2 id={HEADING_ID} className={HEADING_CLASS_NAME}>
                    {t('assetMix.heading')}
                </h2>
                <p className="text-sm tabular-nums">
                    {t('assetMix.value', {
                        stock: formatFundWeight(assetMix.stockPct, locale),
                        bond: formatFundWeight(assetMix.bondPct, locale),
                        cash: formatFundWeight(assetMix.cashPct, locale),
                        other: formatFundWeight(assetMix.otherPct, locale),
                    })}
                </p>
            </section>
        );
    }

    return (
        <section
            aria-labelledby={HEADING_ID}
            className={cn(SURFACE_CARD, 'p-6')}
        >
            <h2 id={HEADING_ID} className={HEADING_CLASS_NAME}>
                {t('holdings.heading')}
            </h2>
            <div className="overflow-x-auto">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-secondary-700 text-left text-xs tracking-[0.01em] text-secondary-400">
                            <th scope="col" className="pb-2 font-medium">
                                {t('holdings.symbol')}
                            </th>
                            <th scope="col" className="pb-2 font-medium">
                                {t('holdings.name')}
                            </th>
                            <th
                                scope="col"
                                className="pb-2 text-right font-medium whitespace-nowrap"
                            >
                                {t('weights.weight')}
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {buildFundHoldingRows(holdings).map(row => (
                            <tr
                                key={row.key}
                                className="border-b border-secondary-700/50 transition-colors last:border-b-0 hover:bg-secondary-800/40"
                            >
                                <td className="py-2.5 pr-4">
                                    {row.linkSymbol === null ? (
                                        <span
                                            className="font-mono font-medium text-secondary-300"
                                            translate="no"
                                        >
                                            {row.ticker ?? MISSING_VALUE}
                                        </span>
                                    ) : (
                                        <Link
                                            href={`/${row.linkSymbol}`}
                                            // 표로 다수 렌더한다. 행마다 prefetch하면 요청이 쏠린다.
                                            prefetch={false}
                                            className="rounded font-mono font-medium text-primary-400 hover:underline focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:ring-offset-secondary-800 focus-visible:outline-none"
                                            translate="no"
                                        >
                                            {row.ticker}
                                        </Link>
                                    )}
                                </td>
                                <td className="py-2.5 pr-4 text-secondary-400">
                                    {row.name ?? MISSING_VALUE}
                                </td>
                                <td className="py-2.5 text-right font-mono tabular-nums">
                                    {formatFundWeight(row.weightPct, locale)}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </section>
    );
}
