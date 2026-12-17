import {
    selectProvisionalFilings,
    universeByStockCode,
    type KrUniverseMember,
} from '../lib/selectProvisionalFilings';

const UNIVERSE: KrUniverseMember[] = [
    { symbol: '000660.KS', koreanName: 'SK하이닉스' },
    { symbol: '005930.KS', koreanName: '삼성전자' },
    { symbol: '035720.KQ', koreanName: '' },
];

function row(overrides: Record<string, unknown> = {}) {
    return {
        corp_name: '삼성전자',
        stock_code: '005930',
        report_nm: '연결재무제표기준영업(잠정)실적(공정공시)',
        rcept_no: '20261211800123',
        rcept_dt: '20261211',
        ...overrides,
    };
}

describe('universeByStockCode', () => {
    it('6자리 종목코드로 색인하고 순서를 담는다(같은 코드는 앞선 것)', () => {
        const index = universeByStockCode([
            ...UNIVERSE,
            { symbol: '005930.KQ', koreanName: '중복' },
        ]);

        expect(index.get('005930')).toEqual({
            symbol: '005930.KS',
            koreanName: '삼성전자',
            rank: 1,
        });
        expect(index.size).toBe(3);
    });
});

describe('selectProvisionalFilings', () => {
    it('유니버스 종목의 잠정 실적 공시를 후보로 바꾼다', () => {
        expect(selectProvisionalFilings([row()], UNIVERSE)).toEqual([
            {
                symbol: '005930.KS',
                nameKo: '삼성전자',
                rceptNo: '20261211800123',
                rceptDate: '2026-12-11',
                basis: 'consolidated',
            },
        ]);
    });

    it('연결이라는 말이 없는 보고서는 별도 기준이다(정정 머리말도 허용)', () => {
        const [candidate] = selectProvisionalFilings(
            [row({ report_nm: '[기재정정]영업(잠정)실적(공정공시)' })],
            UNIVERSE
        );

        expect(candidate.basis).toBe('separate');
    });

    it.each([
        ['다른 공정공시', { report_nm: '단일판매ㆍ공급계약체결(자율공시)' }],
        [
            '자회사 실적',
            {
                report_nm:
                    '연결재무제표기준영업(잠정)실적(공정공시)(자회사의 주요경영사항)',
            },
        ],
        ['유니버스 밖 종목', { stock_code: '123456' }],
        ['종목코드 없음', { stock_code: undefined }],
        ['접수번호 형식 오류', { rcept_no: '2026121180012' }],
        ['접수일 형식 오류', { rcept_dt: '2026-12-11' }],
        ['보고서명이 문자열이 아님', { report_nm: 7 }],
    ])('%s는 뺀다', (_, overrides) => {
        expect(selectProvisionalFilings([row(overrides)], UNIVERSE)).toEqual(
            []
        );
    });

    it('이미 실은 접수번호는 뺀다', () => {
        expect(
            selectProvisionalFilings(
                [row()],
                UNIVERSE,
                new Set(['20261211800123'])
            )
        ).toEqual([]);
    });

    it('한 종목의 여러 공시는 연결 기준을 별도보다 앞세운다', () => {
        const consolidated = row({ rcept_no: '20261211800100' });
        const separate = row({
            report_nm: '영업(잠정)실적(공정공시)',
            rcept_no: '20261211800200',
        });

        for (const rows of [
            [consolidated, separate],
            [separate, consolidated],
        ]) {
            expect(
                selectProvisionalFilings(rows, UNIVERSE).map(c => c.rceptNo)
            ).toEqual(['20261211800100']);
        }
    });

    it('같은 기준이면 나중에 접수한 공시(정정)를 고른다', () => {
        const first = row({ rcept_no: '20261211800100' });
        const correction = row({
            report_nm: '[기재정정]연결재무제표기준영업(잠정)실적(공정공시)',
            rcept_no: '20261211800300',
        });

        for (const rows of [
            [first, correction],
            [correction, first],
        ]) {
            expect(
                selectProvisionalFilings(rows, UNIVERSE).map(c => c.rceptNo)
            ).toEqual(['20261211800300']);
        }
    });

    it('유니버스 순서로 내고, 유니버스 이름이 비었으면 DART 회사명을 쓴다', () => {
        const result = selectProvisionalFilings(
            [
                row({ stock_code: '035720', corp_name: ' 카카오 ' }),
                row(),
                row({ stock_code: '000660', rcept_no: '20261211800999' }),
            ],
            UNIVERSE
        );

        expect(result.map(c => [c.symbol, c.nameKo])).toEqual([
            ['000660.KS', 'SK하이닉스'],
            ['005930.KS', '삼성전자'],
            ['035720.KQ', '카카오'],
        ]);
    });
});
