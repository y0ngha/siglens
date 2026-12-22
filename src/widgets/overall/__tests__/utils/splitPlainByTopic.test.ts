import type { OverallAnalysisResponse } from '@y0ngha/siglens-core';
import { describe, expect, it } from 'vitest';
import { splitPlainByTopic } from '@/widgets/overall/utils/splitPlainByTopic';

/** 운영에서 만든 애플 종합 분석(2026-12-22)을 줄인 것. 숫자와 낱말은 그대로다. */
const AAPL: OverallAnalysisResponse = {
    headlineKo: '애플(AAPL) 일봉은 중립 추세 안에서 갇혀 있어요.',
    technicalBulletsKo: [
        '일봉 추세는 중립이에요. 종가 342.01달러는 EMA20 위에 있어요.',
        '거래량은 20봉 평균의 0.76배예요. 11월 13일 고점 360.83달러를 정점으로 원형천장 형태가 그려지고 있어요.',
        '위쪽은 345.63달러, 346.79달러, 348.15달러가 차례로 자리해요. 아래쪽은 340.56달러, 338.39달러가 받쳐요. 323.20달러가 무너지면 구조가 확인돼요.',
    ],
    fundamentalBulletsKo: [
        '수익성과 재무 건전성은 최상위권이에요. ROE 127.61%, 영업이익률 33.01%예요. 유동비율은 1.02예요.',
        'PER 37.49는 동종 업계 중앙값보다 70.9% 높아요.',
    ],
    financialsBulletsKo: ['재무 스코어카드는 종합 A(82/100)예요.'],
    newsBulletsKo: [
        '2026 회계연도에 4,790억 달러의 사상 최대 매출과 1,360억 달러의 잉여현금흐름을 기록했어요.',
        '폴더블 아이폰의 화면 균열과 시리 기능 출시 연기, 과징금 항소가 겹쳤어요.',
    ],
    optionsBulletsKo: [
        '최대 고통 가격은 330.00달러예요. 345.00달러 콜 2,242계약과 340.00달러 풋 1,550계약에 집중됐어요.',
    ],
    investorFlowsBulletsKo: [
        '6,195개 기관이 보유했고, 기관 수는 0.16% 줄었어요.',
        '공매도는 유동주식의 1.14%이고 13.85% 늘었어요.',
    ],
    integratedConclusionKo: '종합하면 중립에 가까워요.',
    scenarios: [
        {
            name: 'bullish',
            triggerConditionKo: '345.63달러 위로 종가가 올라서면이에요.',
            priceRangeKo: '345.63달러에서 354.70달러까지예요.',
        },
        {
            name: 'bearish',
            triggerConditionKo: '340.56달러 아래로 종가가 내려가면이에요.',
            priceRangeKo: '338.39달러에서 323.20달러, 304.38달러예요.',
        },
    ],
    riskFactorsKo: [],
};

const PRICE =
    '12월 21일 종가 기준 애플 주가는 342.01달러입니다. 340.56달러 지지선과 345.63달러 저항선 사이에 있습니다.';
const VOLUME =
    '거래량은 최근 20일 평균의 0.76배입니다. 11월 13일 360.83달러를 정점으로 둥글게 꺾이고 있습니다.';
const COMPANY =
    '회사의 수익성과 재무 상태는 매우 좋습니다. 수익성 지표가 127.61%이고 영업이익이 차지하는 비율은 33.01%입니다.';
const NEWS =
    '최근에는 좋은 소식과 나쁜 소식이 함께 나왔습니다. 4,790억 달러의 매출과 1,360억 달러의 잉여현금흐름을 기록했습니다.';
const OPTIONS =
    '옵션 시장에서는 345.00달러 콜 2,242계약과 340.00달러 풋 1,550계약에 집중됐습니다.';
const FLOWS =
    '6,195개 기관이 보유했고 기관 수는 0.16% 줄었습니다. 공매도는 유동주식의 1.14%입니다.';
const CLOSING =
    '종합하면 방향은 중립에 가깝습니다. 345.63달러 위로 올라서면 354.70달러까지 열려 있습니다.';

const join = (...paragraphs: string[]): string => paragraphs.join('\n\n');
const idsOf = (
    plain: string,
    analysis: Partial<OverallAnalysisResponse> = AAPL
) => splitPlainByTopic(plain, analysis)?.map(topic => topic.id) ?? null;

