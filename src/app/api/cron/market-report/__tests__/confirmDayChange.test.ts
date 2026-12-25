import { confirmDayChange, keepsDayChange } from '../confirmDayChange';

/** 101에 1% 올랐으면 전일 종가는 100이다. */
const QUOTE = { price: 101, changePct: 1 };
const PREVIOUS_DAY = '2026-12-08';
const bar = (close: number, date = PREVIOUS_DAY) => ({ date, close });

describe('confirmDayChange', () => {
    it('함의하는 전일 종가가 일봉과 0.1% 안이면 확인이고 넘으면 어긋남이다', () => {
        expect([
            confirmDayChange(QUOTE, bar(100), PREVIOUS_DAY).status,
            confirmDayChange(QUOTE, bar(100.09), PREVIOUS_DAY).status,
            confirmDayChange(QUOTE, bar(100.2), PREVIOUS_DAY),
            confirmDayChange(QUOTE, bar(99.8), PREVIOUS_DAY).status,
        ]).toEqual([
            'confirmed',
            'confirmed',
            { status: 'mismatch', implied: 100, daily: 100.2 },
            'mismatch',
        ]);
    });

    it.each([
        ['봉이 없으면', QUOTE, null, PREVIOUS_DAY],
        ['봉이 낡았으면', QUOTE, bar(150, '2026-12-07'), PREVIOUS_DAY],
        [
            '직전 거래일 뒤의 봉(휴장일에 열린 선물)이면',
            QUOTE,
            bar(150, '2026-12-09'),
            PREVIOUS_DAY,
        ],
        ['직전 거래일을 모르면', QUOTE, bar(150), null],
        ['등락률이 없으면', { price: 101, changePct: null }, bar(150), null],
    ])('%s 확인 전이다', (_label, quote, previous, day) => {
        expect(confirmDayChange(quote, previous, day)).toEqual({
            status: 'unconfirmed',
        });
    });
});

describe('keepsDayChange', () => {
    const check = {
        symbol: 'CL=F',
        quote: QUOTE,
        sessionDate: '2026-12-09',
        previousTradingDate: PREVIOUS_DAY,
    };

    afterEach(() => vi.restoreAllMocks());

    it('확인 전이면 경고하고 남기고, 어긋나면 두 값을 적고 뺀다', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        const read = vi.fn().mockResolvedValue(null);

        const unconfirmed = await keepsDayChange(check, read);
        const mismatched = await keepsDayChange(
            check,
            vi.fn().mockResolvedValue(bar(102))
        );

        expect([unconfirmed, mismatched]).toEqual([true, false]);
        expect(read).toHaveBeenCalledWith('CL=F', '2026-12-09');
        expect(warn).toHaveBeenCalledWith(
            '[market-report] day change unconfirmed: CL=F'
        );
        expect(error).toHaveBeenCalledWith(
            '[market-report] day change mismatch, row dropped: CL=F implied previous close 100, daily close 102'
        );
    });
});
