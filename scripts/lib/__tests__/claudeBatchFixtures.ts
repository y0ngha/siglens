import type {
    MacroExplainerDraft,
    MacroExplainerInput,
} from '@y0ngha/siglens-core';

/** 코어 점검을 통과하는 최소 입력과 초안(실제 사실이 아니라 점검용 문장). */
export const INPUT: MacroExplainerInput = {
    kind: 'term',
    topic: { titleKo: '소비자물가지수', slug: 'cpi' },
    sources: [
        {
            id: 's1',
            publisher: '미국 노동통계국',
            url: 'https://www.bls.gov/cpi/',
            title: 'CPI home',
            text: 'The Consumer Price Index measures the average change over time in the prices paid by urban consumers for a market basket of consumer goods and services.',
        },
        {
            id: 's2',
            publisher: '미국 노동통계국',
            url: 'https://www.bls.gov/cpi/faq',
            title: 'CPI FAQ',
            text: 'The CPI is published every month.',
        },
    ],
};

export const GOOD_DRAFT: MacroExplainerDraft = {
    titleKo: '소비자물가지수',
    summaryKo:
        '소비자물가지수는 도시 소비자가 사는 상품과 서비스 가격의 평균 변화를 재는 지표예요.',
    sections: [
        {
            heading: '정의',
            body: '미국 노동통계국은 소비자물가지수가 도시 소비자가 사는 상품과 서비스 바구니 가격의 시간에 따른 평균 변화를 잰다고 밝혔어요.',
            sourceIds: ['s1'],
        },
        {
            heading: '발표 주기',
            body: '미국 노동통계국은 소비자물가지수를 매월 발표한다고 밝혔어요.',
            sourceIds: ['s2'],
        },
    ],
    sourcesUsed: [],
};
