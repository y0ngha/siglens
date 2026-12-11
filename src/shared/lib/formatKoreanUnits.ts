/** `span`은 바로 위 단위의 크기다. 위 단위가 가져간 몫을 나머지 연산으로 덜어 낸다(조는 위가 없어 무한대). */
const KOREAN_UNITS = [
    { size: 1e12, span: Number.POSITIVE_INFINITY, label: '조' },
    { size: 1e8, span: 1e12, label: '억' },
    { size: 1e4, span: 1e8, label: '만' },
] as const;

const REMAINDER_SPAN = 1e4;

/**
 * 정수를 한국식 큰 단위(조·억·만)로 끊어 쓴다. 값이 있는 단위만 이어 붙이고 각 단위 앞 수는 천 단위 구분자를 쓴다.
 * 소수는 반올림한다. 예: `2_692_700_000_000` → `2조 6,927억`, `191_750` → `19만 1,750`, `-5_000` → `-5,000`.
 * 유한수가 아니면 `N/A`다(`formatNum`과 같은 규약).
 */
export function formatKoreanUnits(value: number): string {
    if (!Number.isFinite(value)) return 'N/A';
    const rounded = Math.round(value);
    if (rounded === 0) return '0';
    const sign = rounded < 0 ? '-' : '';
    const abs = Math.abs(rounded);
    const parts = [
        ...KOREAN_UNITS.map(({ size, span, label }) => ({
            count: Math.floor((abs % span) / size),
            label,
        })),
        { count: abs % REMAINDER_SPAN, label: '' },
    ]
        .filter(({ count }) => count > 0)
        .map(({ count, label }) => `${count.toLocaleString('en-US')}${label}`);
    return `${sign}${parts.join(' ')}`;
}

const WON_PER_EOK = 1e8;

/**
 * 억원 단위 정수를 `2조 6,927억 원`처럼 쓴다. `signed`면 양수에도 `+`를 붙여 순매수·순매도 방향이 글자로 읽히게 한다.
 * 0은 `0원`이다. 유한수가 아니면 `N/A`다.
 */
export function formatKoreanEokWon(
    eok: number,
    { signed = false }: { readonly signed?: boolean } = {}
): string {
    if (!Number.isFinite(eok)) return 'N/A';
    const body = formatKoreanUnits(eok * WON_PER_EOK);
    if (body === '0') return '0원';
    const plus = signed && eok > 0 ? '+' : '';
    return `${plus}${body} 원`;
}
