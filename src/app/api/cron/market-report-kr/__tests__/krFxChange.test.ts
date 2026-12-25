import type { QuoteRow } from '@/entities/market-article/model';
import { toCloseFxRows, toPreopenFxRows } from '../krFxChange';

const ROW: QuoteRow = {
    symbol: 'USDKRW',
    nameKo: '원/달러',
    price: 1340.68,
    changePct: 1.25,
    asOf: '2026-12-15T06:50:31.000Z',
};

/** 거래일 → 그날 장 마감 시각의 원/달러. */
const closes = (table: Record<string, number>) =>
    vi.fn(async (date: string) => table[date] ?? null);

describe('한국 글의 원/달러 행', () => {
    beforeEach(() => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
    });

    afterEach(() => vi.restoreAllMocks());

    it.each([
        ['마감 글', toCloseFxRows],
        ['개장 전 글', toPreopenFxRows],
    ])(
        '%s: 환율 시세가 없으면 마감 값을 읽지 않는다',
        async (_label, toRows) => {
            const read = closes({});

            expect(await toRows([], '2026-12-15', read)).toEqual([]);
            expect(read).not.toHaveBeenCalled();
        }
    );

    it('월요일 개장 전에는 목요일도 일요일도 아닌 금요일 마감과 견준다', async () => {
        const read = closes({ '2026-12-18': 1337.68 });

        const [row] = await toPreopenFxRows(
            [{ ...ROW, price: 1342.4 }],
            '2026-12-21',
            read
        );

        expect(row).toMatchObject({ price: 1342.4, changePct: 0.35 });
        expect(read.mock.calls).toEqual([['2026-12-18']]);
    });

    it('휴장일 뒤에는 휴장 전 마지막 거래일과 견준다', async () => {
        const read = closes({ '2026-12-24': 1335.08 });

        await toPreopenFxRows([ROW], '2026-12-28', read);

        expect(read.mock.calls).toEqual([['2026-12-24']]);
    });

    it('늦게 끝나는 수능일 마감 글의 기준 시각은 16:30 KST다', async () => {
        const [row] = await toCloseFxRows(
            [ROW],
            '2026-11-19',
            closes({ '2026-11-19': 1350, '2026-11-18': 1340 })
        );

        expect(row).toEqual({
            ...ROW,
            price: 1350,
            changePct: 0.75,
            asOf: '2026-11-19T07:30:00.000Z',
        });
    });
});
