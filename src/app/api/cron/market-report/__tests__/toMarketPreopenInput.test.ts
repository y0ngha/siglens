import { describe, expect, it } from 'vitest';
import {
    FIXTURE_FUTURES,
    FIXTURE_PREOPEN_SOURCES,
    FIXTURE_TODAY_ECONOMIC_ROW,
    buildUsPreopenSnapshot,
} from '@/entities/market-article/__tests__/fixtures/usPreopenSnapshot';
import { kstTimeLabel, toMarketPreopenInput } from '../toMarketPreopenInput';
import { optionExpiryItems } from '../toMarketWrapInput';

describe('kstTimeLabel', () => {
    // 세션 날짜(ET) 2026-12-10의 발표 시각을 한국 시간(UTC+9)으로 옮긴다. 한국 날짜가 같으면 날짜를 쓰지 않는다.
    it.each([
        ['2026-12-10T13:30:00.000Z', '한국 시간 밤 10시 30분'],
        ['2026-12-10T01:00:00.000Z', '한국 시간 오전 10시'],
        ['2026-12-10T03:00:00.000Z', '한국 시간 오후 12시'],
        ['2026-12-10T08:15:00.000Z', '한국 시간 오후 5시 15분'],
    ])('%s는 %s다', (iso, expected) => {
        expect(kstTimeLabel(iso, '2026-12-10')).toBe(expected);
    });

    it('한국 날짜가 미국 세션 날짜와 다르면 날짜를 앞에 붙인다', () => {
        expect(kstTimeLabel('2026-12-10T19:00:00.000Z', '2026-12-10')).toBe(
            '한국 시간 12월 11일 새벽 4시'
        );
    });

    it('정각이면 분을 쓰지 않고 자정은 새벽 12시다', () => {
        expect(kstTimeLabel('2026-12-10T15:00:00.000Z', '2026-12-11')).toBe(
            '한국 시간 새벽 12시'
        );
    });

    it('정오 이후 12시간제로 옮긴다(오후 1시, 밤 11시)', () => {
        expect(kstTimeLabel('2026-12-10T04:00:00.000Z', '2026-12-10')).toBe(
            '한국 시간 오후 1시'
        );
        expect(kstTimeLabel('2026-12-10T14:00:00.000Z', '2026-12-10')).toBe(
            '한국 시간 밤 11시'
        );
    });
});

