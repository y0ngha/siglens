import type { MarketQuote } from '@y0ngha/siglens-core';
import {
    buildUsCloseSnapshotV3,
    FIXTURE_INDICES,
} from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import type {
    MarketArticleRecord,
    UsCloseSnapshotV3,
} from '@/entities/market-article/model';
import {
    expectedUsSessionDate,
    toSnapshotUsOvernight,
    toSnapshotUsOvernightFromQuotes,
} from '../krUsOvernight';

function usArticle(
    sessionDate: string,
    overrides: Partial<UsCloseSnapshotV3> = {}
): MarketArticleRecord {
    return {
        id: 'id-us',
        kind: 'close',
        market: 'us',
        slug: sessionDate,
        sessionDate,
        locale: 'ko',
        title: '12월 10일 미국 증시 마감: S&P 500 보합',
        summary: null,
        narrative: null,
        data: buildUsCloseSnapshotV3(overrides),
        sources: [],
        status: 'published',
        verification: { attempts: [] },
        model: null,
        promptVersion: null,
        indexable: true,
        attempts: 1,
        publishedAt: '2026-12-11T01:00:00.000Z',
        createdAt: '2026-12-11T01:00:00.000Z',
        updatedAt: '2026-12-11T01:00:00.000Z',
    };
}

/** 관련 시세가 없는 경우(지수 행만 확인하는 테스트). */
const NO_QUOTES: ReadonlyMap<string, MarketQuote | null> = new Map();

