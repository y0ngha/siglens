import { MONTH_KEY_LENGTH } from './groupCasesByMonth';

/**
 * `YYYY-MM-DD` → `YYYY.MM`. next-intl의 날짜 서식을 거치지 않고 모든 로케일에서 같은 형식으로 둔다.
 * 기간 표기("2024.11~2026.11")가 아이브로와 본문 숫자에서 로케일마다 달라지지 않게 한다.
 */
export function formatPeriodMonth(isoDate: string): string {
    return isoDate.slice(0, MONTH_KEY_LENGTH).replace('-', '.');
}
