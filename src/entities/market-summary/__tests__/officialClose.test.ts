import {
    applyOfficialCloses,
    officialCloseOf,
    type OfficialCloseInput,
} from '../lib/officialClose';

const CLOSE_AT_MS = Date.parse('2026-12-09T21:00:00Z');
const AFTER = '2026-12-09T21:31:00.000Z';

function input(over: Partial<OfficialCloseInput> = {}): OfficialCloseInput {
    return {
        symbol: '^GSPC',
        fmp: { price: 101, changePct: 1 },
        yahoo: { price: 101.2, changePct: 1.2, timeIso: AFTER },
        closeAtMs: CLOSE_AT_MS,
        isIndex: true,
        ...over,
    };
}

describe('officialCloseOf', () => {
    it('Yahoo 종가를 FMP 전일 종가(100)에 견준다', () => {
        const result = officialCloseOf(input());

        expect(result).toMatchObject({ status: 'official', price: 101.2 });
        expect(result.status === 'official' && result.changePct).toBeCloseTo(
            1.2,
            6
        );
    });

    it.each([
        ['없으면', undefined],
        ['못 읽었으면', null],
        ['가격이 0이면', { price: 0, changePct: 0, timeIso: AFTER }],
        ['시각이 없으면', { price: 101, changePct: 1, timeIso: null }],
        [
            '마감 전 시각이면',
            { price: 101, changePct: 1, timeIso: '2026-12-09T20:59:58.000Z' },
        ],
    ])('Yahoo 시세가 %s 확인 전이다', (_label, yahoo) => {
        expect(officialCloseOf(input({ yahoo }))).toEqual({
            status: 'unconfirmed',
        });
    });

    it('마감 시각 정각의 시세는 그 세션 것이다', () => {
        const yahoo = {
            price: 101,
            changePct: 1,
            timeIso: '2026-12-09T21:00:00.000Z',
        };

        expect(officialCloseOf(input({ symbol: '^DJI', yahoo })).status).toBe(
            'official'
        );
    });

    it.each([
        ['^GSPC', '2026-12-09T21:14:59.000Z', '2026-12-09T21:15:00.000Z'],
        ['^VIX', '2026-12-09T21:13:59.000Z', '2026-12-09T21:14:00.000Z'],
    ])(
        '%s는 마감 뒤 따로 찍히는 공식 값의 시각이 되기 전이면 확인 전이다',
        (symbol, tooEarly, printed) => {
            const statusAt = (timeIso: string) =>
                officialCloseOf(
                    input({
                        symbol,
                        yahoo: { price: 101, changePct: 1, timeIso },
                    })
                ).status;

            expect([statusAt(tooEarly), statusAt(printed)]).toEqual([
                'unconfirmed',
                'official',
            ]);
        }
    );

    it('가격이 1%를 넘게 다르면 어긋남이고, 1%까지는 받는다', () => {
        const quote = (price: number) => ({
            price,
            changePct: null,
            timeIso: AFTER,
        });

        expect([
            officialCloseOf(input({ yahoo: quote(102.1) })),
            officialCloseOf(input({ yahoo: quote(102) })).status,
            officialCloseOf(input({ yahoo: quote(99.9) })),
        ]).toEqual([
            { status: 'mismatch', fmpPrice: 101, yahooPrice: 102.1 },
            'official',
            { status: 'mismatch', fmpPrice: 101, yahooPrice: 99.9 },
        ]);
    });

    it('VIX는 10%까지 받는다(1%가 0.15포인트뿐이다)', () => {
        const quote = (price: number) => ({
            price,
            changePct: null,
            timeIso: AFTER,
        });
        const status = (price: number) =>
            officialCloseOf(input({ symbol: '^VIX', yahoo: quote(price) }))
                .status;

        expect([status(103), status(111), status(112)]).toEqual([
            'official',
            'official',
            'mismatch',
        ]);
    });

    it('지수는 Yahoo 등락률이 0.05%p를 넘게 다르면 어긋남이다', () => {
        const yahoo = (changePct: number | null) => ({
            price: 101.2,
            changePct,
            timeIso: AFTER,
        });

        expect([
            officialCloseOf(input({ yahoo: yahoo(1.26) })).status,
            officialCloseOf(input({ yahoo: yahoo(1.14) })).status,
            officialCloseOf(input({ yahoo: yahoo(1.24) })).status,
            officialCloseOf(input({ yahoo: yahoo(null) })).status,
        ]).toEqual(['mismatch', 'mismatch', 'official', 'official']);
    });

    it('두 등락률이 0.05%p 안이면 Yahoo 값을 그대로 쓴다(반올림된 FMP 행의 오차를 옮기지 않는다)', () => {
        const yahoo = { price: 101.2, changePct: 1.21, timeIso: AFTER };

        expect([
            officialCloseOf(input({ yahoo })),
            officialCloseOf(input({ yahoo, isIndex: false })),
        ]).toEqual([
            { status: 'official', price: 101.2, changePct: 1.21 },
            { status: 'official', price: 101.2, changePct: 1.21 },
        ]);
    });

    it('지수가 아니면 배당락만큼 낮은 Yahoo 등락률 대신 FMP 전일 종가로 계산한다', () => {
        const yahoo = { price: 101.2, changePct: 0.4, timeIso: AFTER };

        const result = officialCloseOf(input({ yahoo, isIndex: false }));

        expect(result.status === 'official' && result.changePct).toBeCloseTo(
            1.2,
            6
        );
    });

    it.each([
        ['배당의 반대 방향이면', 1.3],
        ['2%p를 넘으면', -0.9],
    ])(
        '지수가 아니어도 등락률 차이가 %s 어긋남이다',
        (_label, yahooChangePct) => {
            const yahoo = {
                price: 101.2,
                changePct: yahooChangePct,
                timeIso: AFTER,
            };

            expect(
                officialCloseOf(input({ yahoo, isIndex: false })).status
            ).toBe('mismatch');
        }
    );

    it('배당으로 볼 수 있는 차이는 2%p까지다', () => {
        const yahoo = { price: 101.2, changePct: -0.79, timeIso: AFTER };

        expect(officialCloseOf(input({ yahoo, isIndex: false })).status).toBe(
            'official'
        );
    });
});

