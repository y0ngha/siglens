import type { GuideEntry } from '@/entities/guide/types';
import {
    buildGuideFilterChips,
    countByCategory,
    filterGuideEntries,
    GUIDE_FILTER_ALL,
    GUIDE_QUERY_MAX_LENGTH,
    groupGuideByCategory,
    guideListLayout,
    guideNeighbors,
    isGuideFilterActive,
    parseGuideBrowseState,
    resolveAnsweredBy,
    resolveRelated,
    toGuideSearchString,
    toGuideSummary,
} from '../guideBrowse';

function entry(overrides: Partial<GuideEntry> & { slug: string }): GuideEntry {
    return {
        category: 'indicators',
        order: 1,
        title: overrides.slug,
        aliases: [],
        summary: '',
        updatedAt: '2026-10-10T00:00:00.000Z',
        about: [],
        signals: [],
        demoFrom: null,
        seoTitle: '',
        seoDescription: '',
        demoCaption: null,
        bodyMd: '본문',
        faq: [],
        related: [],
        isFallback: false,
        indexable: true,
        origin: 'seed',
        publishedAt: null,
        ...overrides,
    };
}

const DOJI = entry({
    slug: 'doji',
    category: 'candlesticks',
    title: '도지',
    aliases: ['십자형'],
    summary: '시가와 종가가 거의 같은 캔들이에요.',
});
const HAMMER = entry({
    slug: 'hammer',
    category: 'candlesticks',
    title: '망치형',
    summary: '긴 아래꼬리가 달린 캔들이에요.',
});
const RSI = entry({
    slug: 'rsi',
    title: 'RSI',
    aliases: ['상대강도지수'],
    summary: '과열과 과매도를 가늠하는 지표예요.',
    related: ['macd', 'rsi', 'missing'],
});
const MACD = entry({
    slug: 'macd',
    title: 'MACD',
    summary: '이동평균의 차이.',
});
const ALL = [DOJI, HAMMER, RSI, MACD];

describe('parseGuideBrowseState', () => {
    it('빈 URL은 질의 없음·전체다', () => {
        expect(parseGuideBrowseState(null, null)).toEqual({
            query: '',
            category: GUIDE_FILTER_ALL,
        });
    });

    it('알 수 없는 분류는 전체로 되돌린다', () => {
        expect(parseGuideBrowseState('rsi', 'bogus').category).toBe(
            GUIDE_FILTER_ALL
        );
    });

    it('질의 길이를 상한에서 자른다', () => {
        const long = 'a'.repeat(GUIDE_QUERY_MAX_LENGTH + 40);
        expect(parseGuideBrowseState(long, null).query).toHaveLength(
            GUIDE_QUERY_MAX_LENGTH
        );
    });
});

describe('toGuideSearchString', () => {
    it('기본값은 쿼리스트링에 싣지 않는다', () => {
        expect(
            toGuideSearchString({ query: '  ', category: GUIDE_FILTER_ALL })
        ).toBe('');
    });

    it('질의와 분류를 함께 싣고 파서와 왕복한다', () => {
        const search = toGuideSearchString({
            query: '이중 바닥',
            category: 'chart-patterns',
        });
        const params = new URLSearchParams(search);
        expect(parseGuideBrowseState(params.get('q'), params.get('c'))).toEqual(
            {
                query: '이중 바닥',
                category: 'chart-patterns',
            }
        );
    });
});

describe('filterGuideEntries', () => {
    it('필터가 없으면 카탈로그 순서 그대로다', () => {
        expect(
            filterGuideEntries(ALL, { query: '', category: GUIDE_FILTER_ALL })
        ).toEqual(ALL);
    });

    it('분류로 거른다', () => {
        expect(
            filterGuideEntries(ALL, { query: '', category: 'candlesticks' })
        ).toEqual([DOJI, HAMMER]);
    });

    it('다른 이름으로도 찾는다', () => {
        expect(
            filterGuideEntries(ALL, {
                query: '상대강도',
                category: GUIDE_FILTER_ALL,
            })
        ).toEqual([RSI]);
    });

    it('분류와 질의를 함께 건다', () => {
        expect(
            filterGuideEntries(ALL, { query: 'rsi', category: 'candlesticks' })
        ).toEqual([]);
    });
});

describe('groupGuideByCategory', () => {
    it('분류 순서대로 묶고 빈 분류는 뺀다', () => {
        const groups = groupGuideByCategory(ALL);
        expect(groups.map(g => g.category)).toEqual([
            'candlesticks',
            'indicators',
        ]);
        expect(groups[0]?.entries).toEqual([DOJI, HAMMER]);
    });
});

describe('countByCategory', () => {
    it('분류별 개수를 센다', () => {
        expect(countByCategory(ALL)).toEqual({
            howto: 0,
            candlesticks: 2,
            'chart-patterns': 0,
            indicators: 2,
            strategies: 0,
            macro: 0,
        });
    });
});

