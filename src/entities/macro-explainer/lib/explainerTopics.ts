import type { ExplainerTopic } from '../model';

/**
 * 용어 해설 후보 — 사람이 고른 목록. 주제마다 공식 근거 주소를 함께 적는다(스펙 §5: 날짜·제도 같은 사실은 공식 출처
 * 문서만 근거). 대기열은 이 목록에서만 주제를 뽑으므로 모델이 근거를 정하지 않고, 목록 밖 지표는 만들지 않는다.
 *
 * 순서가 우선순위다(앞이 먼저). 다가오는 경제 캘린더에 이름이 잡힌 주제만 대기열에 오르고, 이미 가이드에 있는 글과
 * 겹치거나 시도가 너무 많이 거절된 주제는 빠진다(`selectExplainerTopic`).
 *
 * 주소는 허용 발행처 목록 안이어야 하고(테스트가 고정한다), 페이지가 바뀌면 받아 오지 못한다 — 그러면 그 주제는
 * `no_sources`로 건너뛴다(근거 없이 쓰지 않는다). 운영자는 켜기 전에 주소가 받아지는지 한 번 확인한다.
 * 한국 지표(한국은행·금융위원회·한국거래소)는 허용 목록에는 있지만 주소를 확인한 주제가 아직 없다 — 확인한 뒤 더한다.
 */
export const EXPLAINER_TOPICS: readonly ExplainerTopic[] = [
    {
        key: 'cpi',
        slug: 'cpi',
        titleKo: '소비자물가지수(CPI)',
        aliases: ['소비자물가지수', 'CPI', '미국 CPI'],
        calendarPattern: /\bcpi\b|consumer price/i,
        sources: [
            'https://www.bls.gov/cpi/',
            'https://www.bls.gov/cpi/questions-and-answers.htm',
        ],
    },
    {
        key: 'fomc',
        slug: 'fomc',
        titleKo: 'FOMC와 기준금리',
        aliases: ['FOMC', '연방공개시장위원회', '미국 기준금리'],
        calendarPattern: /fed interest rate|fomc|federal funds/i,
        sources: [
            'https://www.federalreserve.gov/monetarypolicy/fomc.htm',
            'https://www.federalreserve.gov/monetarypolicy/openmarket.htm',
        ],
    },
    {
        key: 'nonfarm-payrolls',
        slug: 'nonfarm-payrolls',
        titleKo: '비농업 고용지표',
        aliases: ['비농업 고용', 'NFP', '고용보고서'],
        calendarPattern: /non ?farm payrolls/i,
        sources: [
            'https://www.bls.gov/ces/',
            'https://www.bls.gov/bls/empsitquickguide.htm',
        ],
    },
    {
        key: 'unemployment-rate',
        slug: 'unemployment-rate',
        titleKo: '실업률',
        aliases: ['미국 실업률'],
        calendarPattern: /unemployment rate/i,
        sources: ['https://www.bls.gov/cps/cps_htgm.htm'],
    },
    {
        key: 'pce',
        slug: 'pce',
        titleKo: 'PCE 물가지수',
        aliases: ['PCE', '개인소비지출 물가지수', '근원 PCE'],
        calendarPattern: /\bpce\b|personal consumption/i,
        sources: [
            'https://www.bea.gov/data/personal-consumption-expenditures-price-index',
        ],
    },
    {
        key: 'gdp',
        slug: 'gdp',
        titleKo: '국내총생산(GDP)',
        aliases: ['GDP', '국내총생산', '미국 GDP'],
        calendarPattern: /\bgdp\b/i,
        sources: [
            'https://www.bea.gov/resources/learning-center/what-to-know-gdp',
        ],
    },
    {
        key: 'ppi',
        slug: 'ppi',
        titleKo: '생산자물가지수(PPI)',
        aliases: ['생산자물가지수', 'PPI'],
        calendarPattern: /\bppi\b|producer price/i,
        sources: ['https://www.bls.gov/ppi/'],
    },
    {
        key: 'jolts',
        slug: 'jolts',
        titleKo: '구인·이직 보고서(JOLTS)',
        aliases: ['JOLTS', '구인 건수', '구인이직보고서'],
        calendarPattern: /jolts|job openings/i,
        sources: ['https://www.bls.gov/jlt/'],
    },
    {
        key: 'treasury-yield',
        slug: 'treasury-yield',
        titleKo: '미국 국채 금리',
        aliases: ['국채 금리', '미국채 금리', '10년물 금리'],
        calendarPattern: /treasury|bond auction|\b\d+-year\b/i,
        sources: [
            'https://home.treasury.gov/policy-issues/financing-the-government/interest-rate-statistics',
        ],
    },
];
