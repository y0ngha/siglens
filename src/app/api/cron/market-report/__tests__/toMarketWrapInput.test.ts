import {
    buildUsCloseSnapshot,
    buildUsCloseSnapshotV2,
    buildUsCloseSnapshotV3,
} from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import ko from '../../../../../../messages/ko.json';
import {
    dateLabelOf,
    toMarketWrapInput,
    toWrapSectorFlow,
} from '../toMarketWrapInput';

describe('dateLabelOf', () => {
    it('0을 채우지 않는다', () => {
        expect(dateLabelOf('2026-12-09')).toBe('12월 9일');
    });
});

describe('toMarketWrapInput: 시세 표', () => {
    const input = toMarketWrapInput(buildUsCloseSnapshot());

    it('지수 이름은 독자가 검색하는 표기(S&P 500·나스닥·다우·러셀 2000·VIX)다', () => {
        const base = buildUsCloseSnapshot();
        const row = (symbol: string, nameKo: string) => ({
            ...base.indices[0],
            symbol,
            nameKo,
        });
        const { indices } = toMarketWrapInput({
            ...base,
            indices: [
                row('GSPC', '미국 대형주 500'),
                row('IXIC', '나스닥 종합'),
                row('DJI', '다우 산업지수'),
                row('RUT', '러셀 2000'),
                row('VIX', '공포지수'),
                row('XYZ', '새 지수'),
            ],
        });

        expect(indices.map(item => item.label)).toEqual([
            'S&P 500',
            '나스닥',
            '다우',
            '러셀 2000',
            'VIX',
            '새 지수',
        ]);
    });

    it('섹터 행은 ETF 가격을 싣지 않고 등락률만 값 자리에 둔다', () => {
        for (const sector of input.sectors) {
            expect(sector.value).toMatch(/^[+-]?\d+\.\d{2}%$/);
            expect(sector.changePct).toBeNull();
        }
        expect(JSON.stringify(input.sectors)).not.toContain('52.43');
    });

    it('지수는 이름, 천 단위 구분 수준, 부호 있는 등락률로 옮긴다', () => {
        expect(input.indices.slice(0, 3)).toEqual([
            {
                label: 'S&P 500',
                value: '6,071.17',
                changePct: '+0.03%',
                note: null,
            },
            {
                label: '다우',
                value: '44,123.40',
                changePct: '-0.21%',
                note: null,
            },
            {
                label: '나스닥',
                value: '19,902.81',
                changePct: '+0.16%',
                note: null,
            },
        ]);
    });

    it('반올림하면 0인 음수 등락률은 부호 없는 0.00%다', () => {
        const flat = toMarketWrapInput(
            buildUsCloseSnapshot({
                sectors: [
                    {
                        symbol: 'XLU',
                        nameKo: '유틸리티',
                        price: 71.4,
                        changePct: -0.004,
                        asOf: null,
                    },
                ],
            })
        );

        expect(flat.sectors[0].value).toBe('0.00%');
    });

    it('섹터와 자산도 같은 모양으로 옮긴다', () => {
        expect({
            sector: input.sectors[1],
            asset: input.assets[0],
        }).toEqual({
            sector: {
                label: '금융',
                value: '-0.34%',
                changePct: null,
                note: null,
            },
            asset: {
                label: '금',
                value: '4,021.30',
                changePct: '+0.62%',
                note: null,
            },
        });
    });

    it('날짜 문구와 반장일 여부를 싣는다', () => {
        expect({
            dateLabel: input.dateLabel,
            earlyClose: input.earlyClose,
        }).toEqual({ dateLabel: '12월 9일', earlyClose: false });
    });
});

