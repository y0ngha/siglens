import type { MarketIssueReactionEntry } from '../model';
import {
    toReactionRows,
    type IssueLabelTranslator,
} from './issueReactionLabels';

/** 공유 카드에 올리는 이슈의 시장 반응 한 줄. `direction`은 화면 정밀도로 반올림한 값의 부호(방향만, 좋고 나쁨이 아니다)다. */
export interface IssueKeyMove {
    readonly label: string;
    readonly value: string;
    readonly direction: 'up' | 'down' | 'flat';
}

/** 공유 카드에 싣는 최대 줄 수. */
export const ISSUE_KEY_MOVES_LIMIT = 3;

/**
 * 이슈 반응 표(`toReactionRows`)의 앞쪽 줄을 공유 카드용으로 고른다. 이름·값 문자열은 화면 표와 같은 함수가 만든 것이라 카드와
 * 페이지의 숫자가 어긋날 수 없다. 방향은 문자열을 파싱하지 않고 숫자로 정한다: 화면과 같은 반올림을 거친 값(`roundedValue`)의 부호다(`-0.04`는 화면에서 `0.0%`라 보합이다).
 */
export function issueKeyMoves(
    reaction: readonly MarketIssueReactionEntry[],
    t: IssueLabelTranslator
): readonly IssueKeyMove[] {
    return toReactionRows(reaction, t)
        .slice(0, ISSUE_KEY_MOVES_LIMIT)
        .map(row => ({
            label: row.label,
            value: row.value,
            direction: directionOf(row.roundedValue),
        }));
}

function directionOf(rounded: number): IssueKeyMove['direction'] {
    if (rounded > 0) return 'up';
    if (rounded < 0) return 'down';
    return 'flat';
}
