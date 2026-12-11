import {
    isCoveredByExistingGuide,
    normalizeExplainerName,
    queryMatchesTopic,
    type ExistingGuideNames,
} from '../lib/explainerTopicNames';
import { EXPLAINER_TOPICS } from '../lib/explainerTopics';
import { resolveOfficialPublisher } from '../lib/officialPublishers';
import type { ExplainerTopic } from '../model';

const NONE: ExistingGuideNames = { slugs: new Set(), names: new Set() };

function topic(
    overrides: Partial<ExplainerTopic> & { key: string }
): ExplainerTopic {
    return {
        slug: overrides.key,
        titleKo: overrides.key,
        market: 'us',
        aliases: [],
        calendarPattern: new RegExp(overrides.key, 'i'),
        related: [],
        sources: ['https://www.bls.gov/cpi/'],
        ...overrides,
    };
}

describe('EXPLAINER_TOPICS(사람이 고른 목록)', () => {
    it('주제는 43개이고 미국·한국이 모두 있다', () => {
        expect(EXPLAINER_TOPICS).toHaveLength(43);
        expect(
            EXPLAINER_TOPICS.filter(item => item.market === 'us')
        ).toHaveLength(31);
        expect(
            EXPLAINER_TOPICS.filter(item => item.market === 'kr')
        ).toHaveLength(12);
    });

    it('모든 근거 주소는 허용 발행처의 https 주소이고 주제 안에서 겹치지 않는다', () => {
        for (const item of EXPLAINER_TOPICS) {
            expect(item.sources.length).toBeGreaterThan(0);
            expect(new Set(item.sources).size).toBe(item.sources.length);
            for (const url of item.sources)
                expect(resolveOfficialPublisher(url)).not.toBeNull();
        }
    });

    it('VIX의 근거는 지수 산출 기관(Cboe)이다', () => {
        const vix = EXPLAINER_TOPICS.find(item => item.key === 'vix');

        expect(
            vix?.sources.map(url => resolveOfficialPublisher(url)?.id)
        ).toEqual(['cboe']);
    });

    it('related는 목록 안의 다른 주제만 가리키고 2~4개이며 겹치지 않는다', () => {
        const keys = new Set(EXPLAINER_TOPICS.map(item => item.slug));

        for (const item of EXPLAINER_TOPICS) {
            expect(item.related.length).toBeGreaterThanOrEqual(2);
            expect(item.related.length).toBeLessThanOrEqual(4);
            expect(new Set(item.related).size).toBe(item.related.length);
            expect(item.related).not.toContain(item.slug);
            for (const slug of item.related) expect(keys.has(slug)).toBe(true);
        }
    });

    it('key와 slug가 유일하고 slug 모양이 맞다', () => {
        const keys = EXPLAINER_TOPICS.map(item => item.key);

        expect(new Set(keys).size).toBe(keys.length);
        for (const item of EXPLAINER_TOPICS) {
            expect(item.slug).toBe(item.key);
            expect(item.slug).toMatch(/^[a-z0-9][a-z0-9-]{0,79}$/);
        }
    });

    it('제목과 별칭은 정규화한 값이 주제·시장을 가로질러 겹치지 않는다', () => {
        const owners = new Map<string, string>();
        const clashes: string[] = [];
        for (const item of EXPLAINER_TOPICS)
            for (const name of [item.titleKo, ...item.aliases]) {
                const normalized = normalizeExplainerName(name);
                const owner = owners.get(normalized);
                if (owner !== undefined && owner !== item.key)
                    clashes.push(`${name}: ${owner} / ${item.key}`);
                owners.set(normalized, item.key);
            }

        expect(clashes).toEqual([]);
    });

    it('한국 주제의 이름에는 "한국"이 붙거나 한국 기관·고유 용어가 든다(미국 지표 이름과 같지 않다)', () => {
        const usNames = new Set(
            EXPLAINER_TOPICS.filter(item => item.market === 'us').flatMap(
                item =>
                    [item.titleKo, ...item.aliases].map(normalizeExplainerName)
            )
        );
        for (const item of EXPLAINER_TOPICS.filter(t => t.market === 'kr'))
            for (const name of [item.titleKo, ...item.aliases])
                expect(usNames.has(normalizeExplainerName(name))).toBe(false);
    });

    it('한국 주제는 캘린더 이름에 맞지 않는다(영문 이름이 미국 지표와 겹친다)', () => {
        const calendarNames = [
            'Unemployment Rate',
            'Inflation Rate YoY',
            'Interest Rate Decision',
            'GDP Growth Rate QoQ',
            'Exports YoY',
        ];
        for (const item of EXPLAINER_TOPICS.filter(t => t.market === 'kr'))
            for (const name of calendarNames)
                expect(item.calendarPattern.test(name)).toBe(false);
    });

    it('캘린더 패턴이 대표 지표 이름을 잡는다', () => {
        const matching = (name: string) =>
            EXPLAINER_TOPICS.filter(item =>
                item.calendarPattern.test(name)
            ).map(item => item.key);

        expect(matching('Core CPI YoY')).toEqual(['cpi']);
        expect(matching('Fed Interest Rate Decision')).toEqual(['fomc']);
        expect(matching('Non Farm Payrolls')).toEqual(['nonfarm-payrolls']);
        expect(matching('Unemployment Rate')).toEqual(['unemployment-rate']);
        expect(matching('Core PCE Price Index MoM')).toEqual(['pce']);
        expect(matching('GDP Growth Rate QoQ')).toEqual(['gdp']);
        expect(matching('Initial Jobless Claims')).toEqual(['jobless-claims']);
        expect(matching('Retail Sales MoM')).toEqual(['retail-sales']);
        expect(matching('EIA Crude Oil Stocks Change')).toEqual([
            'crude-oil-inventories',
        ]);
        expect(matching('CFTC S&P 500 Speculative Net Positions')).toEqual([
            'cot-report',
        ]);
    });
});