describe('toMarketWrapInput: 국채', () => {
    it('기준일과 전일 대비 변화(%p)를 코드가 계산해 싣는다', () => {
        const { treasury } = toMarketWrapInput(buildUsCloseSnapshot());

        expect(treasury).toEqual([
            {
                label: '미국 국채 2년물 금리',
                value: '4.12%',
                changePct: null,
                note: '기준일 12월 9일, 전일 대비 -0.03%p',
            },
            {
                label: '미국 국채 10년물 금리',
                value: '4.38%',
                changePct: null,
                note: '기준일 12월 9일, 전일 대비 -0.02%p',
            },
            {
                label: '미국 국채 10년물-2년물 금리차',
                value: '+0.26%p',
                changePct: null,
                note: '기준일 12월 9일, 전일 대비 +0.01%p',
            },
        ]);
    });

    it('전일 값이 없으면 기준일만 싣는다', () => {
        const { treasury } = toMarketWrapInput(
            buildUsCloseSnapshot({
                treasury: {
                    asOf: '2026-12-08',
                    year2: 4.12,
                    year10: null,
                    prevYear2: null,
                    prevYear10: null,
                    source: 'treasury.gov',
                },
            })
        );

        expect(treasury).toEqual([
            {
                label: '미국 국채 2년물 금리',
                value: '4.12%',
                changePct: null,
                note: '기준일 12월 8일',
            },
        ]);
    });

    it('금리차는 10년물에서 2년물을 빼고, 뒤집혔으면 음수다', () => {
        const { treasury } = toMarketWrapInput(
            buildUsCloseSnapshot({
                treasury: {
                    asOf: '2026-12-09',
                    year2: 4.5,
                    year10: 4.3,
                    prevYear2: null,
                    prevYear10: 4.35,
                    source: 'treasury.gov',
                },
            })
        );

        expect(treasury[2]).toEqual({
            label: '미국 국채 10년물-2년물 금리차',
            value: '-0.20%p',
            changePct: null,
            note: '기준일 12월 9일',
        });
    });

    it('v3 스냅샷은 3개월물·30년물·실질금리·기대인플레이션을 국채 표 뒤에 붙인다', () => {
        const { treasury } = toMarketWrapInput(
            buildUsCloseSnapshotV3({
                treasuryCurve: {
                    asOf: '2026-12-09',
                    month3: 3.92,
                    year30: 4.71,
                    prevMonth3: 3.93,
                    prevYear30: null,
                },
                inflationLinked: {
                    real10: { asOf: '2026-12-08', value: 1.85, previous: 1.8 },
                    breakeven10: null,
                },
            })
        );

        expect(treasury.slice(3)).toEqual([
            {
                label: '미국 국채 3개월물 금리',
                value: '3.92%',
                changePct: null,
                note: '기준일 12월 9일, 전일 대비 -0.01%p',
            },
            {
                label: '미국 국채 30년물 금리',
                value: '4.71%',
                changePct: null,
                note: '기준일 12월 9일',
            },
            {
                label: '미국 10년 실질금리(물가연동국채)',
                value: '1.85%',
                changePct: null,
                note: '기준일 12월 8일, 전일 대비 +0.05%p',
            },
        ]);
    });

    it('v3 스냅샷의 대형주는 이름·달러 종가·부호 있는 등락률 행이 된다', () => {
        const input = toMarketWrapInput(
            buildUsCloseSnapshotV3({
                stockMoves: [
                    {
                        symbol: 'AAPL',
                        nameKo: '애플',
                        price: 1182.4,
                        changePct: 1.24,
                        asOf: '2026-12-09T21:00:00.000Z',
                    },
                ],
            })
        );

        expect(input.stockMoves).toEqual([
            {
                label: '애플',
                value: '1,182.40달러',
                changePct: '+1.24%',
                note: null,
            },
        ]);
    });

    it('대형주 행이 없으면 stockMoves 필드를 두지 않는다', () => {
        expect(
            'stockMoves' in toMarketWrapInput(buildUsCloseSnapshotV3())
        ).toBe(false);
    });

    it('v3라도 곡선·물가연동 필드가 없으면 국채 표는 그대로다', () => {
        expect(
            toMarketWrapInput(buildUsCloseSnapshotV3()).treasury.map(
                row => row.label
            )
        ).toEqual([
            '미국 국채 2년물 금리',
            '미국 국채 10년물 금리',
            '미국 국채 10년물-2년물 금리차',
        ]);
    });

    it('국채를 못 받았으면 행이 없다', () => {
        expect(
            toMarketWrapInput(buildUsCloseSnapshot({ treasury: null })).treasury
        ).toEqual([]);
    });
});

