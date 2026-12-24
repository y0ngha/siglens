import { validateMarketWrapInput } from '@y0ngha/siglens-core';
import { KR_FIXTURE_PROVISIONAL_EARNING } from '@/entities/kr-earnings/__tests__/fixtures/provisionalEarnings';
import {
    buildKrCloseSnapshot,
    buildKrPreopenSnapshot,
    KR_FIXTURE_ECONOMIC_ROW,
    KR_FIXTURE_FLOWS,
    KR_FIXTURE_FUTURES,
    KR_FIXTURE_NEXT_ROW,
    KR_FIXTURE_SOURCES,
    KR_FIXTURE_US_OVERNIGHT,
} from '@/entities/market-article/__tests__/fixtures/krSnapshots';
import { optionExpiryItems } from '../../market-report/toMarketWrapInput';
import { krEarningsDetail } from '../krEarningsDetail';
import { toKrMarketPreopenInput, toKrMarketWrapInput } from '../toKrWrapInput';

describe('toKrMarketWrapInput', () => {
    it('core 입력 검증을 통과한다(한국 마감 입력의 필수 재료와 한국 전용 구역)', () => {
        expect(
            validateMarketWrapInput(toKrMarketWrapInput(buildKrCloseSnapshot()))
        ).toEqual([]);
    });

    it('섹터 흐름은 한국 마켓 페이지 묶음으로 센다', () => {
        expect(toKrMarketWrapInput(buildKrCloseSnapshot()).sectorFlow).toEqual({
            advancing: 2,
            declining: 1,
            unchanged: 0,
            groups: [
                {
                    label: '성장/기술',
                    members: ['반도체', '2차전지'],
                    averageChangePct: '+1.13%',
                },
                {
                    label: '경기민감과 방어',
                    members: ['은행'],
                    averageChangePct: '-0.62%',
                },
            ],
        });
    });

    it('섹터 표가 비면 한국 마감 입력에 흐름 필드를 두지 않는다', () => {
        expect(
            toKrMarketWrapInput({ ...buildKrCloseSnapshot(), sectors: [] })
        ).not.toHaveProperty('sectorFlow');
    });

    it('시장을 kr로 표시하고 날짜는 한글 라벨로 옮긴다', () => {
        const input = toKrMarketWrapInput(buildKrCloseSnapshot());

        expect({ market: input.market, dateLabel: input.dateLabel }).toEqual({
            market: 'kr',
            dateLabel: '12월 11일',
        });
    });

    it('지수 행은 저장된 이름과 서식 맞춘 값·부호 있는 등락률이다', () => {
        const input = toKrMarketWrapInput(buildKrCloseSnapshot());

        expect(input.indices).toEqual([
            {
                label: '코스피',
                value: '2,543.21',
                changePct: '+1.20%',
                note: null,
            },
            {
                label: '코스닥',
                value: '812.34',
                changePct: '-0.80%',
                note: null,
            },
        ]);
    });

    it('환율 행은 원 단위 값에 `원`을 붙인다', () => {
        const input = toKrMarketWrapInput(buildKrCloseSnapshot());

        expect(input.fx).toEqual([
            {
                label: '원/달러',
                value: '1,452.30원',
                changePct: '+0.31%',
                note: null,
            },
        ]);
    });

    it('섹터 행은 ETF 가격 대신 부호 있는 등락률을 값 자리에 둔다', () => {
        const input = toKrMarketWrapInput(buildKrCloseSnapshot());

        expect(input.sectors[0]).toEqual({
            label: '반도체',
            value: '+2.15%',
            changePct: null,
            note: null,
        });
    });

    it('간밤 미국 장은 그 글의 제목을 한 줄 요약으로, 지수 표를 미국 글과 같은 이름의 행으로 싣는다', () => {
        const input = toKrMarketWrapInput(buildKrCloseSnapshot());

        expect(input.usOvernight).toEqual({
            summary:
                '12월 10일(미국 현지) 정규장 마감 기준: 12월 10일 미국 증시 마감: S&P 500 보합, 나스닥 0.16% 상승',
            rows: [
                {
                    label: 'S&P 500',
                    value: '6,071.17',
                    changePct: '+0.03%',
                    note: null,
                },
                {
                    label: '나스닥',
                    value: '19,902.81',
                    changePct: '+0.16%',
                    note: null,
                },
                {
                    label: '다우',
                    value: '44,123.40',
                    changePct: '-0.21%',
                    note: null,
                },
            ],
        });
    });

    it('간밤 지수 심볼에 캐럿이 붙어 있어도 미국 글과 같은 이름으로 싣는다', () => {
        const snapshot = buildKrCloseSnapshot();
        const usOvernight = snapshot.usOvernight;
        const input = toKrMarketWrapInput({
            ...snapshot,
            usOvernight: usOvernight && {
                ...usOvernight,
                rows: usOvernight.rows.map(row => ({
                    ...row,
                    symbol: `^${row.symbol}`,
                })),
            },
        });

        expect(input.usOvernight?.rows.map(row => row.label)).toEqual([
            'S&P 500',
            '나스닥',
            '다우',
        ]);
    });

    it('간밤 미국 장이 없으면 구역 자체를 입력에 두지 않는다', () => {
        const input = toKrMarketWrapInput(
            buildKrCloseSnapshot({ usOvernight: null })
        );

        expect('usOvernight' in input).toBe(false);
    });

    it('환율이 없으면 fx 구역을 입력에 두지 않는다', () => {
        const input = toKrMarketWrapInput(buildKrCloseSnapshot({ fx: [] }));

        expect('fx' in input).toBe(false);
    });

    it('스냅샷에 투자자별 순매수와 선물이 없으면 입력에도 두지 않는다', () => {
        const input = toKrMarketWrapInput(buildKrCloseSnapshot());

        expect({
            investorFlows: 'investorFlows' in input,
            futures: 'futures' in input,
        }).toEqual({ investorFlows: false, futures: false });
    });

    it('투자자별 순매수는 시장마다 외국인·기관·개인 순으로 부호 있는 억원 문자열이다', () => {
        const input = toKrMarketWrapInput(
            buildKrCloseSnapshot({ investorFlows: KR_FIXTURE_FLOWS })
        );

        expect(input.investorFlows).toEqual([
            {
                label: '코스피 외국인',
                value: '-1조 7,931억 원',
                changePct: null,
                note: null,
            },
            {
                label: '코스피 기관',
                value: '-4,418억 원',
                changePct: null,
                note: null,
            },
            {
                label: '코스피 개인',
                value: '+1조 6,843억 원',
                changePct: null,
                note: null,
            },
            {
                label: '코스닥 외국인',
                value: '+512억 원',
                changePct: null,
                note: null,
            },
            {
                label: '코스닥 기관',
                value: '-230억 원',
                changePct: null,
                note: null,
            },
            {
                label: '코스닥 개인',
                value: '-310억 원',
                changePct: null,
                note: null,
            },
        ]);
    });

    it('순매수가 0이면 부호 없이 0원이다', () => {
        const input = toKrMarketWrapInput(
            buildKrCloseSnapshot({
                investorFlows: [
                    { ...KR_FIXTURE_FLOWS[0], foreignNet: 0 },
                    KR_FIXTURE_FLOWS[1],
                ],
            })
        );

        expect(input.investorFlows?.[0].value).toBe('0원');
    });

    it('마감 글의 선물은 지수처럼 서식 맞춘 값과 부호 있는 등락률이다', () => {
        const input = toKrMarketWrapInput(
            buildKrCloseSnapshot({ futures: KR_FIXTURE_FUTURES })
        );

        expect(input.futures).toEqual([
            {
                label: '코스피 200 선물',
                value: '773.80',
                changePct: '-5.52%',
                note: null,
            },
        ]);
    });

    it('순매수와 선물을 실은 입력도 core 검증을 통과한다', () => {
        const input = toKrMarketWrapInput(
            buildKrCloseSnapshot({
                investorFlows: KR_FIXTURE_FLOWS,
                futures: KR_FIXTURE_FUTURES,
            })
        );

        expect(validateMarketWrapInput(input)).toEqual([]);
    });

    it('발표된 지표는 이름·실제값·예상·이전·해석을 싣는다', () => {
        const input = toKrMarketWrapInput(buildKrCloseSnapshot());

        expect(input.releasedEvents).toEqual([
            {
                name: '실업률',
                actual: '2.6%',
                estimate: '2.7%',
                previous: '2.7%',
                interpretation: '예상보다 낮게 나왔어요.',
            },
        ]);
    });

    it('실제값이 없는 지표는 발표된 지표에서 뺀다', () => {
        const input = toKrMarketWrapInput(
            buildKrCloseSnapshot({ releasedToday: [KR_FIXTURE_NEXT_ROW] })
        );

        expect(input.releasedEvents).toEqual([]);
    });

    it('예상·이전이 없는 발표 지표는 해당 값을 null로 둔다', () => {
        const input = toKrMarketWrapInput(
            buildKrCloseSnapshot({
                releasedToday: [
                    {
                        ...KR_FIXTURE_ECONOMIC_ROW,
                        estimate: null,
                        previous: null,
                    },
                ],
            })
        );

        expect(input.releasedEvents).toEqual([
            {
                name: '실업률',
                actual: '2.6%',
                estimate: null,
                previous: null,
                interpretation: '예상보다 낮게 나왔어요.',
            },
        ]);
    });

    it('뉴스 요약이 있으면 현재 동인과 주요 사건으로 옮긴다', () => {
        const input = toKrMarketWrapInput(
            buildKrCloseSnapshot({
                newsDigest: {
                    currentDriverKo: '외국인 매수세가 이어졌어요.',
                    keyEventsKo: ['반도체 수출 증가', '환율 상승'],
                },
            })
        );

        expect(input.newsDigest).toEqual({
            currentDriver: '외국인 매수세가 이어졌어요.',
            keyEvents: ['반도체 수출 증가', '환율 상승'],
        });
    });

    it('뉴스 요약이 없으면 null이다', () => {
        const input = toKrMarketWrapInput(buildKrCloseSnapshot());

        expect(input.newsDigest).toBeNull();
    });

    it('다음 거래일 일정은 예상과 이전 값을 상세로 두고 실적·배당락은 비운다', () => {
        const input = toKrMarketWrapInput(buildKrCloseSnapshot());

        expect(input.nextSession).toEqual({
            dateLabel: '12월 14일',
            economic: [
                {
                    label: '무역수지',
                    detail: '예상 55 억 달러, 이전 48 억 달러',
                },
            ],
            earnings: [],
            exDividends: [],
        });
    });

    it('실적·배당락 일정은 못 모음에 적지 않고 수집이 못 모은 것만 적는다', () => {
        const input = toKrMarketWrapInput(
            buildKrCloseSnapshot({ missing: ['news'] })
        );

        expect(input.missing).toEqual(['news']);
    });

    it('마감 뒤 브리핑만 요약으로 싣는다', () => {
        const after = toKrMarketWrapInput(
            buildKrCloseSnapshot({
                briefing: {
                    summary: '반도체가 지수를 이끌었어요.',
                    generatedAt: '2026-12-11T06:40:00.000Z',
                    afterClose: true,
                },
            })
        );
        const before = toKrMarketWrapInput(
            buildKrCloseSnapshot({
                briefing: {
                    summary: '장중 브리핑',
                    generatedAt: '2026-12-11T02:00:00.000Z',
                    afterClose: false,
                },
            })
        );

        expect({
            after: after.briefingSummary,
            before: before.briefingSummary,
        }).toEqual({ after: '반도체가 지수를 이끌었어요.', before: null });
    });

    it('기사는 id·매체·제목·요약과 발행 시각(KST)으로 옮기고, 정규장 안에 나온 기사에 장중 표시를 단다', () => {
        const input = toKrMarketWrapInput(buildKrCloseSnapshot());

        expect(input.articles[0]).toEqual({
            id: 'news-1',
            publisher: '연합뉴스',
            title: '코스피, 외국인 매수에 상승 마감',
            summary: '코스피가 반도체 업종 강세에 힘입어 올랐다고 전했어요.',
            publishedLabel: '한국 시간 오후 2시 10분',
            beforeClose: true,
        });
    });

    describe('장중 표시의 경계', () => {
        const markOf = (publishedAt: string): boolean | undefined =>
            toKrMarketWrapInput(
                buildKrCloseSnapshot({
                    news: [{ ...KR_FIXTURE_SOURCES[0], publishedAt }],
                })
            ).articles[0].beforeClose;

        it('정규장 시작(09:00 KST)에 나온 기사부터 단다', () => {
            expect(markOf('2026-12-11T00:00:00.000Z')).toBe(true);
            expect(markOf('2026-12-10T23:59:00.000Z')).toBeUndefined();
        });

        it('정규장 마감(15:30 KST)에 나온 기사부터는 달지 않는다', () => {
            expect(markOf('2026-12-11T06:29:00.000Z')).toBe(true);
            expect(markOf('2026-12-11T06:30:00.000Z')).toBeUndefined();
        });

        it('전 거래일 마감 뒤 기사는 달지 않고 발행 날짜를 시각에 붙인다', () => {
            const input = toKrMarketWrapInput(
                buildKrCloseSnapshot({
                    news: [
                        {
                            ...KR_FIXTURE_SOURCES[0],
                            publishedAt: '2026-12-10T07:00:00.000Z',
                        },
                    ],
                })
            );

            expect(input.articles[0].beforeClose).toBeUndefined();
            expect(input.articles[0].publishedLabel).toBe(
                '한국 시간 12월 10일 오후 4시'
            );
        });
    });

    it('장 시작 전 입력의 기사는 발행 시각만 싣고 장중 표시는 달지 않는다', () => {
        const input = toKrMarketPreopenInput(
            buildKrPreopenSnapshot({ news: KR_FIXTURE_SOURCES })
        );

        expect(input.articles?.[0].publishedLabel).toBe(
            '한국 시간 오후 2시 10분'
        );
        expect(input.articles?.[0].beforeClose).toBeUndefined();
    });

    it('지수 행이 없는 입력은 core가 못 모은 자료(missing_data)로 본다', () => {
        const problems = validateMarketWrapInput(
            toKrMarketWrapInput(buildKrCloseSnapshot({ indices: [] }))
        );

        expect(problems.map(problem => problem.kind)).toEqual(['missing_data']);
    });
});

