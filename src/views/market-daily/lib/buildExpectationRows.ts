import type { SnapshotExpectationRow } from '@/entities/market-article/model';
import type { ExpectationsTableRow } from '@/widgets/market-article/ui/ExpectationsTable';
import { createExpectationText } from '@/widgets/market-expectations/lib/expectationText';

/**
 * 저장된 시장 기대 줄 → 표의 문장. 이름·결과·출처 문구는 `/market/expectations`와 같은 함수(`createExpectationText`)라 두
 * 화면이 같은 대상을 다른 말로 부르지 않는다. "반영" 판정은 금리 선물 줄에만 붙인다: 저장된 값이 있어도 예측시장 줄은
 * 출처 종류로 한 번 더 거른다(예측시장은 참가자 전망이지 가격에 반영된 값이 아니다).
 */
export async function buildExpectationRows(
    rows: readonly SnapshotExpectationRow[]
): Promise<ExpectationsTableRow[]> {
    const text = await createExpectationText();
    return rows.map((row, index) => ({
        id: `${index}:${row.sourceKind}`,
        subject: text.meaning(row.meaning),
        source: text.sourceTag(row.sourceKind),
        reflection:
            row.sourceKind === 'futures' && row.reflection !== null
                ? text.reflection(row.reflection)
                : null,
        outcomes: row.outcomes.map(
            outcome => `${text.outcomeLabel(outcome.label)} ${outcome.pct}%`
        ),
    }));
}