describe('toMarketWrapInput: 지표와 다음 세션', () => {
    it('발표된 지표는 단위를 붙여 실제·예상·이전을 싣는다', () => {
        const { releasedEvents } = toMarketWrapInput(buildUsCloseSnapshot());

        expect(releasedEvents).toEqual([
            {
                name: '근원 소비자물가지수(전월 대비)',
                actual: '0.3%',
                estimate: '0.28%',
                previous: '0.26%',
                interpretation: '예상보다 조금 높게 나왔어요.',
            },
        ]);
    });

    it('실제값이 없는 지표 행은 발표된 것으로 싣지 않는다', () => {
        const snapshot = buildUsCloseSnapshot();
        const { releasedEvents } = toMarketWrapInput({
            ...snapshot,
            releasedToday: [{ ...snapshot.releasedToday[0], actual: null }],
        });

        expect(releasedEvents).toEqual([]);
    });

    it('K·M·B 단위는 영어 약어가 아니라 한국식 큰 단위로 풀어 모델에 넘긴다', () => {
        const snapshot = buildUsCloseSnapshot();
        const row = snapshot.releasedToday[0];
        const { releasedEvents } = toMarketWrapInput({
            ...snapshot,
            releasedToday: [
                {
                    ...row,
                    event: 'Continuing Jobless Claims',
                    actual: 1661,
                    estimate: 1720,
                    previous: 1712,
                    unit: 'K',
                },
                {
                    ...row,
                    event: 'Initial Jobless Claims',
                    actual: 193,
                    estimate: 191,
                    previous: 181,
                    unit: 'K',
                },
            ],
        });

        expect(releasedEvents.map(item => item.actual)).toEqual([
            '166만 1,000',
            '19만 3,000',
        ]);
        expect(releasedEvents[0]).toMatchObject({
            estimate: '172만',
            previous: '171만 2,000',
        });
        expect(JSON.stringify(releasedEvents)).not.toMatch(/\d[KMB]\b/);
    });

    it('재정수지·무역수지는 통화를 붙여 -1,830억 달러로 쓴다', () => {
        const snapshot = buildUsCloseSnapshot();
        const { releasedEvents } = toMarketWrapInput({
            ...snapshot,
            releasedToday: [
                {
                    ...snapshot.releasedToday[0],
                    event: 'Budget Balance',
                    actual: -183,
                    estimate: -257.5,
                    previous: -404,
                    unit: 'B',
                },
            ],
        });

        expect(releasedEvents[0]).toMatchObject({
            actual: '-1,830억 달러',
            estimate: '-2,575억 달러',
            previous: '-4,040억 달러',
        });
    });

    it('다음 거래일 일정의 예상·이전 값도 한국식 단위로 푼다', () => {
        const snapshot = buildUsCloseSnapshot();
        const { nextSession } = toMarketWrapInput({
            ...snapshot,
            nextSession: {
                ...snapshot.nextSession,
                economic: [
                    {
                        ...snapshot.nextSession.economic[0],
                        estimate: 215,
                        previous: 210.5,
                        unit: 'K',
                    },
                ],
            },
        });

        expect(nextSession.economic[0].detail).toBe(
            '예상 21만 5,000, 이전 21만 500'
        );
    });

    it('% 아닌 단위는 띄워 쓴다', () => {
        const snapshot = buildUsCloseSnapshot();
        const { releasedEvents } = toMarketWrapInput({
            ...snapshot,
            releasedToday: [
                {
                    ...snapshot.releasedToday[0],
                    actual: 215,
                    estimate: null,
                    previous: 210.5,
                    unit: 'pts',
                },
            ],
        });

        expect(releasedEvents[0]).toMatchObject({
            actual: '215 pts',
            estimate: null,
            previous: '210.5 pts',
        });
    });

    it('실적은 장전·장후와 예상 주당순이익을 싣고, 배당락은 주당 금액을 싣는다', () => {
        const { nextSession } = toMarketWrapInput(buildUsCloseSnapshot());

        expect(nextSession).toMatchObject({
            dateLabel: '12월 10일',
            earnings: [
                {
                    label: '코스트코(COST)',
                    detail: '장 마감 후, 예상 주당순이익 4.95달러',
                },
            ],
            exDividends: [
                {
                    label: '옥시덴탈(OXY)',
                    detail: '주당 0.24달러, 이날부터 사면 이번 배당을 받지 못함',
                },
            ],
        });
    });

    it('배당락 금액과 예상 주당순이익은 소수 둘째 자리로 줄인다', () => {
        const snapshot = buildUsCloseSnapshot();
        const { nextSession } = toMarketWrapInput({
            ...snapshot,
            nextSession: {
                ...snapshot.nextSession,
                earnings: [
                    {
                        symbol: 'COST',
                        nameKo: '코스트코',
                        timing: null,
                        epsEstimated: 4.951234,
                    },
                ],
                exDividends: [
                    { symbol: 'AAA', nameKo: '가', amount: 1.06012 },
                    { symbol: 'BBB', nameKo: '나', amount: 0.5 },
                    { symbol: 'CCC', nameKo: '다', amount: 0.0032 },
                ],
            },
        });

        expect(nextSession.earnings[0].detail).toBe('예상 주당순이익 4.95달러');
        expect(
            nextSession.exDividends.map(item => item.detail?.split(', ')[0])
        ).toEqual(['주당 1.06달러', '주당 0.50달러', '주당 0.0032달러']);
    });

    it('시점도 예상치도 모르는 실적은 설명이 없다', () => {
        const snapshot = buildUsCloseSnapshot();
        const { nextSession } = toMarketWrapInput({
            ...snapshot,
            nextSession: {
                ...snapshot.nextSession,
                earnings: [
                    {
                        symbol: 'ADBE',
                        nameKo: '어도비',
                        timing: null,
                        epsEstimated: null,
                    },
                ],
            },
        });

        expect(nextSession.earnings).toEqual([
            { label: '어도비(ADBE)', detail: null },
        ]);
    });

    it('다음 세션 경제 일정은 예상·이전 값을 설명으로 싣는다', () => {
        const snapshot = buildUsCloseSnapshot();
        const row = snapshot.releasedToday[0];
        const { nextSession } = toMarketWrapInput({
            ...snapshot,
            nextSession: {
                ...snapshot.nextSession,
                economic: [
                    { ...row, actual: null },
                    {
                        ...row,
                        nameKo: '생산자물가',
                        estimate: null,
                        previous: null,
                    },
                ],
            },
        });

        expect(nextSession.economic).toEqual([
            {
                label: '근원 소비자물가지수(전월 대비)',
                detail: '예상 0.28%, 이전 0.26%',
            },
            { label: '생산자물가', detail: null },
        ]);
    });
});