describe('한국 활성 이슈', () => {
    const issue = {
        slug: 'kr-bok-20261210',
        title: '금통위가 기준금리를 동결했어요',
        summary: '시장 예상대로 동결했어요.',
        topic: 'monetary_policy' as const,
        firstSeenAt: '2026-12-10T01:00:00.000Z',
    };
    const expected = {
        title: '금통위가 기준금리를 동결했어요',
        summary: '시장 예상대로 동결했어요.',
        topic: '통화정책',
        firstSeenAt: '12월 10일 10시',
    };

    it('마감 입력에 한국어 주제 이름과 한국 시간 첫 보도 시각으로 싣고 core 검증을 통과한다', () => {
        const input = toKrMarketWrapInput(
            buildKrCloseSnapshot({ activeIssues: [issue] })
        );

        expect(input.activeIssues).toEqual([expected]);
        expect(validateMarketWrapInput(input)).toEqual([]);
    });

    it('개장 전 입력에도 싣는다', () => {
        const input = toKrMarketPreopenInput(
            buildKrPreopenSnapshot({ activeIssues: [issue] })
        );

        expect(input.activeIssues).toEqual([expected]);
    });

    it('스냅샷에 이슈가 없으면 입력에도 필드를 두지 않는다', () => {
        expect(
            'activeIssues' in toKrMarketWrapInput(buildKrCloseSnapshot())
        ).toBe(false);
        expect(
            'activeIssues' in toKrMarketPreopenInput(buildKrPreopenSnapshot())
        ).toBe(false);
    });
});