describe('splitPlainByTopic', () => {
    it('문단의 숫자와 낱말로 출처를 가려 주제별로 묶는다', () => {
        expect(
            splitPlainByTopic(
                join(PRICE, VOLUME, COMPANY, NEWS, OPTIONS, FLOWS, CLOSING),
                AAPL
            )
        ).toEqual([
            { id: 'chart', paragraphs: [PRICE, VOLUME] },
            { id: 'company', paragraphs: [COMPANY] },
            { id: 'news', paragraphs: [NEWS] },
            { id: 'options', paragraphs: [OPTIONS] },
            { id: 'flows', paragraphs: [FLOWS] },
            { id: 'overall', paragraphs: [CLOSING] },
        ]);
    });

    it('떨어져 나온 같은 주제는 처음 나온 자리에 모은다', () => {
        const valuation = '주가는 같은 업종 중간값보다 70.9% 높습니다.';

        expect(
            splitPlainByTopic(join(PRICE, COMPANY, NEWS, valuation), AAPL)
        ).toEqual([
            { id: 'chart', paragraphs: [PRICE] },
            { id: 'company', paragraphs: [COMPANY, valuation] },
            { id: 'news', paragraphs: [NEWS] },
        ]);
    });

    /**
     * 시나리오는 차트의 지지·저항 가격을 되풀이한다. 가운데 문단까지 시나리오와 견주면 가격대를 설명하는 차트 문단이
     * "종합"으로 잡힌다(삼성전자 실제 글에서 나온 문제).
     */
    it('시나리오와 같은 가격을 말하는 가운데 문단은 차트로 둔다', () => {
        const levels =
            '345.63달러를 넘으면 354.70달러가, 340.56달러 아래로 가면 323.20달러와 304.38달러가 다음 가격입니다.';

        expect(
            splitPlainByTopic(join(PRICE, levels, COMPANY, CLOSING), AAPL)?.[0]
        ).toEqual({ id: 'chart', paragraphs: [PRICE, levels] });
    });

    it('숫자가 없는 문단은 겹치는 낱말로 가린다', () => {
        const story =
            '가장 큰 걱정은 접는 아이폰의 화면 균열과 시리 기능 출시 연기입니다. 과징금 항소도 겹쳤습니다.';

        expect(idsOf(join(PRICE, COMPANY, story))).toEqual([
            'chart',
            'company',
            'news',
        ]);
    });

    it('마지막 문단은 맺음말이 없어도 시나리오 가격을 말하면 결론이다', () => {
        const next =
            '가격의 방향은 종가가 345.63달러 위를 되찾는지, 340.56달러 아래로 벗어나 304.38달러까지 가는지에 따라 갈립니다.';

        expect(idsOf(join(PRICE, COMPANY, next))).toEqual([
            'chart',
            'company',
            'overall',
        ]);
    });

    it('마지막 문단이 차트와 시나리오에 똑같이 있는 가격만 말하면 차트다', () => {
        const levels = '345.63달러가 저항선이고 340.56달러가 지지선입니다.';

        expect(idsOf(join(PRICE, COMPANY, levels))).toEqual([
            'chart',
            'company',
        ]);
    });

    it('마지막 문단이라도 한 축의 이야기면 그 축이다', () => {
        expect(idsOf(join(PRICE, COMPANY, FLOWS))).toEqual([
            'chart',
            'company',
            'flows',
        ]);
    });

    it('영어 글도 같은 규칙으로 나눈다', () => {
        const english: OverallAnalysisResponse = {
            ...AAPL,
            technicalBulletsKo: [
                'The close of $342.01 sits between support at $340.56 and resistance at $345.63.',
            ],
            fundamentalBulletsKo: [
                'ROE is 127.61% and operating margin is 33.01%.',
            ],
            newsBulletsKo: ['Record fiscal 2026 revenue of $479 billion.'],
        };

        expect(
            idsOf(
                join(
                    'At the Dec 21 close, Apple was $342.01, between $340.56 and $345.63.',
                    'The business earns well: operating profit is 33.01% of sales.',
                    'Sales reached a record $479 billion in fiscal 2026.',
                    'Taken together, the balance is close to neutral.'
                ),
                english
            )
        ).toEqual(['chart', 'company', 'news', 'overall']);
    });

    it('뒤에 생긴 축의 필드가 없는 옛 공유 결과도 읽는다', () => {
        const old: Partial<OverallAnalysisResponse> = {
            technicalBulletsKo: AAPL.technicalBulletsKo,
            newsBulletsKo: AAPL.newsBulletsKo,
        };

        expect(idsOf(join(PRICE, NEWS), old)).toEqual(['chart', 'news']);
    });

    it.each([
        ['주제가 하나뿐인 글', join(PRICE, VOLUME)],
        ['빈 글', '  \n\n '],
        ['원문과 겹치는 단서가 없는 글', join('가나다라.', '마바사아.')],
    ])('%s은 나누지 않는다', (_label, plain) => {
        expect(splitPlainByTopic(plain, AAPL)).toBeNull();
    });
});