describe('toMarketWrapInput: 서술 재료', () => {
    it('마감 뒤 브리핑만 입력에 싣는다', () => {
        const snapshot = buildUsCloseSnapshot();
        const briefing = snapshot.briefing;
        if (briefing === null) throw new Error('fixture has a briefing');

        expect([
            toMarketWrapInput(snapshot).briefingSummary,
            toMarketWrapInput({
                ...snapshot,
                briefing: { ...briefing, afterClose: false },
            }).briefingSummary,
            toMarketWrapInput({ ...snapshot, briefing: null }).briefingSummary,
        ]).toEqual(['대형주는 보합, 소형주는 강세예요.', null, null]);
    });

    it('뉴스 요약과 기사를 id 그대로 옮긴다', () => {
        const input = toMarketWrapInput(buildUsCloseSnapshot());

        expect({
            digest: input.newsDigest,
            firstArticle: input.articles[0],
        }).toEqual({
            digest: {
                currentDriver: '물가 지표와 금리 기대',
                keyEvents: ['근원 CPI 발표'],
            },
            firstArticle: {
                id: 'news-1',
                publisher: 'Reuters',
                title: '미국 증시, 물가 지표 이후 혼조',
                summary:
                    '근원 물가가 예상을 소폭 웃돌았지만 지수는 큰 변동이 없었다.',
            },
        });
    });

    it('다이제스트가 없으면 null이다', () => {
        expect(
            toMarketWrapInput(buildUsCloseSnapshot({ newsDigest: null }))
                .newsDigest
        ).toBeNull();
    });

    it('같은 스냅샷은 같은 입력이다', () => {
        const snapshot = buildUsCloseSnapshot();

        expect(toMarketWrapInput(snapshot)).toEqual(
            toMarketWrapInput(structuredClone(snapshot))
        );
    });
});