describe('toKrMarketPreopenInput', () => {
    it('core 입력 검증을 통과한다(선물 없이 간밤 미국 장이 있는 개장 전)', () => {
        expect(
            validateMarketWrapInput(
                toKrMarketPreopenInput(buildKrPreopenSnapshot())
            )
        ).toEqual([]);
    });

    it('간밤 미국 장도 선물도 없으면 core가 못 모은 자료로 본다', () => {
        const problems = validateMarketWrapInput(
            toKrMarketPreopenInput(
                buildKrPreopenSnapshot({ usOvernight: null })
            )
        );

        expect(problems.map(problem => problem.kind)).toEqual(['missing_data']);
    });

    it('개장 전 글이고 한국 시장이며 선물이 없으면 빈 배열이다', () => {
        const input = toKrMarketPreopenInput(buildKrPreopenSnapshot());

        expect({
            session: input.session,
            market: input.market,
            futures: input.futures,
            hasFlows: 'investorFlows' in input,
        }).toEqual({
            session: 'preopen',
            market: 'kr',
            futures: [],
            hasFlows: false,
        });
    });

    it('전 거래일 종가에 멈춘 선물은 간밤 미국 장이 있으면 싣지 않고, 야간 체결은 싣는다', () => {
        const futuresOf = (asOf: string) =>
            toKrMarketPreopenInput(
                buildKrPreopenSnapshot({
                    futures: [{ ...KR_FIXTURE_FUTURES[0], asOf }],
                })
            ).futures;

        expect(futuresOf('2026-12-10T06:35:00.000Z')).toEqual([]);
        expect(futuresOf('2026-12-10T21:30:00.000Z')).toHaveLength(1);
    });

    it('개장 전 선물이 전 거래일 종가에 멈춘 값이면 note가 종가이고 지금 거래가 아니라고 못 박는다', () => {
        const input = toKrMarketPreopenInput(
            buildKrPreopenSnapshot({
                usOvernight: null,
                futures: [
                    {
                        ...KR_FIXTURE_FUTURES[0],
                        price: 819.05,
                        changePct: 1.98,
                        asOf: '2026-12-10T06:35:00.000Z',
                    },
                ],
            })
        );

        expect(input.futures).toEqual([
            {
                label: '코스피 200 선물',
                value: '819.05',
                changePct: '+1.98%',
                note: '전 거래일 정규장 종가(한국 시간 12월 10일 오후 3시 35분 마지막 체결)이고 지금 거래 중인 가격이 아니다',
            },
        ]);
    });

    it('월요일 글에서 금요일 종가는 금요일 날짜로 밝힌다', () => {
        const input = toKrMarketPreopenInput(
            buildKrPreopenSnapshot({
                usOvernight: null,
                sessionDate: '2026-12-14',
                futures: [
                    {
                        ...KR_FIXTURE_FUTURES[0],
                        asOf: '2026-12-11T06:35:00.000Z',
                    },
                ],
            })
        );

        expect(input.futures[0]?.note).toBe(
            '전 거래일 정규장 종가(한국 시간 12월 11일 오후 3시 35분 마지막 체결)이고 지금 거래 중인 가격이 아니다'
        );
    });

    it('야간 체결이면 체결 시각만 note에 단다', () => {
        const input = toKrMarketPreopenInput(
            buildKrPreopenSnapshot({
                futures: [
                    {
                        ...KR_FIXTURE_FUTURES[0],
                        asOf: '2026-12-10T21:30:00.000Z',
                    },
                ],
            })
        );

        expect(input.futures[0]?.note).toBe(
            '한국 시간 오전 6시 30분 체결 기준'
        );
    });

    it('개장 전 입력은 전 거래일 순매수를 싣고 core 검증을 통과한다', () => {
        const input = toKrMarketPreopenInput(
            buildKrPreopenSnapshot({
                investorFlows: KR_FIXTURE_FLOWS,
                futures: KR_FIXTURE_FUTURES,
            })
        );

        expect({
            flows: input.investorFlows?.length,
            problems: validateMarketWrapInput(input),
        }).toEqual({ flows: 6, problems: [] });
    });

    it('오늘 일정의 시각은 한국 시간 문구로 옮긴다', () => {
        const input = toKrMarketPreopenInput(buildKrPreopenSnapshot());

        expect(input.today).toEqual({
            dateLabel: '12월 11일',
            economic: [
                {
                    label: '실업률',
                    detail: '한국 시간 오전 9시, 예상 2.7%, 이전 2.7%',
                },
            ],
            earnings: [],
            exDividends: [],
        });
    });

    it('상세가 없는 오늘 일정은 시각만 상세로 둔다', () => {
        const input = toKrMarketPreopenInput(
            buildKrPreopenSnapshot({
                today: {
                    date: '2026-12-11',
                    economic: [
                        {
                            ...KR_FIXTURE_ECONOMIC_ROW,
                            estimate: null,
                            previous: null,
                        },
                    ],
                },
            })
        );

        expect(input.today.economic).toEqual([
            { label: '실업률', detail: '한국 시간 오전 9시' },
        ]);
    });

    it('이미 발표된 오늘 지표는 발표됐다고 적고 결과를 싣는다', () => {
        const input = toKrMarketPreopenInput(
            buildKrPreopenSnapshot({
                today: {
                    date: '2026-12-11',
                    economic: [
                        {
                            ...KR_FIXTURE_ECONOMIC_ROW,
                            nameKo: '소비자심리지수',
                            date: '2026-12-10T21:00:00.000Z',
                            unit: null,
                            actual: 102,
                            estimate: 104.5,
                            previous: 103.1,
                        },
                    ],
                },
            })
        );

        expect(input.today.economic).toEqual([
            {
                label: '소비자심리지수',
                detail: '한국 시간 오전 6시에 이미 발표됨, 결과 102, 예상 104.5, 이전 103.1',
            },
        ]);
    });

    it('체결 시각이 없는 선물은 note가 null이다', () => {
        const input = toKrMarketPreopenInput(
            buildKrPreopenSnapshot({
                usOvernight: null,
                futures: [{ ...KR_FIXTURE_FUTURES[0], asOf: null }],
            })
        );

        expect(input.futures.map(row => row.note)).toEqual([null]);
    });

    it('환율이 없으면 fx 구역을 두지 않는다', () => {
        const input = toKrMarketPreopenInput(
            buildKrPreopenSnapshot({ fx: [] })
        );

        expect('fx' in input).toBe(false);
    });

    it('간밤 미국 장이 없으면 구역 자체를 두지 않는다', () => {
        const input = toKrMarketPreopenInput(
            buildKrPreopenSnapshot({ usOvernight: null })
        );

        expect('usOvernight' in input).toBe(false);
    });

    it('전 거래일 마감 글은 정규장 날짜를 앞세운 제목을 요약으로 싣는다', () => {
        const input = toKrMarketPreopenInput(buildKrPreopenSnapshot());

        expect(input.previousClose).toEqual({
            summary:
                '12월 10일 정규장 마감 기준: 12월 10일 코스피 마감: 코스피 0.50% 하락',
            url: '/market/daily/kr/2026-12-10',
        });
    });

    it('전 거래일 마감 글이 없으면 필드를 두지 않는다', () => {
        const input = toKrMarketPreopenInput(
            buildKrPreopenSnapshot({ previousClose: null })
        );

        expect('previousClose' in input).toBe(false);
    });

    it('환율과 간밤 미국 장을 싣고 실적·배당락은 못 모음에 적지 않는다', () => {
        const input = toKrMarketPreopenInput(buildKrPreopenSnapshot());

        expect({
            fx: input.fx?.[0].value,
            overnight: input.usOvernight?.rows.length,
            missing: input.missing,
        }).toEqual({
            fx: '1,452.30원',
            overnight: 3,
            missing: [],
        });
    });
});

