import type { SnapshotTreasury } from '@/entities/market-article/model';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';
import { cn } from '@/shared/lib/cn';
import { formatFixed } from '@/shared/lib/formatNum';

export interface TreasuryTableLabels {
    readonly caption: string;
    readonly tenor: string;
    readonly rate: string;
    readonly previous: string;
    readonly year2: string;
    readonly year10: string;
    /** `2026년 12월 9일 기준`처럼 값의 기준일을 말하는 한 줄(세션 날짜와 다를 수 있다). */
    readonly asOf: string;
}

interface TreasuryTableProps {
    readonly labels: TreasuryTableLabels;
    readonly treasury: SnapshotTreasury;
}

const CELL = 'px-3 py-2.5';

function rateText(value: number | null): string {
    return value === null ? '-' : `${formatFixed(value, 2, DEFAULT_LOCALE)}%`;
}

/**
 * 미국 국채 금리 표(2년물, 10년물). 값의 기준일을 표 위에 밝힌다 — 재무부 당일 금리는 미국 저녁에 올라와서
 * 글을 쓰는 시점에는 전 거래일 값일 수 있다. 두 금리를 모두 못 받았으면 호출부가 이 표를 그리지 않는다.
 */
export function TreasuryTable({ labels, treasury }: TreasuryTableProps) {
    const rows = [
        {
            key: 'year2',
            label: labels.year2,
            rate: treasury.year2,
            previous: treasury.prevYear2,
        },
        {
            key: 'year10',
            label: labels.year10,
            rate: treasury.year10,
            previous: treasury.prevYear10,
        },
    ] as const;
    // 전일 값은 직전 글의 스냅샷에서 가져온다 — 직전 글이 없거나 기준일이 같으면 전부 비어 있다.
    // 값이 하나도 없는 열은 그리지 않는다(전부 `-`인 열은 정보가 없다).
    const showPrevious = rows.some(row => row.previous !== null);
    return (
        <div>
            <p className="mb-1 text-xs text-secondary-400">{labels.asOf}</p>
            <div className="overflow-x-auto">
                <table className="w-full min-w-72 text-sm">
                    <caption className="sr-only">{labels.caption}</caption>
                    <thead>
                        <tr className="border-b border-secondary-700 text-xs text-secondary-400">
                            <th
                                scope="col"
                                className={cn(CELL, 'text-left font-medium')}
                            >
                                {labels.tenor}
                            </th>
                            <th
                                scope="col"
                                className={cn(CELL, 'text-right font-medium')}
                            >
                                {labels.rate}
                            </th>
                            {showPrevious && (
                                <th
                                    scope="col"
                                    className={cn(
                                        CELL,
                                        'text-right font-medium'
                                    )}
                                >
                                    {labels.previous}
                                </th>
                            )}
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map(row => (
                            <tr
                                key={row.key}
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
                                        'text-right font-mono tabular-nums text-secondary-100'
                                    )}
                                >
                                    {rateText(row.rate)}
                                </td>
                                {showPrevious && (
                                    <td
                                        className={cn(
                                            CELL,
                                            'text-right font-mono tabular-nums text-secondary-300'
                                        )}
                                    >
                                        {rateText(row.previous)}
                                    </td>
                                )}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