describe('toMarketWrapInput: 스냅샷 v2', () => {
    const input = toMarketWrapInput(buildUsCloseSnapshotV2());

    it('새 자산은 글 입력용 라벨과 표시 형식으로 옮긴다', () => {
        expect(input.assets.map(row => row.label)).toEqual([
            '금',
            '나스닥 100',
            'WTI',
            '천연가스',
            '달러 인덱스',
            '원/달러',
            '비트코인',
        ]);
        expect(input.assets[6]).toEqual({
            label: '비트코인',
            value: '101,250.75',
            changePct: '+1.80%',
            note: '전 거래일 같은 시각 대비 +1.25%',
        });
    });

    it('같은 시각 대비 값은 코드가 만든 문장으로 싣고, 없으면 note가 없다', () => {
        expect({
            wti: input.assets[2].note,
            dollar: input.assets[4].note,
            index: input.indices[0].note,
            otherIndex: input.indices[1].note,
        }).toEqual({
            wti: '전 거래일 같은 시각 대비 -1.36%',
            dollar: null,
            index: '전 거래일 같은 시각 대비 +0.35%',
            otherIndex: null,
        });
    });

    it('note 문구는 화면 열 제목(colVsSameTime)과 같은 말이다', () => {
        const column = ko.views['market-daily'].colVsSameTime;

        expect({
            column,
            notePrefix: input.assets[2].note?.replace(/ [+-][\d.]+%$/, ''),
        }).toEqual({
            column: '전 거래일 같은 시각 대비',
            notePrefix: '전 거래일 같은 시각 대비',
        });
    });

    it('v1 스냅샷은 note가 모두 null이라 입력이 예전과 같다', () => {
        const v1 = toMarketWrapInput(buildUsCloseSnapshot());

        expect(
            [...v1.indices, ...v1.sectors, ...v1.assets].map(row => row.note)
        ).toEqual(
            Array(
                v1.indices.length + v1.sectors.length + v1.assets.length
            ).fill(null)
        );
    });

    it('core가 읽는 구조적 입력 타입 그대로다(note는 기존 필드)', () => {
        expect(Object.keys(input.assets[1]).toSorted()).toEqual([
            'changePct',
            'label',
            'note',
            'value',
        ]);
    });
});

describe('toMarketWrapInput: 결측 항목', () => {
    it('결측이 없으면 빈 목록이다', () => {
        expect(toMarketWrapInput(buildUsCloseSnapshot()).missing).toEqual([]);
    });

    it('이름은 core 규칙 문구에 맞춰 옮긴다(exDividends는 ex_dividend)', () => {
        const input = toMarketWrapInput(
            buildUsCloseSnapshot({
                missing: [
                    'earnings',
                    'exDividends',
                    'gold',
                    'news',
                    'treasury',
                ],
            })
        );

        expect(input.missing).toEqual([
            'earnings',
            'ex_dividend',
            'gold',
            'news',
            'treasury',
        ]);
    });

    it('core 문구에 없는 이름(economic, indices)은 그대로 둔다', () => {
        const input = toMarketWrapInput(
            buildUsCloseSnapshot({ missing: ['economic', 'indices'] })
        );

        expect(input.missing).toEqual(['economic', 'indices']);
    });
});

