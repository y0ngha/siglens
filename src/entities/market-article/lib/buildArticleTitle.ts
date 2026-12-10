import type { UsCloseSnapshotV1 } from '../model';

/** 이 값 미만의 등락(절댓값, %)은 "보합"이다. 소수 둘째 자리로 반올림하면 0.00~0.04가 되는 범위다. */
export const FLAT_CHANGE_THRESHOLD_PCT = 0.05;

/** 제목에 싣는 지수. `IndexTicker.symbol`은 캐럿이 없다(`GSPC`). */
const TITLE_INDICES = [
    { symbol: 'GSPC', label: 'S&P 500' },
    { symbol: 'IXIC', label: '나스닥' },
] as const;

/** `^GSPC`와 `GSPC`를 같은 지수로 본다. */
function indexKey(symbol: string): string {
    return symbol.replace(/^\^/, '');
}

/** `0.159999` → `보합`이 아니면 `0.16% 상승`. 부호는 방향 낱말이 맡는다(제목에 `+`·`-`를 쓰지 않는다). */
export function describeChange(changePct: number): string {
    if (Math.abs(changePct) < FLAT_CHANGE_THRESHOLD_PCT) return '보합';
    return `${Math.abs(changePct).toFixed(2)}% ${changePct > 0 ? '상승' : '하락'}`;
}

/** `2026-12-09` → `12월 9일`(0을 채우지 않는다). */
function dayLabel(sessionDate: string): string {
    const [, month, day] = sessionDate.split('-');
    return `${Number(month)}월 ${Number(day)}일`;
}

/**
 * 글 제목을 스냅샷에서 만든다 — 모델이 쓰지 않는다(제목의 숫자는 표와 어긋날 수 없어야 한다).
 *
 * `12월 9일 미국 증시 마감: S&P 500 보합, 나스닥 0.16% 상승`
 *
 * 날짜와 핵심 수치가 제목에 있어야 검색 결과와 AI 답변이 그대로 인용한다. 지수 시세가 없으면 그 지수는 빼고,
 * 둘 다 없으면 날짜만 남긴다. 구분은 콜론과 쉼표뿐이다(`UX_WRITING.md#UW-6`: 줄표·가운뎃점 금지).
 */
export function buildArticleTitle(
    snapshot: Pick<UsCloseSnapshotV1, 'sessionDate' | 'indices'>
): string {
    const base = `${dayLabel(snapshot.sessionDate)} 미국 증시 마감`;
    const parts = TITLE_INDICES.flatMap(({ symbol, label }) => {
        const row = snapshot.indices.find(
            index => indexKey(index.symbol) === symbol
        );
        return row === undefined
            ? []
            : [`${label} ${describeChange(row.changePct)}`];
    });
    return parts.length === 0 ? base : `${base}: ${parts.join(', ')}`;
}
