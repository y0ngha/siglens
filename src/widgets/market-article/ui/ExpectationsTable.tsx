import { cn } from '@/shared/lib/cn';

export interface ExpectationsTableLabels {
    readonly caption: string;
    readonly subject: string;
    readonly source: string;
    readonly outlook: string;
}

/** 이미 문장으로 만든 한 줄. 문구는 호출부(화면)가 `/market/expectations`와 같은 카탈로그로 만든다. */
export interface ExpectationsTableRow {
    readonly id: string;
    /** `1월 27일 FOMC 금리 결정` 같은 대상 이름. */
    readonly subject: string;
    /** `금리 선물` 또는 `예측시장 참가자 전망`. 출처 이름은 항상 보인다. */
    readonly source: string;
    /**
     * "가격에 반영됐어요" 같은 판정. 금리 선물 줄에만 값이 있다 — 예측시장 줄은 항상 `null`이다. 호출부가 출처 종류로
     * 걸러서 넘긴다.
     */
    readonly reflection: string | null;
    /** `동결 80%`, `25bp 인하 20%` 같은 결과별 확률. */
    readonly outcomes: readonly string[];
}

interface ExpectationsTableProps {
    readonly labels: ExpectationsTableLabels;
    readonly rows: readonly ExpectationsTableRow[];
}

const CELL = 'px-3 py-2.5 align-top';

/**
 * 글 안의 시장 기대 표(글을 쓰는 시점의 값). 대상, 출처(와 선물의 반영 판정), 결과별 확률 세 열이다. 값을 계산하지 않고
 * 받은 문장을 그린다.
 */
export function ExpectationsTable({ labels, rows }: ExpectationsTableProps) {
    return (
        <div className="overflow-x-auto">
            <table className="w-full min-w-96 text-sm">
                <caption className="sr-only">{labels.caption}</caption>
                <thead>
                    <tr className="border-b border-secondary-700 text-xs text-secondary-400">
                        <th
                            scope="col"
                            className={cn(CELL, 'text-left font-medium')}
                        >
                            {labels.subject}
                        </th>
                        <th
                            scope="col"
                            className={cn(CELL, 'text-left font-medium')}
                        >
                            {labels.source}
                        </th>
                        <th
                            scope="col"
                            className={cn(CELL, 'text-left font-medium')}
                        >
                            {labels.outlook}
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map(row => (
                        <tr
                            key={row.id}
                            className="border-b border-secondary-700 last:border-b-0"
                        >
                            <th
                                scope="row"
                                className={cn(
                                    CELL,
                                    'text-left font-normal text-secondary-100'
                                )}
                            >
                                {row.subject}
                            </th>
                            <td className={cn(CELL, 'text-secondary-200')}>
                                {row.source}
                                {row.reflection !== null && (
                                    <span className="mt-0.5 block text-xs text-secondary-400">
                                        {row.reflection}
                                    </span>
                                )}
                            </td>
                            <td
                                className={cn(
                                    CELL,
                                    'font-mono tabular-nums text-secondary-100'
                                )}
                            >
                                {row.outcomes.map(outcome => (
                                    <span key={outcome} className="block">
                                        {outcome}
                                    </span>
                                ))}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