describe('applyOfficialCloses', () => {
    const rows = [
        { symbol: 'A', price: 101, changePct: 1 },
        { symbol: 'B', price: 101, changePct: 1 },
        { symbol: 'C', price: 101, changePct: 1 },
        { symbol: 'D', price: 0, changePct: 0 },
    ];
    const quotes = new Map([
        ['A', { price: 101.2, changePct: null, timeIso: AFTER }],
        // 마감 전 시각의 시세라 아직 그 세션의 종가가 아니다.
        ['B', { price: 105, changePct: null, timeIso: '2026-12-09T20:59:58Z' }],
        ['C', { price: 150, changePct: null, timeIso: AFTER }],
    ]);
    const apply = (keepMismatched: boolean) =>
        applyOfficialCloses(rows, {
            read: row => row,
            write: (row, price) => ({ ...row, price }),
            quotes,
            closeAtMs: CLOSE_AT_MS,
            isIndex: false,
            keepMismatched,
        });

    it('확인 못 한 행은 두고, 어긋난 행은 옵션에 따라 남기거나 뺀다. 가격 0 행은 판정하지 않는다', () => {
        const kept = apply(true);
        const dropped = apply(false);

        expect({
            kept: kept.rows.map(row => `${row.symbol}:${row.price}`),
            dropped: dropped.rows.map(row => row.symbol),
            unconfirmed: kept.unconfirmed,
            mismatched: kept.mismatched,
        }).toEqual({
            kept: ['A:101.2', 'B:101', 'C:101', 'D:0'],
            dropped: ['A', 'B', 'D'],
            unconfirmed: ['B'],
            mismatched: [{ symbol: 'C', detail: 'C fmp 101 yahoo 150' }],
        });
    });
});