describe('normalizeExplainerName', () => {
    it('대소문자·공백·괄호·가운뎃점·하이픈을 지운다', () => {
        expect(normalizeExplainerName('구인·이직 보고서 (JOLTS)')).toBe(
            '구인이직보고서jolts'
        );
        expect(normalizeExplainerName('Non-Farm')).toBe('nonfarm');
    });
});

describe('isCoveredByExistingGuide', () => {
    const cpi = topic({
        key: 'cpi',
        titleKo: '소비자물가지수(CPI)',
        aliases: ['CPI'],
    });

    it('slug가 같으면 겹친다', () => {
        expect(
            isCoveredByExistingGuide(cpi, { ...NONE, slugs: new Set(['cpi']) })
        ).toBe(true);
    });

    it('기존 글의 제목·별칭(정규화)이 주제의 제목·별칭과 같으면 겹친다', () => {
        expect(
            isCoveredByExistingGuide(cpi, {
                ...NONE,
                names: new Set([
                    normalizeExplainerName('소비자 물가지수 (CPI)'),
                ]),
            })
        ).toBe(true);
        expect(
            isCoveredByExistingGuide(cpi, {
                ...NONE,
                names: new Set([normalizeExplainerName('cpi')]),
            })
        ).toBe(true);
    });

    it('이름이 일부만 겹치면(부분 문자열) 겹치지 않는다', () => {
        expect(
            isCoveredByExistingGuide(cpi, {
                ...NONE,
                names: new Set([normalizeExplainerName('CPI 보는 법')]),
            })
        ).toBe(false);
    });
});

describe('queryMatchesTopic', () => {
    const cpi = topic({
        key: 'cpi',
        titleKo: '소비자물가지수(CPI)',
        aliases: ['소비자물가지수', 'CPI', '미국 CPI'],
    });
    const payrolls = topic({
        key: 'nonfarm-payrolls',
        titleKo: '비농업 고용지표',
        aliases: ['비농업 고용', 'NFP'],
    });

    it.each(['cpi 뭐야', 'CPI가 뭐예요', '미국 cpi', '소비자 물가지수란'])(
        '%s는 CPI 주제를 가리킨다',
        query => {
            expect(queryMatchesTopic(query, cpi)).toBe(true);
        }
    );

    it('낱말 일부로만 들어 있는 영문 이름은 가리키지 않는다', () => {
        expect(queryMatchesTopic('ncpix 지표', cpi)).toBe(false);
        expect(queryMatchesTopic('cpiabc', cpi)).toBe(false);
    });

    it('공백·하이픈 표기가 달라도 같은 이름이다', () => {
        expect(queryMatchesTopic('nonfarm payrolls', payrolls)).toBe(true);
        expect(queryMatchesTopic('nonfarm-payrolls', payrolls)).toBe(true);
        expect(queryMatchesTopic('비농업고용', payrolls)).toBe(true);
    });

    it('다른 용어는 가리키지 않는다', () => {
        expect(queryMatchesTopic('골든크로스 뜻', cpi)).toBe(false);
    });

    it('기호뿐이라 정규화하면 비는 이름은 어떤 질의도 가리키지 않는다', () => {
        const punctuationAlias = topic({
            key: 'cpi',
            titleKo: '소비자물가지수(CPI)',
            aliases: ['·', '()'],
        });

        expect(queryMatchesTopic('골든크로스 뜻', punctuationAlias)).toBe(
            false
        );
    });
});