describe('한국 글 입력: 아시아 증시·국고채·간밤 원자재', () => {
    const asiaRow = (symbol: string, nameKo: string, asOf: string) => ({
        symbol,
        nameKo,
        price: 38_512.4,
        changePct: -0.42,
        asOf,
    });

    it('아시아 지수는 체결 시각을 달고, 마감 전 시장은 아직 장중이라고 적는다', () => {
        const input = toKrMarketWrapInput(
            buildKrCloseSnapshot({
                asiaIndices: [
                    // 15:30 KST, 닛케이 마감.
                    asiaRow('^N225', '닛케이 225', '2026-12-11T06:30:00.000Z'),
                    // 16:00 KST, 항셍은 17:10 KST에 끝난다.
                    asiaRow('^HSI', '항셍', '2026-12-11T07:00:00.000Z'),
                ],
            })
        );

        expect(input.assets).toEqual([
            {
                label: '닛케이 225',
                value: '38,512.40',
                changePct: '-0.42%',
                note: '한국 시간 오후 3시 30분 기준',
            },
            {
                label: '항셍',
                value: '38,512.40',
                changePct: '-0.42%',
                note: '한국 시간 오후 4시 기준, 아직 장중',
            },
        ]);
    });

    it('국고채는 기준일과 전일 대비 변화(%p)를 싣는다', () => {
        const input = toKrMarketWrapInput(
            buildKrCloseSnapshot({
                krTreasury: {
                    asOf: '2026-12-10',
                    year3: 2.913,
                    year10: 3.106,
                    prevYear3: 2.95,
                    prevYear10: null,
                },
            })
        );

        expect(input.treasury).toEqual([
            {
                label: '국고채 3년물 금리',
                value: '2.91%',
                changePct: null,
                note: '기준일 12월 10일, 전일 대비 -0.04%p',
            },
            {
                label: '국고채 10년물 금리',
                value: '3.11%',
                changePct: null,
                note: '기준일 12월 10일',
            },
        ]);
    });

    it('옛 스냅샷(필드 없음)은 자산·국채 표가 비고 core 검증을 통과한다', () => {
        const input = toKrMarketWrapInput(buildKrCloseSnapshot());

        expect({
            assets: input.assets,
            treasury: input.treasury,
            problems: validateMarketWrapInput(input),
        }).toEqual({ assets: [], treasury: [], problems: [] });
    });

    it('새 필드가 차 있어도 core 검증을 통과한다', () => {
        const input = toKrMarketWrapInput(
            buildKrCloseSnapshot({
                asiaIndices: [
                    asiaRow('^N225', '닛케이 225', '2026-12-11T06:30:00.000Z'),
                ],
                krTreasury: {
                    asOf: '2026-12-10',
                    year3: 2.91,
                    year10: 3.1,
                    prevYear3: null,
                    prevYear10: null,
                },
            })
        );

        expect(validateMarketWrapInput(input)).toEqual([]);
    });

    it('대형주는 이름·원 단위 종가·부호 있는 등락률 행이 되고, 없으면 필드째 뺀다', () => {
        const withMoves = toKrMarketWrapInput(
            buildKrCloseSnapshot({
                stockMoves: [
                    {
                        symbol: '005930.KS',
                        nameKo: '삼성전자',
                        price: 71_300,
                        changePct: -0.42,
                        asOf: '2026-12-11T06:30:00.000Z',
                    },
                ],
            })
        );

        expect({
            rows: withMoves.stockMoves,
            absent: 'stockMoves' in toKrMarketWrapInput(buildKrCloseSnapshot()),
        }).toEqual({
            rows: [
                {
                    label: '삼성전자',
                    value: '71,300원',
                    changePct: '-0.42%',
                    note: null,
                },
            ],
            absent: false,
        });
    });

    const overnight = {
        ...KR_FIXTURE_US_OVERNIGHT,
        assets: [
            {
                symbol: 'CL=F',
                nameKo: 'WTI 원유',
                price: 58.2,
                changePct: -1.4,
                asOf: '2026-12-10T21:00:00.000Z',
            },
        ],
        treasury10y: { asOf: '2026-12-10', value: 4.38, previous: 4.4 },
    };

    it('간밤 미국 장 행 뒤에 WTI·금과 미국 국채 10년물을 붙인다(마감 글)', () => {
        const input = toKrMarketWrapInput(
            buildKrCloseSnapshot({ usOvernight: overnight })
        );

        expect(input.usOvernight?.rows.slice(3)).toEqual([
            {
                label: 'WTI 원유',
                value: '58.20',
                changePct: '-1.40%',
                note: '미국 마감 기준',
            },
            {
                label: '미국 국채 10년물 금리',
                value: '4.38%',
                changePct: null,
                note: '기준일 12월 10일, 전일 대비 -0.02%p',
            },
        ]);
    });

    it('장 시작 전 글도 간밤 원자재·미국 금리를 싣는다', () => {
        const input = toKrMarketPreopenInput(
            buildKrPreopenSnapshot({ usOvernight: overnight })
        );
        const labels = input.usOvernight?.rows.map(row => row.label);

        expect(labels?.slice(3)).toEqual(['WTI 원유', '미국 국채 10년물 금리']);
    });
});