describe('guideNeighbors', () => {
    it('같은 분류 안의 앞뒤를 돌려주고 끝은 null이다', () => {
        expect(guideNeighbors(ALL, DOJI)).toEqual({
            previous: null,
            next: HAMMER,
        });
        expect(guideNeighbors(ALL, MACD)).toEqual({
            previous: RSI,
            next: null,
        });
    });

    it('카탈로그에 없는 항목은 앞뒤가 없다', () => {
        expect(guideNeighbors(ALL, entry({ slug: 'ghost' }))).toEqual({
            previous: null,
            next: null,
        });
    });
});

describe('resolveRelated', () => {
    it('없는 slug와 자기 자신을 빼고 적힌 순서를 지킨다', () => {
        expect(resolveRelated(ALL, RSI)).toEqual([MACD]);
    });
});

describe('resolveRelated / resolveAnsweredBy', () => {
    const rsi = entry({ slug: 'rsi' });
    const macd = entry({ slug: 'macd' });
    const howto = entry({
        slug: 'rsi-how-to-read',
        category: 'howto',
        about: ['rsi'],
        related: ['macd', 'rsi'],
    });
    const catalog = [howto, rsi, macd];

    it('about을 related보다 앞에 두고 중복은 한 번만 낸다', () => {
        expect(resolveRelated(catalog, howto).map(e => e.slug)).toEqual([
            'rsi',
            'macd',
        ]);
    });

    it('용어 항목에서 자기를 about으로 가리키는 howto를 찾는다', () => {
        expect(resolveAnsweredBy(catalog, rsi).map(e => e.slug)).toEqual([
            'rsi-how-to-read',
        ]);
        expect(resolveAnsweredBy(catalog, macd)).toEqual([]);
        expect(resolveAnsweredBy(catalog, howto)).toEqual([]);
    });
});

describe('toGuideSummary', () => {
    it('본문·FAQ 같은 무거운 필드를 떼어 낸다', () => {
        const summary = toGuideSummary(RSI);
        expect(summary).not.toHaveProperty('bodyMd');
        expect(summary).not.toHaveProperty('faq');
        expect(summary.title).toBe('RSI');
    });
});

describe('isGuideFilterActive', () => {
    it('공백뿐인 질의와 "전체"는 필터가 아니다', () => {
        expect(
            isGuideFilterActive(
                { query: '  ', category: GUIDE_FILTER_ALL },
                undefined
            )
        ).toBe(false);
    });

    it('질의가 있으면 필터다', () => {
        expect(
            isGuideFilterActive(
                { query: 'rsi', category: GUIDE_FILTER_ALL },
                undefined
            )
        ).toBe(true);
    });

    it('분류를 고르면 필터다', () => {
        expect(
            isGuideFilterActive(
                { query: '', category: 'indicators' },
                undefined
            )
        ).toBe(true);
    });

    it('분류가 고정된 목록에서는 분류 값이 필터가 아니다', () => {
        expect(
            isGuideFilterActive(
                { query: '', category: 'indicators' },
                'indicators'
            )
        ).toBe(false);
    });
});

describe('guideListLayout', () => {
    it('결과가 없으면 empty다', () => {
        expect(guideListLayout(0, true, undefined)).toBe('empty');
    });

    it('필터가 걸리면 flat이다', () => {
        expect(guideListLayout(3, true, undefined)).toBe('flat');
    });

    it('분류가 고정된 목록은 flat이다', () => {
        expect(guideListLayout(3, false, 'indicators')).toBe('flat');
    });

    it('필터 없는 전체 목록만 grouped다', () => {
        expect(guideListLayout(3, false, undefined)).toBe('grouped');
    });
});

describe('buildGuideFilterChips', () => {
    const labels = {
        howto: '가이드',
        candlesticks: '캔들',
        'chart-patterns': '패턴',
        indicators: '지표',
        strategies: '전략',
        macro: '해설',
    };

    it('"전체" 칩 다음에 항목이 있는 분류만 분류 순서대로 싣는다', () => {
        expect(buildGuideFilterChips(ALL, labels, '모두')).toEqual([
            { value: GUIDE_FILTER_ALL, label: '모두', count: 4 },
            { value: 'candlesticks', label: '캔들', count: 2 },
            { value: 'indicators', label: '지표', count: 2 },
        ]);
    });

    it('거시 용어 해설(macro) 항목이 있으면 칩으로 보인다', () => {
        const withMacro = [
            ...ALL,
            entry({ slug: 'cpi', category: 'macro' }),
            entry({ slug: 'fomc', category: 'macro' }),
        ];

        expect(buildGuideFilterChips(withMacro, labels, '모두').at(-1)).toEqual(
            { value: 'macro', label: '해설', count: 2 }
        );
    });
});
