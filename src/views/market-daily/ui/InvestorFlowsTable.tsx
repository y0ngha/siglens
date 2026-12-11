import { getTranslations } from 'next-intl/server';
import type { KrInvestorFlowRow } from '@/entities/market-article/model';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import { cn } from '@/shared/lib/cn';
import { formatKoreanEokWon } from '@/shared/lib/formatKoreanUnits';
import { signColorClass } from '@/shared/lib/priceFormat';

interface InvestorFlowsTableProps {
    readonly rows: readonly KrInvestorFlowRow[];
}

const CELL = 'px-3 py-2.5';
const NUMERIC_CELL = cn(CELL, 'text-right font-mono tabular-nums');

/** `+1조 6,843억 원` / `-1조 7,931억 원` / `0원`. 색만으로 방향을 전하지 않게 부호 글자를 항상 붙인다(0은 부호가 없다). */
function formatSignedEok(value: number): string {
    return formatKoreanEokWon(value, { signed: true });
}

function flowTone(value: number): string {
    return value === 0 ? 'text-secondary-100' : signColorClass(value);
}

/**
 * 코스피·코스닥 투자자별 순매수 표(외국인, 기관, 개인). 금액은 `formatKoreanEokWon`이 조·억 단위로 쓰고 음수는 순매도다 — 기준일은 호출부 안내
 * 문구가 말한다. 글 본문이 항상 한국어라 번역자는 기본 로케일로 고정한다. 서버 렌더라 JS 없는 크롤러도 표 전체를 읽는다.
 */
export async function InvestorFlowsTable({ rows }: InvestorFlowsTableProps) {
    const t = await getTranslations({
        locale: DEFAULT_LOCALE,
        namespace: 'views.market-daily',
    });
    const marketLabel: Record<KrInvestorFlowRow['market'], string> = {
        kospi: t('marketKospi'),
        kosdaq: t('marketKosdaq'),
    };
    return (
        <div className="overflow-x-auto">
            <table className="w-full min-w-72 text-sm">
                <caption className="sr-only">
                    {t('investorFlowsCaption')}
                </caption>
                <thead>
                    <tr className="border-b border-secondary-700 text-xs text-secondary-400">
                        <th
                            scope="col"
                            className={cn(CELL, 'text-left font-medium')}
                        >
                            {t('colMarket')}
                        </th>
                        <th
                            scope="col"
                            className={cn(CELL, 'text-right font-medium')}
                        >
                            {t('colForeign')}
                        </th>
                        <th
                            scope="col"
                            className={cn(CELL, 'text-right font-medium')}
                        >
                            {t('colInstitution')}
                        </th>
                        <th
                            scope="col"
                            className={cn(CELL, 'text-right font-medium')}
                        >
                            {t('colIndividual')}
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map(row => (
                        <tr
                            key={row.market}
                            className="border-b border-secondary-700 last:border-b-0"
                        >
                            <th
                                scope="row"
                                className={cn(
                                    CELL,
                                    'text-left font-normal text-secondary-100'
                                )}
                            >
                                {marketLabel[row.market]}
                            </th>
                            {[
                                row.foreignNet,
                                row.institutionNet,
                                row.individualNet,
                            ].map((value, index) => (
                                <td
                                    key={index}
                                    className={cn(
                                        NUMERIC_CELL,
                                        flowTone(value)
                                    )}
                                >
                                    {formatSignedEok(value)}
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
