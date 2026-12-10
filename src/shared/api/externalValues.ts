/**
 * 외부 공급자의 숫자 필드는 문자열(`"0.6600"`, `"4.16"`)로 온다. `Number('')`는 0이라 빈 값이 0%가 되므로
 * 빈 문자열·공백은 `null`로 둔다(FRED의 결측 `.`도 같은 길로 `null`).
 */
export function parseNumeric(value: unknown): number | null {
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;
    if (typeof value !== 'string') return null;
    const text = value.trim();
    if (text === '' || text === '.') return null;
    const parsed = Number(text);
    return Number.isFinite(parsed) ? parsed : null;
}

/** 비어 있지 않은 문자열만 통과시킨다. */
export function parseText(value: unknown): string | null {
    return typeof value === 'string' && value !== '' ? value : null;
}
