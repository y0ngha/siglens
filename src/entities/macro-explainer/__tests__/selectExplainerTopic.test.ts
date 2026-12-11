import { EXPLAINER_TOPICS } from '../lib/explainerTopics';
import { resolveOfficialPublisher } from '../lib/officialPublishers';
import {
    buildTopicQueue,
    demandedTopicKeys,
    isCoveredByExistingGuide,
    MAX_ATTEMPTS_PER_TOPIC,
    normalizeExplainerName,
    queryMatchesTopic,
    selectExplainerTopic,
    type ExistingGuideNames,
    type TopicQueueInput,
} from '../lib/selectExplainerTopic';
import type { ExplainerTopic } from '../model';

const NONE: ExistingGuideNames = { slugs: new Set(), names: new Set() };

function topic(
    overrides: Partial<ExplainerTopic> & { key: string }
): ExplainerTopic {
    return {
        slug: overrides.key,
        titleKo: overrides.key,
        aliases: [],
        calendarPattern: new RegExp(overrides.key, 'i'),
        sources: ['https://www.bls.gov/cpi/'],
        ...overrides,
    };
}

function input(overrides: Partial<TopicQueueInput> = {}): TopicQueueInput {
    return {
        topics: [topic({ key: 'cpi' }), topic({ key: 'gdp' })],
        calendarBases: ['CPI MoM', 'GDP Growth Rate QoQ'],
        existing: NONE,
        attempts: new Map(),
        demandedKeys: new Set<string>(),
        ...overrides,
    };
}

describe('EXPLAINER_TOPICS(사람이 고른 목록)', () => {
    it('모든 근거 주소는 허용 발행처의 https 주소다', () => {
        for (const item of EXPLAINER_TOPICS) {
            expect(item.sources.length).toBeGreaterThan(0);
            for (const url of item.sources)
                expect(resolveOfficialPublisher(url)).not.toBeNull();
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

describe('buildTopicQueue / selectExplainerTopic', () => {
    it('다가오는 캘린더에 이름이 보이는 주제만 목록 순서대로 오른다', () => {
        const queue = buildTopicQueue(
            input({ calendarBases: ['GDP Growth Rate QoQ'] })
        );

        expect(queue.map(item => item.key)).toEqual(['gdp']);
    });

    it('같은 입력이면 늘 같은 순서다(목록 순서)', () => {
        const a = buildTopicQueue(input());
        const b = buildTopicQueue(input());

        expect(a.map(item => item.key)).toEqual(['cpi', 'gdp']);
        expect(b).toEqual(a);
    });

    it('이미 가이드에 있는 주제는 뺀다', () => {
        const queue = buildTopicQueue(
            input({ existing: { ...NONE, slugs: new Set(['cpi']) } })
        );

        expect(queue.map(item => item.key)).toEqual(['gdp']);
    });

    it('시도가 상한에 닿은 주제는 빼고, 그 직전까지는 둔다', () => {
        const queue = buildTopicQueue(
            input({
                attempts: new Map([
                    ['cpi', MAX_ATTEMPTS_PER_TOPIC],
                    ['gdp', MAX_ATTEMPTS_PER_TOPIC - 1],
                ]),
            })
        );

        expect(queue.map(item => item.key)).toEqual(['gdp']);
    });

    it('selectExplainerTopic은 맨 앞 하나, 없으면 null이다', () => {
        expect(selectExplainerTopic(input())?.key).toBe('cpi');
        expect(selectExplainerTopic(input({ calendarBases: [] }))).toBeNull();
    });

    it('캘린더 이름에 g 플래그 없는 패턴을 여러 번 써도 결과가 같다(lastIndex 상태 없음)', () => {
        const repeated = input({ calendarBases: ['CPI', 'CPI', 'CPI'] });

        expect(buildTopicQueue(repeated).map(item => item.key)).toEqual([
            'cpi',
        ]);
    });
});

describe('buildTopicQueue의 가이드 검색 수요', () => {
    it('캘린더에 없어도 수요가 있는 주제는 오르고, 캘린더만의 주제보다 앞선다', () => {
        const queue = buildTopicQueue(
            input({
                calendarBases: ['CPI MoM'],
                demandedKeys: new Set(['gdp']),
            })
        );

        expect(queue.map(item => item.key)).toEqual(['gdp', 'cpi']);
    });

    it('수요가 있어도 이미 있는 글이거나 시도 상한에 닿았으면 빠진다', () => {
        const covered = buildTopicQueue(
            input({
                calendarBases: [],
                demandedKeys: new Set(['cpi', 'gdp']),
                existing: { ...NONE, slugs: new Set(['cpi']) },
                attempts: new Map([['gdp', MAX_ATTEMPTS_PER_TOPIC]]),
            })
        );

        expect(covered).toEqual([]);
    });

    it('수요 집합이 비면 캘린더만으로 예전과 같은 순서다', () => {
        expect(buildTopicQueue(input()).map(item => item.key)).toEqual([
            'cpi',
            'gdp',
        ]);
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

describe('demandedTopicKeys', () => {
    it('같은 주제 키의 횟수를 합쳐 3번 이상이면 올린다', () => {
        const keys = demandedTopicKeys([
            { topicKey: 'cpi', count: 2 },
            { topicKey: 'cpi', count: 1 },
            { topicKey: 'gdp', count: 2 },
        ]);

        expect([...keys]).toEqual(['cpi']);
    });

    it('임계 바로 아래(2번)는 올리지 않고 정확히 3번은 올린다', () => {
        expect(demandedTopicKeys([{ topicKey: 'cpi', count: 2 }]).size).toBe(0);
        expect([...demandedTopicKeys([{ topicKey: 'cpi', count: 3 }])]).toEqual(
            ['cpi']
        );
    });

    it('수요가 없으면 빈 집합이다', () => {
        expect(demandedTopicKeys([]).size).toBe(0);
    });
});