const REMARK = {
    speaker: '월러',
    role: '연준 인사',
    event: null,
    items: [
        { summary: '금리를 말했어요.', outlet: 'Reuters', sourceId: 'news-1' },
    ],
};

describe('한국 글 입력: 발언 요지', () => {
    it('마감·장 시작 전 입력 모두 remarks를 옮기고 실적 필드는 없다', () => {
        const close = toKrMarketWrapInput(
            buildKrCloseSnapshot({ remarks: [REMARK] })
        );
        const preopen = toKrMarketPreopenInput(
            buildKrPreopenSnapshot({ remarks: [REMARK] })
        );

        expect([close.remarks, preopen.remarks]).toEqual([[REMARK], [REMARK]]);
        expect('todayEarnings' in close).toBe(false);
        expect('todayEarnings' in preopen).toBe(false);
    });

    it('장 시작 전 입력만 발언 요약 앞에 기사 발행 시각(KST)을 붙인다', () => {
        const stamped = {
            ...REMARK,
            items: [
                {
                    ...REMARK.items[0],
                    publishedAt: '2026-12-11T07:40:00.000Z',
                },
            ],
        };

        const close = toKrMarketWrapInput(
            buildKrCloseSnapshot({ remarks: [stamped] })
        );
        const preopen = toKrMarketPreopenInput(
            buildKrPreopenSnapshot({ remarks: [stamped] })
        );

        expect([
            close.remarks?.[0].items[0].summary,
            preopen.remarks?.[0].items[0].summary,
        ]).toEqual([
            '금리를 말했어요.',
            '12월 11일 16시 보도: 금리를 말했어요.',
        ]);
    });

    it('없으면 필드가 없다', () => {
        expect('remarks' in toKrMarketWrapInput(buildKrCloseSnapshot())).toBe(
            false
        );
        expect(
            'remarks' in toKrMarketPreopenInput(buildKrPreopenSnapshot())
        ).toBe(false);
    });
});

