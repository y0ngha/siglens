/**
 * 섹터 비중과 국가 비중. 일부만 보는 표라 접어 두되 HTML에는 남긴다(UX.md#UX-6). 목록이 없는 표는 그리지 않는다.
 */
import { useTranslations } from 'next-intl';
import type { FundView } from '@/entities/fund-profile/model';
import { useResolvedLocale } from '@/shared/i18n/useResolvedLocale';
import { cn } from '@/shared/lib/cn';
import { SURFACE_CARD } from '@/shared/lib/surfaceStyles';
import { HEADING_SECTION } from '@/shared/lib/typographyStyles';
import { MoreDetails } from '@/shared/ui/MoreDetails';
import { useFundNameLabels } from '@/widgets/fundamental/hooks/useFundNameLabels';
import { formatFundWeight } from '@/widgets/fundamental/utils/fundFormat';

const HEADING_ID = 'fund-weights-heading';

interface WeightTableProps {
    caption: string;
    nameHeader: string;
    rows: FundView['sectorWeights'];
}

/** 접어 둔 비중 표 하나. */
function WeightTable({ caption, nameHeader, rows }: WeightTableProps) {
    const t = useTranslations('widgets.fundamental.fund');
    const locale = useResolvedLocale();
    if (rows.length === 0) return null;
    return (
        <MoreDetails label={caption}>
            <div className="overflow-x-auto">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-secondary-700 text-left text-xs tracking-[0.01em] text-secondary-400">
                            <th scope="col" className="pb-2 font-medium">
                                {nameHeader}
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
                        {rows.map(({ name, weightPct }) => (
                            <tr
                                key={name}
                                className="border-b border-secondary-700/50 last:border-b-0"
                            >
                                <td className="py-2.5 pr-4">{name}</td>
                                <td className="py-2.5 text-right font-mono tabular-nums">
                                    {formatFundWeight(weightPct, locale)}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </MoreDetails>
    );
}

type FundWeightsCardProps = Pick<FundView, 'sectorWeights' | 'countryWeights'>;

/** 비중 카드. 두 목록이 모두 비면 그리지 않는다. */
export function FundWeightsCard({
    sectorWeights,
    countryWeights,
}: FundWeightsCardProps) {
    const t = useTranslations('widgets.fundamental.fund');
    const labels = useFundNameLabels();
    if (sectorWeights.length === 0 && countryWeights.length === 0) return null;
    return (
        <section
            aria-labelledby={HEADING_ID}
            className={cn(SURFACE_CARD, 'p-6')}
        >
            <h2 id={HEADING_ID} className={cn('mb-2', HEADING_SECTION)}>
                {t('weights.heading')}
            </h2>
            <WeightTable
                caption={t('weights.sectors')}
                nameHeader={t('weights.sector')}
                rows={sectorWeights.map(({ name, weightPct }) => ({
                    name: labels.sector[name] ?? name,
                    weightPct,
                }))}
            />
            <WeightTable
                caption={t('weights.countries')}
                nameHeader={t('weights.country')}
                rows={countryWeights}
            />
        </section>
    );
}