const OUTCOME = {
    symbol: 'ORCL',
    nameKo: '오라클',
    timing: 'amc' as const,
    epsActual: 1.23,
    epsEstimated: 1.1,
    revenueActual: 12_300_000_000,
    revenueEstimated: 12_000_000_000,
    reaction: { session: 'after-hours' as const, changePct: 3.2 },
};
const OUTCOME_DETAIL =
    '장후 발표, 주당순이익 1.23달러(예상 1.10달러), 매출 123억 달러(예상 120억 달러), 시간외 +3.20%';
const REMARK = {
    speaker: '월러',
    role: '연준 인사',
    event: null,
    items: [
        { summary: '금리를 말했어요.', outlet: 'Reuters', sourceId: 'news-1' },
    ],
};

describe('toMarketWrapInput: 실적 결과·발언 요지', () => {
    it('v3 스냅샷의 실적과 발언을 core 입력으로 옮긴다', () => {
        const input = toMarketWrapInput(
            buildUsCloseSnapshotV3({
                todayEarnings: [OUTCOME],
                remarks: [REMARK],
            })
        );

        expect(input.todayEarnings).toEqual([
            { label: '오라클(ORCL)', detail: OUTCOME_DETAIL },
        ]);
        expect(input.remarks).toEqual([REMARK]);
    });

    it('옛 스냅샷(v1·v2)과 필드 없는 v3는 두 필드가 입력에 없다', () => {
        for (const snapshot of [
            buildUsCloseSnapshot(),
            buildUsCloseSnapshotV2(),
            buildUsCloseSnapshotV3(),
        ]) {
            const input = toMarketWrapInput(snapshot);
            expect('todayEarnings' in input).toBe(false);
            expect('remarks' in input).toBe(false);
        }
    });

    it('v3가 아닌 옛 스냅샷에 남은 실적·발언 필드는 입력에 싣지 않는다', () => {
        const stale = Object.assign(buildUsCloseSnapshotV2(), {
            todayEarnings: [OUTCOME],
            remarks: [REMARK],
        });

        const input = toMarketWrapInput(stale);

        expect('todayEarnings' in input).toBe(false);
        expect('remarks' in input).toBe(false);
    });

    it('발언의 sourceId는 입력의 기사 id 안에 있다', () => {
        const snapshot = buildUsCloseSnapshotV3({
            remarks: [
                {
                    ...REMARK,
                    items: [{ ...REMARK.items[0], sourceId: snapshot0Id() }],
                },
            ],
        });
        const input = toMarketWrapInput(snapshot);

        const ids = new Set(input.articles.map(article => article.id));
        expect(
            input.remarks?.every(remark =>
                remark.items.every(item => ids.has(item.sourceId))
            )
        ).toBe(true);

        function snapshot0Id(): string {
            return buildUsCloseSnapshotV3().news[0].id;
        }
    });
});

describe('toWrapSectorFlow: 섹터 흐름', () => {
    const row = (symbol: string, nameKo: string, changePct: number) => ({
        symbol,
        nameKo,
        price: 100,
        changePct,
        asOf: null,
    });

    it('표에 보이는 값으로 오르내린 수를 세고, 마켓 페이지 묶음의 평균을 표에 있는 구성원으로만 낸다', () => {
        expect(
            toWrapSectorFlow(
                [
                    row('XLK', '기술', 1.2),
                    row('XLF', '금융', -0.4),
                    row('XLE', '에너지', 0.001),
                    row('XLV', '헬스케어', -1),
                ],
                [
                    { label: '성장', symbols: ['XLK', 'XLC', 'XLF'] },
                    { label: '경기민감', symbols: ['XLE', 'XLI'] },
                    { label: '방어', symbols: ['XLP', 'XLU'] },
                ]
            )
        ).toEqual({
            advancing: 1,
            declining: 2,
            unchanged: 1,
            groups: [
                {
                    label: '성장',
                    members: ['기술', '금융'],
                    averageChangePct: '+0.40%',
                },
                {
                    label: '경기민감',
                    members: ['에너지'],
                    averageChangePct: '0.00%',
                },
            ],
        });
    });

    it('표가 비면 흐름을 싣지 않는다', () => {
        expect(toWrapSectorFlow([], [])).toBeUndefined();
    });

    it('섹터 표가 비면 미국 마감 입력에 흐름 필드를 두지 않는다', () => {
        expect(
            toMarketWrapInput({ ...buildUsCloseSnapshot(), sectors: [] })
        ).not.toHaveProperty('sectorFlow');
    });

    it('미국 마감 입력은 대시보드 묶음으로 센 흐름을 싣는다', () => {
        expect(toMarketWrapInput(buildUsCloseSnapshot()).sectorFlow).toEqual({
            advancing: 1,
            declining: 2,
            unchanged: 0,
            groups: [
                {
                    label: '성장',
                    members: ['기술', '금융'],
                    averageChangePct: '+0.06%',
                },
                {
                    label: '경기민감',
                    members: ['에너지'],
                    averageChangePct: '-0.91%',
                },
            ],
        });
    });
});