describe('한국 잠정 실적', () => {
    const expected = [
        {
            label: '삼성전자',
            detail: krEarningsDetail(KR_FIXTURE_PROVISIONAL_EARNING),
        },
    ];

    it('마감 입력의 todayEarnings로 싣고 core 검증을 통과한다', () => {
        const input = toKrMarketWrapInput(
            buildKrCloseSnapshot({
                provisionalEarnings: [KR_FIXTURE_PROVISIONAL_EARNING],
            })
        );

        expect(input.todayEarnings).toEqual(expected);
        expect(validateMarketWrapInput(input)).toEqual([]);
    });

    it('개장 전 입력의 todayEarnings로 싣고 core 검증을 통과한다', () => {
        const input = toKrMarketPreopenInput(
            buildKrPreopenSnapshot({
                provisionalEarnings: [KR_FIXTURE_PROVISIONAL_EARNING],
            })
        );

        expect(input.todayEarnings).toEqual(expected);
        expect(validateMarketWrapInput(input)).toEqual([]);
    });

    it('스냅샷에 잠정 실적이 없으면 입력에도 필드를 두지 않는다', () => {
        expect(
            'todayEarnings' in toKrMarketWrapInput(buildKrCloseSnapshot())
        ).toBe(false);
        expect(
            'todayEarnings' in toKrMarketPreopenInput(buildKrPreopenSnapshot())
        ).toBe(false);
    });

    it('잠정 실적을 실어도 예정 실적 일정을 못 모음에 적지 않는다', () => {
        const input = toKrMarketWrapInput(
            buildKrCloseSnapshot({
                provisionalEarnings: [KR_FIXTURE_PROVISIONAL_EARNING],
            })
        );

        expect(input.missing).not.toContain('earnings');
    });
});