describe('toSnapshotUsOvernight', () => {
    it('글이 없으면 null이다', () => {
        expect(toSnapshotUsOvernight(null, '2026-12-11', NO_QUOTES)).toBeNull();
    });

    it('S&P 500, 나스닥, 다우 행만 그 순서대로 싣고 변동성·러셀은 뺀다', () => {
        const result = toSnapshotUsOvernight(
            usArticle('2026-12-10'),
            '2026-12-11',
            NO_QUOTES
        );

        expect(result?.rows.map(row => row.symbol)).toEqual([
            'GSPC',
            'IXIC',
            'DJI',
        ]);
    });

    it('값은 미국 글 표 스냅샷의 값 그대로다', () => {
        const result = toSnapshotUsOvernight(
            usArticle('2026-12-10'),
            '2026-12-11',
            NO_QUOTES
        );

        expect(result?.rows[0]).toEqual({
            symbol: 'GSPC',
            nameKo: FIXTURE_INDICES[0].nameKo,
            price: FIXTURE_INDICES[0].price,
            changePct: FIXTURE_INDICES[0].changePct,
            asOf: FIXTURE_INDICES[0].asOf,
        });
    });

    it('전 거래일 같은 시각 대비 값은 한국 글에 싣지 않는다', () => {
        const result = toSnapshotUsOvernight(
            usArticle('2026-12-10'),
            '2026-12-11',
            NO_QUOTES
        );

        expect(result?.rows.some(row => 'vsPrevSameTimePct' in row)).toBe(
            false
        );
    });

    it('제목과 경로는 미국 글의 것이다', () => {
        const result = toSnapshotUsOvernight(
            usArticle('2026-12-10'),
            '2026-12-11',
            NO_QUOTES
        );

        expect({
            sessionDate: result?.sessionDate,
            title: result?.title,
            path: result?.path,
        }).toEqual({
            sessionDate: '2026-12-10',
            title: '12월 10일 미국 증시 마감: S&P 500 보합',
            path: '/market/daily/us/2026-12-10',
        });
    });

    it('미국 글 표의 WTI·금 행을 그 순서로 싣고 같은 시각 대비 값은 옮기지 않는다', () => {
        const result = toSnapshotUsOvernight(
            usArticle('2026-12-10'),
            '2026-12-11',
            NO_QUOTES
        );

        expect(result?.assets).toEqual([
            {
                symbol: 'CL=F',
                nameKo: 'WTI',
                price: 58.2,
                changePct: -1.4,
                asOf: '2026-12-09T21:00:00.000Z',
            },
            {
                symbol: 'GCUSD',
                nameKo: '금',
                price: 4021.3,
                changePct: 0.62,
                asOf: '2026-12-09T21:00:00.000Z',
            },
        ]);
    });

    it('미국 글 표의 국채 10년물을 기준일·전일 값과 함께 싣는다', () => {
        const result = toSnapshotUsOvernight(
            usArticle('2026-12-10'),
            '2026-12-11',
            NO_QUOTES
        );

        expect(result?.treasury10y).toEqual({
            asOf: '2026-12-09',
            value: 4.38,
            previous: 4.4,
        });
    });

    it('표에 유가·금·국채가 없으면 그 필드가 없다', () => {
        const result = toSnapshotUsOvernight(
            usArticle('2026-12-10', { assets: [], treasury: null }),
            '2026-12-11',
            NO_QUOTES
        );

        expect(result).not.toBeNull();
        expect(result !== null && 'assets' in result).toBe(false);
        expect(result !== null && 'treasury10y' in result).toBe(false);
    });

    it('10년물 값이 빈 국채 표는 싣지 않는다', () => {
        const result = toSnapshotUsOvernight(
            usArticle('2026-12-10', {
                treasury: {
                    asOf: '2026-12-09',
                    year2: 4.12,
                    year10: null,
                    prevYear2: 4.15,
                    prevYear10: 4.4,
                    source: 'treasury.gov',
                },
            }),
            '2026-12-11',
            NO_QUOTES
        );

        expect(result?.treasury10y).toBeUndefined();
    });

    describe('expectedUsSessionDate', () => {
        it.each([
            // 월요일 한국 세션의 간밤은 지난 금요일 미국 장이다.
            ['2026-12-14', '2026-12-11'],
            ['2026-12-11', '2026-12-10'],
            // 추수감사절(2026-11-26 목) 휴장: 11-27 한국 세션의 간밤은 11-25(수) 장이다.
            ['2026-11-27', '2026-11-25'],
            // 성금요일(2026-04-03) 휴장: 월요일 04-06 한국 세션의 간밤은 04-02(목) 장이다.
            ['2026-04-06', '2026-04-02'],
        ])('한국 %s의 기대 미국 세션은 %s다', (kr, us) => {
            expect(expectedUsSessionDate(kr)).toBe(us);
        });
    });

    it('기대하는 직전 미국 거래일과 날짜가 같을 때만 쓴다(월요일 한국 세션은 금요일 글)', () => {
        expect(
            toSnapshotUsOvernight(
                usArticle('2026-12-11'),
                '2026-12-14',
                NO_QUOTES
            )
        ).not.toBeNull();
    });

    it('미국이 하루 건너뛴 날: 기대한 거래일 글이 없고 더 오래된 글만 있으면 null이다', () => {
        // 한국 12-11의 간밤은 12-10(목) 미국 장인데 그 글이 없어 12-09(수) 글이 걸려 온 경우.
        expect(
            toSnapshotUsOvernight(
                usArticle('2026-12-09'),
                '2026-12-11',
                NO_QUOTES
            )
        ).toBeNull();
    });

    it('미국 휴장일(추수감사절)은 건너뛴 거래일 글만 간밤이다', () => {
        expect(
            toSnapshotUsOvernight(
                usArticle('2026-11-25'),
                '2026-11-27',
                NO_QUOTES
            )
        ).not.toBeNull();
        expect(
            toSnapshotUsOvernight(
                usArticle('2026-11-24'),
                '2026-11-27',
                NO_QUOTES
            )
        ).toBeNull();
    });

    it('한국 세션 날짜와 같거나 이후인 미국 글은 간밤이 아니다', () => {
        expect(
            toSnapshotUsOvernight(
                usArticle('2026-12-11'),
                '2026-12-11',
                NO_QUOTES
            )
        ).toBeNull();
    });

    it('지수 행이 하나도 없으면 null이다', () => {
        expect(
            toSnapshotUsOvernight(
                usArticle('2026-12-10', { indices: [] }),
                '2026-12-11',
                NO_QUOTES
            )
        ).toBeNull();
    });
});