describe('toMarketWrapInput: VIX 기간구조와 옵션 만기', () => {
    const term = (symbol: string, nameKo: string, price: number) => ({
        symbol,
        nameKo,
        price,
        changePct: 1.5,
        asOf: null,
    });

    it('9일물·3개월물을 자산 끝에 싣고 30일물 VIX와 견준 모양을 설명에 적는다', () => {
        const snapshot = buildUsCloseSnapshotV3({
            volatilityTerm: [
                term('^VIX9D', 'VIX 9일물', 15.8),
                term('^VIX3M', 'VIX 3개월물', 17.2),
            ],
        });

        const { assets } = toMarketWrapInput(snapshot);

        expect(assets.slice(snapshot.assets.length)).toEqual([
            {
                label: 'VIX 9일물',
                value: '15.80',
                changePct: '+1.50%',
                note: '30일물 VIX보다 높음: 며칠 안의 불안이 더 큼',
            },
            {
                label: 'VIX 3개월물',
                value: '17.20',
                changePct: '+1.50%',
                note: '30일물 VIX보다 높음: 평소 모양(콘탱고)',
            },
        ]);
    });

    it('3개월물이 30일물보다 낮으면 역전(백워데이션)이라고 적는다', () => {
        const { assets } = toMarketWrapInput(
            buildUsCloseSnapshotV3({
                volatilityTerm: [term('^VIX3M', 'VIX 3개월물', 12.1)],
            })
        );

        expect(assets.at(-1)?.note).toBe(
            '30일물 VIX보다 낮음: 단기 불안이 더 큰 역전(백워데이션)'
        );
    });

    it('지수 표에 VIX가 없으면 견줄 수 없어 설명이 없다', () => {
        const snapshot = buildUsCloseSnapshotV3({
            volatilityTerm: [term('^VIX9D', 'VIX 9일물', 15.8)],
        });

        const { assets } = toMarketWrapInput({
            ...snapshot,
            indices: snapshot.indices.filter(row => row.symbol !== 'VIX'),
        });

        expect(assets.at(-1)?.note).toBeNull();
    });

    it('기간구조가 없는 글은 자산 표만 싣는다', () => {
        const snapshot = buildUsCloseSnapshotV3();

        expect(toMarketWrapInput(snapshot).assets).toHaveLength(
            snapshot.assets.length
        );
    });

    it('다음 거래일이 옵션 만기일이면 일정 끝에 만기 줄을 싣는다', () => {
        const snapshot = buildUsCloseSnapshotV3();
        const { nextSession } = toMarketWrapInput({
            ...snapshot,
            nextSession: { ...snapshot.nextSession, optionExpiry: 'quarterly' },
        });

        expect(nextSession.economic.at(-1)).toEqual({
            label: '미국 분기 선물·옵션 동시 만기(쿼드러플 위칭)',
            detail: '주가지수 선물·옵션과 개별주식 옵션이 함께 만기',
        });
    });

    it('만기일이 아니면 만기 줄이 없다', () => {
        const snapshot = buildUsCloseSnapshotV3();

        expect(toMarketWrapInput(snapshot).nextSession.economic).toHaveLength(
            snapshot.nextSession.economic.length
        );
    });
});
