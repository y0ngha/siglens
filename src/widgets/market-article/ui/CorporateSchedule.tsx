import type {
    NotableEarning,
    NotableExDividend,
} from '@/entities/market-calendar/model';
import { formatSymbolLabel } from '@/entities/ticker/lib/ticker';
import { cn } from '@/shared/lib/cn';
import { formatPrefixedMoney } from '@/shared/lib/priceFormat';
import { LocaleLink as Link } from '@/shared/ui/LocaleLink';

export interface CorporateScheduleLabels {
    readonly earningsHeading: string;
    readonly earningsCaption: string;
    readonly company: string;
    readonly timing: string;
    readonly epsEstimate: string;
    readonly timingBmo: string;
    readonly timingAmc: string;
    readonly timingUnknown: string;
    readonly exDividendsHeading: string;
    readonly exDividendsCaption: string;
    readonly dividendAmount: string;
}

interface CorporateScheduleProps {
    readonly labels: CorporateScheduleLabels;
    readonly earnings: readonly NotableEarning[];
    readonly exDividends: readonly NotableExDividend[];
}

const CELL = 'px-3 py-2.5';
const LINK_CLASS_NAME =
    'tap-target rounded text-primary-300 underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:outline-none';

function SymbolLink({
    symbol,
    nameKo,
}: {
    readonly symbol: string;
    readonly nameKo: string;
}) {
    return (
        <Link href={`/${symbol}`} prefetch={false} className={LINK_CLASS_NAME}>
            {formatSymbolLabel(symbol, nameKo)}
        </Link>
    );
}

/**
 * 다음 거래일의 실적 발표와 배당락 표. 종목 이름은 종목 페이지로 잇는다(글이 내보내는 내부 링크).
 * 한 목록이 비면 그 표는 그리지 않는다 — 빈 표 머리만 남기지 않는다.
 */
export function CorporateSchedule({
    labels,
    earnings,
    exDividends,
}: CorporateScheduleProps) {
    const timingLabel = {
        bmo: labels.timingBmo,
        amc: labels.timingAmc,
    } as const;
    return (
        <div className="space-y-6">
            {earnings.length > 0 && (
                <section aria-labelledby="market-article-earnings-heading">
                    <h3
                        id="market-article-earnings-heading"
                        className="mb-1 text-sm font-medium text-secondary-200"
                    >
                        {labels.earningsHeading}
                    </h3>
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-72 text-sm">
                            <caption className="sr-only">
                                {labels.earningsCaption}
                            </caption>
                            <thead>
                                <tr className="border-b border-secondary-700 text-xs text-secondary-400">
                                    <th
                                        scope="col"
                                        className={cn(
                                            CELL,
                                            'text-left font-medium'
                                        )}
                                    >
                                        {labels.company}
                                    </th>
                                    <th
                                        scope="col"
                                        className={cn(
                                            CELL,
                                            'text-left font-medium'
                                        )}
                                    >
                                        {labels.timing}
                                    </th>
                                    <th
                                        scope="col"
                                        className={cn(
                                            CELL,
                                            'text-right font-medium'
                                        )}
                                    >
                                        {labels.epsEstimate}
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {earnings.map(row => (
                                    <tr
                                        key={row.symbol}
                                        className="border-b border-secondary-700 last:border-b-0"
                                    >
                                        <th
                                            scope="row"
                                            className={cn(
                                                CELL,
                                                'text-left font-normal'
                                            )}
                                        >
                                            <SymbolLink
                                                symbol={row.symbol}
                                                nameKo={row.nameKo}
                                            />
                                        </th>
                                        <td
                                            className={cn(
                                                CELL,
                                                'text-secondary-200'
                                            )}
                                        >
                                            {row.timing === null
                                                ? labels.timingUnknown
                                                : timingLabel[row.timing]}
                                        </td>
                                        <td
                                            className={cn(
                                                CELL,
                                                'text-right font-mono tabular-nums text-secondary-100'
                                            )}
                                        >
                                            {row.epsEstimated === null
                                                ? '-'
                                                : formatPrefixedMoney(
                                                      row.epsEstimated,
                                                      '$'
                                                  )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            )}
            {exDividends.length > 0 && (
                <section aria-labelledby="market-article-exdividends-heading">
                    <h3
                        id="market-article-exdividends-heading"
                        className="mb-1 text-sm font-medium text-secondary-200"
                    >
                        {labels.exDividendsHeading}
                    </h3>
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-72 text-sm">
                            <caption className="sr-only">
                                {labels.exDividendsCaption}
                            </caption>
                            <thead>
                                <tr className="border-b border-secondary-700 text-xs text-secondary-400">
                                    <th
                                        scope="col"
                                        className={cn(
                                            CELL,
                                            'text-left font-medium'
                                        )}
                                    >
                                        {labels.company}
                                    </th>
                                    <th
                                        scope="col"
                                        className={cn(
                                            CELL,
                                            'text-right font-medium'
                                        )}
                                    >
                                        {labels.dividendAmount}
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {exDividends.map(row => (
                                    <tr
                                        key={row.symbol}
                                        className="border-b border-secondary-700 last:border-b-0"
                                    >
                                        <th
                                            scope="row"
                                            className={cn(
                                                CELL,
                                                'text-left font-normal'
                                            )}
                                        >
                                            <SymbolLink
                                                symbol={row.symbol}
                                                nameKo={row.nameKo}
                                            />
                                        </th>
                                        <td
                                            className={cn(
                                                CELL,
                                                'text-right font-mono tabular-nums text-secondary-100'
                                            )}
                                        >
                                            {formatPrefixedMoney(
                                                row.amount,
                                                '$'
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            )}
        </div>
    );
}