describe('toMarketPreopenInput', () => {
    const input = toMarketPreopenInput(buildUsPreopenSnapshot());

    it('세션과 날짜 문구, 반장일 여부를 싣는다', () => {
        expect(input.session).toBe('preopen');
        expect(input.dateLabel).toBe('12월 10일');
        expect(input.today.dateLabel).toBe('12월 10일');
        expect(
            toMarketPreopenInput(buildUsPreopenSnapshot({ earlyClose: true }))
                .earlyClose
        ).toBe(true);
    });

    it('선물은 이름, 레벨, 부호가 붙은 등락률로 옮기고 소수 둘째 자리다(부동소수 잡음 없음)', () => {
        expect(input.futures).toEqual([
            {
                label: 'S&P 500 선물',
                value: '6,080.25',
                changePct: '+0.30%',
                note: '전 거래일 정산가 대비',
            },
            {
                label: '나스닥 100 선물',
                value: '21,650.75',
                changePct: '+0.45%',
                note: '전 거래일 정산가 대비',
            },
            {
                label: '다우 선물',
                value: '44,200.00',
                changePct: '-0.03%',
                note: '전 거래일 정산가 대비',
            },
            {
                label: '러셀 2000 선물',
                value: '2,351.90',
                changePct: '+0.20%',
                note: '전 거래일 정산가 대비',
            },
        ]);
        expect(input.futures).toHaveLength(FIXTURE_FUTURES.length);
    });

    it('오늘 경제지표는 한국 시간과 예상·이전 값을 한 줄로 싣는다(발표 전이라 실제 값은 없다)', () => {
        expect(FIXTURE_TODAY_ECONOMIC_ROW.actual).toBeNull();
        expect(input.today.economic).toEqual([
            {
                label: '신규 실업수당 청구 건수',
                detail: '한국 시간 밤 10시 30분, 예상 22만 5,000, 이전 22만 4,000',
            },
        ]);
    });

    describe('실제 값이 있는 오늘 지표', () => {
        // 스냅샷은 2026-12-10T13:20Z에 모았다.
        const detailOf = (row: Partial<typeof FIXTURE_TODAY_ECONOMIC_ROW>) =>
            toMarketPreopenInput(
                buildUsPreopenSnapshot({
                    today: {
                        date: '2026-12-10',
                        economic: [
                            {
                                ...FIXTURE_TODAY_ECONOMIC_ROW,
                                date: '2026-12-10T13:15:00.000Z',
                                ...row,
                            },
                        ],
                        earnings: [],
                        exDividends: [],
                    },
                })
            ).today.economic[0]?.detail;

        it('글을 쓰기 전에 나왔으면 발표됐다고 적고 결과를 싣는다', () => {
            expect(detailOf({ actual: 230 })).toBe(
                '한국 시간 밤 10시 15분에 이미 발표됨, 결과 23만, 예상 22만 5,000, 이전 22만 4,000'
            );
            expect(detailOf({ actual: 0 })).toContain('이미 발표됨, 결과 0');
            // 모은 시각과 같은 시각의 발표도 이미 나온 것이다.
            expect(
                detailOf({ actual: 230, date: '2026-12-10T13:20:00.000Z' })
            ).toContain('이미 발표됨, 결과 23만');
        });

        it('자료를 모은 시각 뒤의 발표면 결과를 싣지 않는다', () => {
            expect(
                detailOf({ actual: 230, date: '2026-12-10T13:30:00.000Z' })
            ).toBe('한국 시간 밤 10시 30분, 예상 22만 5,000, 이전 22만 4,000');
        });

        it('예상·이전이 없는 0은 자리표시값이라 결과로 싣지 않는다', () => {
            expect(
                detailOf({ actual: 0, estimate: null, previous: null })
            ).toBe('한국 시간 밤 10시 15분');
        });
    });

    it('예상·이전이 없는 지표는 시각만 싣는다', () => {
        const row = {
            ...FIXTURE_TODAY_ECONOMIC_ROW,
            estimate: null,
            previous: null,
        };

        const result = toMarketPreopenInput(
            buildUsPreopenSnapshot({
                today: {
                    date: '2026-12-10',
                    economic: [row],
                    earnings: [],
                    exDividends: [],
                },
            })
        );

        expect(result.today.economic[0]?.detail).toBe('한국 시간 밤 10시 30분');
    });

    it('실적은 장 시작 전(bmo) 종목만 싣고 장 마감 후·시점 미정은 입력에서 뺀다', () => {
        const result = toMarketPreopenInput(
            buildUsPreopenSnapshot({
                today: {
                    date: '2026-12-10',
                    economic: [],
                    earnings: [
                        {
                            symbol: 'ORCL',
                            nameKo: '오라클',
                            timing: 'bmo',
                            epsEstimated: 1.47,
                        },
                        {
                            symbol: 'ADBE',
                            nameKo: '어도비',
                            timing: 'amc',
                            epsEstimated: 4.9,
                        },
                        {
                            symbol: 'LULU',
                            nameKo: '룰루레몬',
                            timing: null,
                            epsEstimated: 5.1,
                        },
                        {
                            symbol: 'KR',
                            nameKo: '크로거',
                            timing: 'bmo',
                            epsEstimated: null,
                        },
                    ],
                    exDividends: [
                        { symbol: 'XOM', nameKo: '엑슨모빌', amount: 0.99 },
                    ],
                },
            })
        );

        expect(result.today.earnings).toEqual([
            {
                label: '오라클(ORCL)',
                detail: '장 시작 전, 예상 주당순이익 1.47달러',
            },
            { label: '크로거(KR)', detail: '장 시작 전' },
        ]);
        expect(result.today.exDividends).toEqual([
            {
                label: '엑슨모빌(XOM)',
                detail: '주당 0.99달러, 이날부터 사면 이번 배당을 받지 못함',
            },
        ]);
    });

    it('전 거래일 마감 글은 정규장 날짜를 앞세운 제목을 요약으로 싣고 링크는 함께 넘긴다', () => {
        expect(input.previousClose).toEqual({
            summary:
                '12월 9일 정규장 마감 기준: 12월 9일 미국 증시 마감: S&P 500 보합, 나스닥 0.16% 상승',
            url: '/market/daily/us/2026-12-09',
        });
        expect(
            'previousClose' in
                toMarketPreopenInput(
                    buildUsPreopenSnapshot({ previousClose: null })
                )
        ).toBe(false);
    });

    it('시장 기대는 있을 때만 싣는다', () => {
        expect(input.expectations?.length).toBeGreaterThan(0);
        expect(
            'expectations' in
                toMarketPreopenInput(
                    buildUsPreopenSnapshot({ expectations: null })
                )
        ).toBe(false);
    });

    it('기사는 id와 매체, 제목, 요약만 싣는다', () => {
        expect(input.articles).toEqual(
            FIXTURE_PREOPEN_SOURCES.map(source => ({
                id: source.id,
                publisher: source.publisher,
                title: source.titleKo,
                summary: source.summaryKo,
            }))
        );
    });

    it('못 모은 항목 이름을 core 규칙 문구에 맞춘다(exDividends는 ex_dividend)', () => {
        const result = toMarketPreopenInput(
            buildUsPreopenSnapshot({
                missing: ['exDividends', 'premarket', 'news'],
            })
        );

        expect(result.missing).toEqual(['ex_dividend', 'premarket', 'news']);
    });

    it('프리마켓 특징 종목이 없는 스냅샷은 premarketMovers를 싣지 않는다', () => {
        expect('premarketMovers' in input).toBe(false);
    });

    it('프리마켓 특징 종목을 표시용 문자열 행으로 옮긴다', () => {
        const result = toMarketPreopenInput(
            buildUsPreopenSnapshot({
                premarketMovers: [
                    {
                        symbol: 'NVDA',
                        nameKo: '엔비디아',
                        price: 1140.5,
                        changePct: -3.46,
                        asOf: '2026-12-10T13:15:00.000Z',
                    },
                ],
            })
        );

        expect(result.premarketMovers).toEqual([
            {
                label: '엔비디아(NVDA)',
                value: '1140.50달러',
                changePct: '-3.46%',
                note: '프리마켓, 전 거래일 종가 대비',
            },
        ]);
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

describe('toMarketPreopenInput: 밤사이 실적·발언', () => {
    it('밤사이 실적은 todayEarnings로, 발언은 remarks로 옮긴다', () => {
        const input = toMarketPreopenInput(
            buildUsPreopenSnapshot({
                overnightEarnings: [
                    {
                        ...OUTCOME,
                        reaction: { session: 'pre-market', changePct: 3.2 },
                    },
                ],
                remarks: [REMARK],
            })
        );

        expect(input.todayEarnings).toEqual([
            {
                label: '오라클(ORCL)',
                detail: OUTCOME_DETAIL.replace('시간외', '프리마켓'),
            },
        ]);
        expect(input.remarks).toEqual([REMARK]);
    });

    it('발언 요약 앞에 기사 발행 시각(미국 동부 시간)을 붙여 낮 발언을 간밤으로 쓰지 않게 한다', () => {
        const input = toMarketPreopenInput(
            buildUsPreopenSnapshot({
                remarks: [
                    {
                        ...REMARK,
                        items: [
                            {
                                ...REMARK.items[0],
                                publishedAt: '2026-12-11T21:40:00.000Z',
                            },
                        ],
                    },
                ],
            })
        );

        expect(input.remarks?.[0].items[0].summary).toBe(
            '12월 11일 16시(미국 동부 시간) 보도: 금리를 말했어요.'
        );
    });

    it('없으면 두 필드가 입력에 없다', () => {
        const input = toMarketPreopenInput(buildUsPreopenSnapshot());

        expect('todayEarnings' in input).toBe(false);
        expect('remarks' in input).toBe(false);
    });
});

describe('toMarketPreopenInput: 옵션 만기', () => {
    it('오늘이 만기일이면 일정 끝에 만기 줄을 붙이고, 아니면 붙이지 않는다', () => {
        const base = buildUsPreopenSnapshot();
        const plain = toMarketPreopenInput(base);
        const expiry = toMarketPreopenInput({
            ...base,
            today: { ...base.today, optionExpiry: 'monthly' },
        });

        expect(expiry.today.economic).toEqual([
            ...plain.today.economic,
            ...optionExpiryItems('us', 'monthly'),
        ]);
        expect(optionExpiryItems('us', undefined)).toEqual([]);
    });
});