describe('toSnapshotUsOvernightFromQuotes', () => {
    // 2026-12-10(목) 16:00 ET = 21:00 UTC. 한국 세션 2026-12-11의 직전 미국 거래일이다.
    const CLOSE_SEC = Date.parse('2026-12-10T21:00:00Z') / 1000;

    function quote(
        symbol: string,
        changesPercentage: number,
        timestamp: number | null = CLOSE_SEC
    ): MarketQuote {
        return {
            symbol,
            price: 100,
            changesPercentage,
            name: symbol,
            ...(timestamp === null ? {} : { timestamp }),
        };
    }

    it('직전 미국 거래일 시세로 지수 행과 한 줄 요약을 만들고, 링크할 글은 없다', () => {
        const overnight = toSnapshotUsOvernightFromQuotes(
            new Map([
                ['^GSPC', quote('^GSPC', 0.48)],
                ['^IXIC', quote('^IXIC', -1.2)],
                ['^DJI', quote('^DJI', 0)],
            ]),
            '2026-12-11'
        );

        expect({
            sessionDate: overnight?.sessionDate,
            path: overnight?.path,
            title: overnight?.title,
            rows: overnight?.rows.map(row => [row.symbol, row.changePct]),
        }).toEqual({
            sessionDate: '2026-12-10',
            path: null,
            title: '미국 대형주 500 0.48% 상승, 나스닥 종합 1.20% 하락, 다우 산업지수 보합',
            rows: [
                ['GSPC', 0.48],
                ['IXIC', -1.2],
                ['DJI', 0],
            ],
        });
    });

    it('시세 시각이 직전 미국 거래일이 아니거나 없으면 그 지수는 뺀다', () => {
        const staleSec = Date.parse('2026-12-09T21:00:00Z') / 1000;

        const overnight = toSnapshotUsOvernightFromQuotes(
            new Map([
                ['^GSPC', quote('^GSPC', 0.5)],
                ['^IXIC', quote('^IXIC', 0.5, staleSec)],
                ['^DJI', quote('^DJI', 0.5, null)],
            ]),
            '2026-12-11'
        );

        expect(overnight?.rows.map(row => row.symbol)).toEqual(['GSPC']);
    });

    it('가격이 0 이하인 시세(잘못 받은 값)는 그 지수를 뺀다', () => {
        const overnight = toSnapshotUsOvernightFromQuotes(
            new Map([
                ['^GSPC', quote('^GSPC', 0.5)],
                ['^IXIC', { ...quote('^IXIC', 0.5), price: 0 }],
                ['^DJI', { ...quote('^DJI', 0.5), price: -1 }],
            ]),
            '2026-12-11'
        );

        expect(overnight?.rows.map(row => row.symbol)).toEqual(['GSPC']);
    });

    it('쓸 수 있는 지수가 하나도 없으면 null이다', () => {
        expect(
            toSnapshotUsOvernightFromQuotes(
                new Map([['^GSPC', null]]),
                '2026-12-11'
            )
        ).toBeNull();
    });
});

describe('간밤 반도체 지수·한국 ETF·반도체 종목 행', () => {
    const CLOSE_SEC = Date.parse('2026-12-10T21:00:00Z') / 1000;
    const STALE_SEC = Date.parse('2026-12-09T21:00:00Z') / 1000;
    const quote = (symbol: string, timestamp = CLOSE_SEC): MarketQuote => ({
        symbol,
        price: 50,
        changesPercentage: -2,
        name: symbol,
        timestamp,
    });
    const related = new Map<string, MarketQuote | null>([
        ['^SOX', quote('^SOX')],
        ['EWY', quote('EWY')],
        ['NVDA', quote('NVDA', STALE_SEC)],
        ['MU', null],
    ]);

    it('미국 글의 지수 행 뒤에 그 거래일 시세만 이름과 함께 붙인다', () => {
        const result = toSnapshotUsOvernight(
            usArticle('2026-12-10'),
            '2026-12-11',
            related
        );

        expect(
            result?.rows.map(row => [row.symbol, row.nameKo, row.changePct])
        ).toEqual([
            ['GSPC', expect.any(String), expect.any(Number)],
            ['IXIC', expect.any(String), expect.any(Number)],
            ['DJI', expect.any(String), expect.any(Number)],
            ['SOX', '필라델피아 반도체 지수', -2],
            ['EWY', 'MSCI 한국 ETF', -2],
        ]);
    });

    it('시세에서 만들 때도 지수 뒤에 붙이고, 한 줄 요약은 지수만으로 쓴다', () => {
        const overnight = toSnapshotUsOvernightFromQuotes(
            new Map([['^GSPC', quote('^GSPC')], ...related]),
            '2026-12-11'
        );

        expect({
            rows: overnight?.rows.map(row => row.symbol),
            title: overnight?.title,
        }).toEqual({
            rows: ['GSPC', 'SOX', 'EWY'],
            title: '미국 대형주 500 2.00% 하락',
        });
    });

    it('지수 행이 없으면 다른 시세가 있어도 null이다', () => {
        expect(
            toSnapshotUsOvernightFromQuotes(related, '2026-12-11')
        ).toBeNull();
    });
});