describe('한국 글 입력: 코스피200 옵션 만기', () => {
    it('마감 글은 다음 세션, 장 전 글은 오늘 일정 끝에 만기 줄을 붙인다', () => {
        const close = buildKrCloseSnapshot();
        const preopen = buildKrPreopenSnapshot();
        const closeInput = toKrMarketWrapInput({
            ...close,
            nextSession: { ...close.nextSession, optionExpiry: 'quarterly' },
        });
        const preopenInput = toKrMarketPreopenInput({
            ...preopen,
            today: { ...preopen.today, optionExpiry: 'monthly' },
        });

        expect(closeInput.nextSession.economic).toEqual([
            ...toKrMarketWrapInput(close).nextSession.economic,
            ...optionExpiryItems('kr', 'quarterly'),
        ]);
        expect(preopenInput.today.economic).toEqual([
            ...toKrMarketPreopenInput(preopen).today.economic,
            ...optionExpiryItems('kr', 'monthly'),
        ]);
        expect(validateMarketWrapInput(closeInput)).toEqual([]);
    });

    it('미국과 한국의 만기 줄은 서로 다르다', () => {
        expect(optionExpiryItems('kr', 'quarterly')).not.toEqual(
            optionExpiryItems('us', 'quarterly')
        );
    });
});
