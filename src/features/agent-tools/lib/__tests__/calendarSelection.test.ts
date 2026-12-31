import {
    isForeignOtcSymbol,
    isFundLaunchName,
    isPopularSymbol,
    selectCalendarRows,
} from '@/features/agent-tools/lib/calendarSelection';

interface Row {
    symbol: string;
    date: string;
    size: number | null;
    isMinor: boolean;
}
const row = (
    symbol: string,
    date: string,
    size: number | null = null,
    isMinor = false
): Row => ({ symbol, date, size, isMinor });
const select = (rows: Row[], limit: number) => {
    const { days, total, trimmed } = selectCalendarRows(
        rows,
        item => item,
        limit
    );
    return {
        total,
        trimmed,
        days: days.map(day => [
            day.date,
            day.count,
            day.rows.map(({ symbol }) => symbol),
        ]),
    };
};

describe('이름과 심볼 판별', () => {
    it('미국 인기 종목만 인기로 본다', () => {
        expect(isPopularSymbol('NVDA')).toBe(true);
        expect(isPopularSymbol('005930.KS')).toBe(false);
        expect(isPopularSymbol('ZZZZ')).toBe(false);
    });

    it.each([
        ['TTBKF', true],
        ['TCEHY', true],
        ['GOOGL', false],
        ['SHOP', false],
        ['ABCDEF', false],
    ])('%s는 외국 회사의 장외 줄인가: %s', (symbol, expected) => {
        expect(isForeignOtcSymbol(symbol)).toBe(expected);
    });

    it.each([
        ['Counterpoint Quantitative Large Equity ETF', true],
        ['Manning & Napier Funds Trust', true],
        ['Advisor Managed Portfolios', true],
        ['Golden Income Portfolio', false],
        ['Legacy Education Inc.', false],
        ['Portfolio Recovery Associates', false],
        ['Example Income Fund, Inc.', false],
        ['Example Bitcoin Trust', false],
        ['Fundrise Growth', false],
        ['Northern Trust Corporation', false],
        ['Prairie Trust', false],
        [null, false],
    ])('%s는 펀드 출시인가: %s', (name, expected) => {
        expect(isFundLaunchName(name)).toBe(expected);
    });
});

describe('selectCalendarRows', () => {
    it('인기 종목을 먼저 싣고 남은 자리는 날짜마다 돌아가며 채운다', () => {
        const monday = Array.from({ length: 30 }, (_, i) =>
            row(`A${String(i).padStart(2, '0')}`, '2027-01-04')
        );
        expect(
            select(
                [
                    ...monday,
                    row('ZB', '2027-01-05'),
                    row('ZA', '2027-01-05'),
                    row('NVDA', '2027-01-06'),
                    row('ZC', '2027-01-06'),
                ],
                6
            )
        ).toEqual({
            total: 34,
            trimmed: 28,
            days: [
                ['2027-01-04', 30, ['A00', 'A01']],
                ['2027-01-05', 2, ['ZA', 'ZB']],
                ['2027-01-06', 2, ['NVDA', 'ZC']],
            ],
        });
    });

    it('자리를 얻지 못한 날도 행 수와 함께 남는다', () => {
        expect(
            select([row('NVDA', '2027-01-05'), row('ZZZ', '2027-01-04')], 1)
        ).toEqual({
            total: 2,
            trimmed: 1,
            days: [
                ['2027-01-04', 1, []],
                ['2027-01-05', 1, ['NVDA']],
            ],
        });
    });

    it('한 날짜 안에서는 뒤로 미룬 행이 크기와 상관없이 마지막이고, 그다음이 크기와 심볼 순이다', () => {
        expect(
            select(
                [
                    row('YENOF', '2027-01-04', 9e12, true),
                    row('SMALL', '2027-01-04', 10),
                    row('BIG', '2027-01-04', 900),
                    row('NOB', '2027-01-04'),
                    row('NOA', '2027-01-04'),
                ],
                10
            ).days
        ).toEqual([['2027-01-04', 5, ['BIG', 'SMALL', 'NOA', 'NOB', 'YENOF']]]);
    });

    it('같은 날의 같은 심볼은 처음 것만 세고, 다른 날이면 둘 다 남긴다', () => {
        const { days, total } = selectCalendarRows(
            [
                row('ZZZA', '2027-01-05', 1),
                row('ZZZA', '2027-01-05', 2),
                row('ZZZA', '2027-01-06', 3),
            ],
            item => item,
            10
        );
        expect(total).toBe(2);
        expect(days.flatMap(day => day.rows.map(({ size }) => size))).toEqual([
            1, 3,
        ]);
    });
});
