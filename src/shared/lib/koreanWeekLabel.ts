const MONTH_ABBREVIATIONS = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
] as const;

const WEEK_LABEL = new RegExp(
    `\\((${MONTH_ABBREVIATIONS.join('|')})\\/(\\d{1,2})\\)`,
    'g'
);

/**
 * 이름 끝의 `(Dec/05)` 같은 영어 주 표시를 `(12월 5일 주)`로 바꾼다. FMP는 주간 지표(실업수당 청구 등)의 이름에 그 주의
 * 마지막 날을 영어 월 약어로 붙인다. 한국어 화면에 영어 약어가 남지 않게 한다. 해당 모양이 없으면 그대로 돌려준다.
 */
export function koreanizeWeekLabel(label: string): string {
    return label.replace(WEEK_LABEL, (_match, month: string, day: string) => {
        const monthNumber = MONTH_ABBREVIATIONS.indexOf(
            month as (typeof MONTH_ABBREVIATIONS)[number]
        );
        return `(${monthNumber + 1}월 ${Number(day)}일 주)`;
    });
}
