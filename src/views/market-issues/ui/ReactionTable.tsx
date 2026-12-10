import { getTranslations } from 'next-intl/server';
import type { ReactionDisplayRow } from '@/entities/market-issue/lib/issueReactionLabels';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import { cn } from '@/shared/lib/cn';

interface ReactionTableProps {
    readonly rows: readonly ReactionDisplayRow[];
}

const CELL = 'px-3 py-2.5 align-top';

/**
 * 시장 반응 표: 지표 이름과 첫 보도 뒤 1시간의 변화. 표 모양은 마감 글의 경제지표 표(`CalendarRowsTable`)와 같다. 줄이 없으면
 * 호출부가 이 표를 그리지 않는다. 등락 색은 쓰지 않는다 — 금리·VIX는 오르는 것이 좋은 일이 아니라 색이 뜻을 거짓으로 말한다.
 */
export async function ReactionTable({ rows }: ReactionTableProps) {
    const t = await getTranslations({
        locale: DEFAULT_LOCALE,
        namespace: 'views.market-issues',
    });
    return (
        <div className="overflow-x-auto">
            <table className="w-full min-w-72 text-sm">
                <caption className="sr-only">{t('reactionCaption')}</caption>
                <thead>
                    <tr className="border-b border-secondary-700 text-xs text-secondary-400">
                        <th
                            scope="col"
                            className={cn(CELL, 'text-left font-medium')}
                        >
                            {t('colMetric')}
                        </th>
                        <th
                            scope="col"
                            className={cn(CELL, 'text-right font-medium')}
                        >
                            {t('colChange')}
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map(row => (
                        <tr
                            key={row.metric}
                            className="border-b border-secondary-700 last:border-b-0"
                        >
                            <th
                                scope="row"
                                className={cn(
                                    CELL,
                                    'text-left font-normal text-secondary-100'
                                )}
                            >
                                {row.label}
                            </th>
                            <td
                                className={cn(
                                    CELL,
                                    'text-right text-secondary-200 tabular-nums'
                                )}
                            >
                                {row.value}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
