const { loadGuideCatalog, recordMiss, logDegrade } = vi.hoisted(() => ({
    loadGuideCatalog: vi.fn(),
    recordMiss: vi.fn(),
    logDegrade: vi.fn(),
}));
vi.mock('@/entities/guide/api', () => ({ loadGuideCatalog }));
vi.mock('@/entities/guide-topic-demand/api/recordGuideTopicDemand', () => ({
    recordGuideTopicDemand: recordMiss,
}));
vi.mock('@/shared/lib/logToolDegrade', () => ({ logToolDegrade: logDegrade }));

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GuideEntry } from '@/entities/guide/types';
import {
    GUIDE_BODY_MAX_CHARS,
    cutAtParagraph,
    getGuideTool,
    guideQueryForms,
    howtoTopic,
} from '@/features/agent-tools/server/tools/getGuide';
import { GUIDE_RESULT_NOTES } from '@/features/agent-tools/spec/resultNotes';

const rt = {
    analysisModel: 'deepseek-v4.1-flash' as const,
    ensureSymbolData: async (): Promise<void> => {},
};

function ctx(locale: 'ko' | 'en' = 'ko') {
    return {
        userId: 'u',
        tier: 'member' as const,
        locale,
        signal: new AbortController().signal,
    };
}

function entry(overrides: Partial<GuideEntry>): GuideEntry {
    return {
        slug: 'rsi',
        category: 'indicators',
        order: 1,
        title: 'RSI',
        aliases: ['상대강도지수'],
        summary: '과열을 재는 지표',
        updatedAt: '2026-10-01T00:00:00.000Z',
        about: [],
        signals: [],
        demoFrom: null,
        seoTitle: 'RSI 뜻',
        seoDescription: '설명',
        demoCaption: null,
        bodyMd: '## 본문',
        faq: [],
        related: [],
        isFallback: false,
        indexable: true,
        origin: 'seed',
        publishedAt: null,
        ...overrides,
    };
}

describe('getGuideTool', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('빈 질의는 invalid_query', async () => {
        expect(await getGuideTool({ query: '  ' }, ctx(), rt)).toEqual({
            error: 'invalid_query',
        });
        expect(await getGuideTool({}, ctx(), rt)).toEqual({
            error: 'invalid_query',
        });
        expect(loadGuideCatalog).not.toHaveBeenCalled();
    });

    it('카탈로그가 없으면 guide_unavailable', async () => {
        loadGuideCatalog.mockResolvedValue(null);
        expect(await getGuideTool({ query: 'RSI' }, ctx(), rt)).toEqual({
            found: false,
            reason: 'guide_unavailable',
        });
    });

    it('크론이 만든 해설(macro 분류, 감사 통과)도 시드 항목과 같은 카탈로그에서 찾는다', async () => {
        const generated = entry({
            slug: 'cpi',
            category: 'macro',
            title: '소비자물가지수(CPI)',
            aliases: ['CPI'],
            summary: '소비자 물가의 평균 변화',
        });
        loadGuideCatalog.mockResolvedValue({ entries: [entry({}), generated] });

        const result = await getGuideTool({ query: 'CPI' }, ctx(), rt);

        expect(result).toMatchObject({
            found: true,
            best: {
                title: '소비자물가지수(CPI)',
                category: 'macro',
                url: expect.stringContaining('/guide/macro/cpi'),
            },
        });
    });

    it.each([
        'CPI 뜻',
        'CPI가 뭐야?',
        'CPI의 의미',
        'what is CPI',
        'CPI meaning',
    ])(
        '정의 꼴 질의 "%s"도 주제어로 한 번 더 찾아 macro 해설을 돌려주고, 못 찾은 질의로 기록하지 않는다',
        async query => {
            const generated = entry({
                slug: 'cpi',
                category: 'macro',
                title: '소비자물가지수(CPI)',
                aliases: ['소비자물가지수', 'CPI'],
                summary: '소비자 물가의 평균 변화',
                origin: 'generated',
                publishedAt: '2026-12-05T00:00:00.000Z',
            });
            loadGuideCatalog.mockResolvedValue({
                entries: [entry({}), generated],
            });

            const result = await getGuideTool({ query }, ctx(), rt);

            expect(result).toMatchObject({
                found: true,
                best: {
                    category: 'macro',
                    url: 'https://siglens.io/guide/macro/cpi',
                },
            });
            expect(recordMiss).not.toHaveBeenCalled();
        }
    );

    it('색인 대상이 아닌 생성 해설(SEO 점검에 걸린 noindex)은 링크로 권하지 않는다', async () => {
        loadGuideCatalog.mockResolvedValue({
            entries: [
                entry({}),
                entry({
                    slug: 'ppi',
                    category: 'macro',
                    title: '생산자물가지수(PPI)',
                    aliases: ['PPI'],
                    origin: 'generated',
                    indexable: false,
                }),
            ],
        });

        const result = await getGuideTool({ query: 'PPI 뜻' }, ctx(), rt);

        expect(result).toMatchObject({ found: false, others: [] });
    });

    it('일치가 없으면 found:false', async () => {
        loadGuideCatalog.mockResolvedValue({ entries: [entry({})] });
        const result = await getGuideTool({ query: '없는개념' }, ctx(), rt);
        expect(result).toMatchObject({
            source: 'siglens-guide',
            found: false,
            others: [],
            notes: [GUIDE_RESULT_NOTES.noEntry],
        });
        expect(result).not.toHaveProperty('kind');
    });

    describe('한 번의 호출로 두 언어를 찾는다', () => {
        const koDoubleTop = entry({
            slug: 'double-top',
            category: 'chart-patterns',
            title: '이중천장',
            aliases: ['쌍봉'],
            summary: '고점 둘',
        });
        const enDoubleTop = entry({
            slug: 'double-top',
            category: 'chart-patterns',
            title: 'Double Top',
            aliases: ['twin peaks'],
            summary: 'Two highs',
            bodyMd: 'English body',
        });
        const catalogs = (locale: string) =>
            Promise.resolve({
                entries: [locale === 'ko' ? koDoubleTop : enDoubleTop],
            });

        it('한국어 화면에서 영어 이름으로 찾아도 한국어 글을 돌려준다', async () => {
            loadGuideCatalog.mockImplementation(catalogs);

            const result = await getGuideTool(
                { query: 'twin peaks' },
                ctx('ko'),
                rt
            );

            expect(result).toMatchObject({
                found: true,
                best: {
                    title: '이중천장',
                    url: 'https://siglens.io/guide/chart-patterns/double-top',
                },
            });
            expect(loadGuideCatalog.mock.calls).toEqual([['ko'], ['en']]);
            expect(recordMiss).not.toHaveBeenCalled();
        });

        it('영어 화면에서 한국어 이름으로 찾아도 영어 글을 돌려준다', async () => {
            loadGuideCatalog.mockImplementation(catalogs);

            const result = await getGuideTool(
                { query: '쌍봉이 뭐야?' },
                ctx('en'),
                rt
            );

            expect(result).toMatchObject({
                found: true,
                best: {
                    title: 'Double Top',
                    body: 'English body',
                    url: 'https://siglens.io/en/guide/chart-patterns/double-top',
                },
            });
        });

        it('요청 로케일에서 찾으면 다른 언어 카탈로그를 읽지 않는다', async () => {
            loadGuideCatalog.mockImplementation(catalogs);
            await getGuideTool({ query: '쌍봉' }, ctx('ko'), rt);
            expect(loadGuideCatalog.mock.calls).toEqual([['ko']]);
        });

        it('다른 언어 카탈로그를 못 읽거나 그 글이 요청 로케일에 없으면 못 찾은 것으로 답한다', async () => {
            loadGuideCatalog.mockImplementation((locale: string) =>
                Promise.resolve(
                    locale === 'ko' ? { entries: [koDoubleTop] } : null
                )
            );
            expect(
                await getGuideTool({ query: 'twin peaks' }, ctx('ko'), rt)
            ).toMatchObject({ found: false });

            loadGuideCatalog.mockImplementation((locale: string) =>
                Promise.resolve({
                    entries: [locale === 'ko' ? entry({}) : enDoubleTop],
                })
            );
            expect(
                await getGuideTool({ query: 'twin peaks' }, ctx('ko'), rt)
            ).toMatchObject({ found: false });
        });
    });

    describe('화면 용어 사전', () => {
        it.each([
            '무효화 기준',
            '무효화 기준이 뭐야?',
            '분석 화면의 무효화 기준',
            '시그렌즈 분석 화면에 나오는 무효화 기준',
            'AI 분석의 무효화 기준',
        ])('"%s"는 화면 용어로 답한다', async query => {
            // 요약에 그 말이 들어 있을 뿐인 가이드 글이 화면 용어를 밀어내지 않는다.
            loadGuideCatalog.mockResolvedValue({
                entries: [entry({ summary: '무효화 기준을 정하는 법' })],
            });

            const result = await getGuideTool({ query }, ctx(), rt);

            expect(result).toEqual({
                asOf: expect.any(String),
                source: 'siglens-guide',
                found: true,
                kind: 'glossary',
                best: {
                    title: '흐름이 깨지는 가격',
                    meaning: expect.stringContaining('더는 맞지 않는다'),
                    where: expect.stringContaining('한눈에 보기'),
                    how: expect.stringContaining('손절'),
                    url: null,
                },
                others: [],
            });
            expect(recordMiss).not.toHaveBeenCalled();
        });

        it('가이드 글도 있으면 글을 best로 두고 화면 용어를 screenTerm에 함께 싣는다', async () => {
            const { result } = await searchSeeds('눌림목');
            expect(result).toMatchObject({
                found: true,
                best: { title: '눌림목 확인하는 법' },
                screenTerm: {
                    title: '눌림목',
                    meaning: expect.stringContaining('메일 리포트'),
                    where: expect.any(String),
                    how: expect.any(String),
                },
            });
            expect(result).not.toHaveProperty('kind');
            expect(result).not.toHaveProperty('screenTerm.language');
        });

        it('화면 용어가 아닌 개념에는 screenTerm이 없다', async () => {
            const { result } = await searchSeeds('RSI');
            expect(result).toMatchObject({ best: { title: 'RSI' } });
            expect(result).not.toHaveProperty('screenTerm');
        });

        it('다른 로케일에는 글이 한국어임을 밝힌다', async () => {
            loadGuideCatalog.mockResolvedValue({ entries: [entry({})] });
            const result = await getGuideTool(
                { query: 'Exit point' },
                ctx('en'),
                rt
            );
            expect(result).toMatchObject({
                kind: 'glossary',
                best: { title: '청산점', language: 'ko' },
            });
        });

        it('카탈로그를 못 읽어도 화면 용어는 답한다', async () => {
            loadGuideCatalog.mockResolvedValue(null);
            expect(
                await getGuideTool({ query: '청산점 #1' }, ctx(), rt)
            ).toMatchObject({ kind: 'glossary', best: { title: '청산점' } });
        });
    });

    describe('못 찾은 질의 기록', () => {
        it('일치가 없으면 질의를 넘겨 기록을 맡기고(저장 형태는 기록 쪽이 정한다) 답은 그대로 found:false다', async () => {
            loadGuideCatalog.mockResolvedValue({ entries: [entry({})] });
            recordMiss.mockResolvedValue(1);

            const result = await getGuideTool(
                { query: '  없는개념  ' },
                ctx(),
                rt
            );

            expect(result).toMatchObject({ found: false });
            expect(recordMiss).toHaveBeenCalledTimes(1);
            expect(recordMiss).toHaveBeenCalledWith('없는개념');
        });

        it('찾았을 때·카탈로그가 없을 때·빈 질의일 때는 기록하지 않는다', async () => {
            loadGuideCatalog.mockResolvedValue({ entries: [entry({})] });
            await getGuideTool({ query: 'RSI' }, ctx(), rt);
            loadGuideCatalog.mockResolvedValue(null);
            await getGuideTool({ query: '없는개념' }, ctx(), rt);
            await getGuideTool({ query: ' ' }, ctx(), rt);

            expect(recordMiss).not.toHaveBeenCalled();
        });

        it('기록이 실패해도 found:false 답을 그대로 주고 실패는 로그로만 남긴다', async () => {
            loadGuideCatalog.mockResolvedValue({ entries: [entry({})] });
            recordMiss.mockRejectedValue(new Error('db down'));

            const result = await getGuideTool({ query: '없는개념' }, ctx(), rt);

            expect(result).toMatchObject({ found: false, others: [] });
            expect(logDegrade).toHaveBeenCalledWith(
                'get_guide',
                'record search miss',
                expect.any(Error)
            );
        });
    });

    it('how-to 꼴 질의가 비면 주제어로 다시 찾아 용어 항목을 준다', async () => {
        const volume = entry({
            slug: 'buy-sell-volume',
            title: '거래량',
            aliases: [],
            summary: '사고판 양',
        });
        loadGuideCatalog.mockResolvedValue({ entries: [volume] });
        const result = await getGuideTool(
            { query: '거래량 보는 법' },
            ctx(),
            rt
        );
        expect(result).toMatchObject({
            found: true,
            best: { title: '거래량' },
        });
    });

    it('질문형 글이 있으면 첫 검색의 완전 일치가 그 글을 고른다', async () => {
        const term = entry({ slug: 'rsi', title: 'RSI' });
        const howto = entry({
            slug: 'rsi-how-to-read',
            category: 'howto',
            title: 'RSI 보는 법',
            aliases: [],
            summary: '순서',
        });
        loadGuideCatalog.mockResolvedValue({ entries: [howto, term] });
        const result = await getGuideTool({ query: 'RSI 보는 법' }, ctx(), rt);
        expect(result).toMatchObject({
            found: true,
            best: { title: 'RSI 보는 법' },
            others: [],
        });
    });

    it('최상위 1건만 본문을 싣고 나머지는 요약과 url만 싣는다', async () => {
        loadGuideCatalog.mockResolvedValue({
            entries: [
                entry({ slug: 'rsi', title: 'RSI', bodyMd: 'RSI 본문' }),
                entry({
                    slug: 'stochastic-rsi',
                    title: 'Stochastic RSI',
                    bodyMd: '다른 본문',
                }),
            ],
        });
        const result = (await getGuideTool({ query: 'rsi' }, ctx(), rt)) as {
            found: boolean;
            best: Record<string, unknown>;
            others: Record<string, unknown>[];
        };

        expect(result.found).toBe(true);
        expect(result.best).toMatchObject({
            title: 'RSI',
            category: 'indicators',
            body: 'RSI 본문',
            bodyTruncated: false,
            url: 'https://siglens.io/guide/indicators/rsi',
        });
        expect(result.others).toHaveLength(1);
        expect(result.others[0]).not.toHaveProperty('body');
        expect(result.others[0]).toMatchObject({
            url: 'https://siglens.io/guide/indicators/stochastic-rsi',
        });
    });

    it('비-ko 로케일은 url에 접두사를 붙이고 그 로케일 카탈로그를 읽는다', async () => {
        loadGuideCatalog.mockResolvedValue({ entries: [entry({})] });
        const result = (await getGuideTool(
            { query: 'RSI' },
            ctx('en'),
            rt
        )) as { best: { url: string } };

        expect(loadGuideCatalog).toHaveBeenCalledWith('en');
        expect(result.best.url).toBe(
            'https://siglens.io/en/guide/indicators/rsi'
        );
    });

    it('번역이 없어 ko 본문을 대신 싣는 항목에만 language: ko를 단다', async () => {
        loadGuideCatalog.mockResolvedValue({
            entries: [
                entry({ slug: 'rsi', title: 'RSI', isFallback: true }),
                entry({
                    slug: 'stochastic-rsi',
                    title: 'Stochastic RSI',
                    isFallback: true,
                }),
                entry({ slug: 'rsi-2', title: 'RSI 2', isFallback: false }),
            ],
        });
        const result = (await getGuideTool(
            { query: 'rsi' },
            ctx('en'),
            rt
        )) as {
            best: Record<string, unknown>;
            others: Record<string, unknown>[];
        };

        expect(result.best).toHaveProperty('language', 'ko');
        const bySlug = new Map(
            result.others.map(other => [String(other.title), other])
        );
        expect(bySlug.get('Stochastic RSI')).toHaveProperty('language', 'ko');
        expect(bySlug.get('RSI 2')).not.toHaveProperty('language');
    });

    it('번역된 최상위 항목에는 language 키가 없다', async () => {
        loadGuideCatalog.mockResolvedValue({ entries: [entry({})] });
        const result = (await getGuideTool({ query: 'RSI' }, ctx(), rt)) as {
            best: Record<string, unknown>;
        };

        expect(result.best).not.toHaveProperty('language');
    });

    it('긴 본문은 문단 경계에서 3,500자 이내로 자른다', async () => {
        const paragraph = '가'.repeat(1000);
        loadGuideCatalog.mockResolvedValue({
            entries: [
                entry({
                    bodyMd: [paragraph, paragraph, paragraph, paragraph].join(
                        '\n\n'
                    ),
                }),
            ],
        });
        const result = (await getGuideTool({ query: 'RSI' }, ctx(), rt)) as {
            best: { body: string; bodyTruncated: boolean };
        };

        expect(result.best.bodyTruncated).toBe(true);
        expect(result.best.body.length).toBeLessThanOrEqual(
            GUIDE_BODY_MAX_CHARS
        );
        expect(result.best.body).toBe(
            [paragraph, paragraph, paragraph].join('\n\n')
        );
    });
});

/**
 * 시드 가이드 글의 제목, 다른 이름, 요약에서 옮긴 글. 질의와 일부만 겹치는 글이 섞여 있다: 겹친다는 이유만으로 답이 되면
 * 안 된다.
 */
const KO_SEEDS = [
    entry({
        slug: 'mean-reversion',
        category: 'strategies',
        title: '평균 회귀(단기 과매도 되돌림)',
        aliases: ['단기 과매도 반등', '눌림목 반등'],
    }),
    entry({
        slug: 'pullback-check',
        category: 'howto',
        title: '눌림목 확인하는 법',
        aliases: ['눌림목 뜻', '눌림목이란'],
    }),
    entry({
        slug: 'macd-v',
        category: 'indicators',
        title: 'MACD-V',
        aliases: ['변동성 정규화 MACD', 'Volatility Normalised MACD'],
        summary: 'upper band per bar',
    }),
    entry({
        slug: 'atr',
        category: 'indicators',
        title: 'ATR',
        aliases: ['평균진폭', 'Average True Range'],
    }),
    entry({
        slug: 'bollinger-bands',
        category: 'indicators',
        title: '볼린저 밴드',
        aliases: ['볼밴', 'Bollinger Bands'],
    }),
    entry({
        slug: 'bollinger-percent-b',
        category: 'indicators',
        title: '볼린저 %B와 밴드폭',
        aliases: ['%B', 'Bollinger %B'],
    }),
    entry({
        slug: 'pivot-points',
        category: 'strategies',
        title: '피봇 포인트',
        aliases: ['Pivot Points'],
    }),
    entry({
        slug: 'smart-money-concepts',
        category: 'indicators',
        title: '스마트 머니 컨셉(SMC)',
        aliases: ['Smart Money Concepts'],
    }),
    entry({
        slug: 'three-soldiers-crows',
        category: 'candlesticks',
        title: '적삼병 / 흑삼병',
        aliases: ['Three White Soldiers'],
    }),
    entry({
        slug: 'head-and-shoulders',
        category: 'chart-patterns',
        title: '헤드앤숄더',
        aliases: ['Head and Shoulders', 'H&S'],
    }),
    entry({
        slug: 'ma',
        category: 'indicators',
        title: '이동평균선(MA)',
        aliases: ['MA', '골든크로스', 'Moving Average'],
    }),
    entry({
        slug: 'mfi',
        category: 'indicators',
        title: 'MFI(자금 흐름 지수)',
        aliases: ['MFI', '자금흐름지수'],
    }),
    entry({
        slug: 'rsi',
        category: 'indicators',
        title: 'RSI',
        aliases: ['상대강도지수'],
    }),
    entry({
        slug: 'gap-continuation',
        category: 'candlesticks',
        title: '갭 지속형(타스키 갭, 온넥, 인넥)',
        aliases: ['갭 지속형'],
    }),
    entry({
        slug: 'gap-analysis',
        category: 'strategies',
        title: '갭 분석',
        aliases: ['갭 상승', '갭 하락', 'Gap Analysis'],
    }),
    entry({
        slug: 'fibonacci',
        category: 'strategies',
        title: '피보나치 되돌림과 확장',
        aliases: ['피보나치 되돌림'],
    }),
    entry({
        slug: 'doji',
        category: 'candlesticks',
        title: '도지형 / 팽이형',
        aliases: ['도지 캔들', 'Doji'],
    }),
    entry({
        slug: 'broadening-formation',
        category: 'chart-patterns',
        title: '확산형',
        aliases: ['확대형'],
    }),
    entry({
        slug: 'ma-period-settings',
        category: 'howto',
        title: '이동평균선 설정하는 법',
        aliases: ['이동평균선 설정'],
    }),
    entry({
        slug: 'candle-basics',
        category: 'candlesticks',
        title: '캔들 차트 읽는 법',
        aliases: ['봉차트', '양봉 음봉'],
    }),
    entry({
        slug: 'three-methods',
        category: 'candlesticks',
        title: '상승 / 하락 삼법형',
        aliases: ['상승 삼법형'],
    }),
    entry({
        slug: 'breakout',
        category: 'strategies',
        title: '브레이크아웃',
        aliases: ['돌파 매매', '박스권 돌파'],
    }),
    entry({
        slug: 'dmi',
        category: 'indicators',
        title: 'DMI',
        aliases: ['방향성 지수', '+DI -DI'],
    }),
    entry({
        slug: 'stochastic',
        category: 'indicators',
        title: '스토캐스틱',
        aliases: ['Stochastic Oscillator', '%K %D'],
    }),
    entry({
        slug: 'chandelier-exit',
        category: 'indicators',
        title: '샹들리에 엑시트',
        aliases: ['샹들리에 스톱'],
    }),
    entry({
        slug: 'ascending-channel',
        category: 'chart-patterns',
        title: '상승 채널',
        aliases: ['오름 채널'],
    }),
    entry({
        slug: 'bullish-engulfing',
        category: 'candlesticks',
        title: '상승 장악형',
        aliases: ['상승 포용형'],
    }),
    entry({
        slug: 'rsi-how-to-read',
        category: 'howto',
        title: 'RSI 보는 법',
        aliases: ['RSI 과매수 과매도 기준'],
    }),
    entry({
        slug: 'trendline-drawing',
        category: 'howto',
        title: '추세선 그리는 법',
        aliases: ['추세선 그리기'],
    }),
];
/** 영어 번역이 있는 글. 번역이 없는 글은 한국어 글이 그대로 들어온다. */
const EN_TRANSLATED = [
    entry({
        slug: 'rsi',
        category: 'indicators',
        title: 'RSI',
        aliases: ['Relative Strength Index'],
    }),
    entry({
        slug: 'candle-basics',
        category: 'candlesticks',
        title: 'How to Read Candlestick Charts',
        aliases: ['Candlestick'],
    }),
    entry({
        slug: 'chandelier-exit',
        category: 'indicators',
        title: 'Chandelier Exit',
        aliases: ['ATR trailing stop'],
    }),
    entry({
        slug: 'gap-analysis',
        category: 'strategies',
        title: 'Gap Analysis',
        aliases: ['gap up'],
    }),
    entry({
        slug: 'macd-v',
        category: 'indicators',
        title: 'MACD-V',
        aliases: ['Volatility Normalised MACD'],
    }),
    entry({
        slug: 'ma',
        category: 'indicators',
        title: 'Moving Average (MA)',
        aliases: ['SMA', 'Golden Cross'],
    }),
    entry({
        slug: 'fibonacci',
        category: 'strategies',
        title: 'Fibonacci Retracement and Extension',
        aliases: ['Fibonacci levels'],
    }),
    entry({
        slug: 'doji',
        category: 'candlesticks',
        title: 'Doji / Spinning Top',
        aliases: ['Doji Candle'],
    }),
    entry({
        slug: 'smart-money-concepts',
        category: 'indicators',
        title: 'Smart Money Concepts (SMC)',
        aliases: ['Order Block'],
    }),
    entry({
        slug: 'three-soldiers-crows',
        category: 'candlesticks',
        title: 'Three White Soldiers / Three Black Crows',
        aliases: ['Three Soldiers'],
    }),
    entry({
        slug: 'head-and-shoulders',
        category: 'chart-patterns',
        title: 'Head and Shoulders',
        aliases: ['H&S'],
    }),
    entry({
        slug: 'broadening-formation',
        category: 'chart-patterns',
        title: 'Broadening Formation',
        aliases: ['Megaphone Pattern'],
        summary: 'Each side keeps moving separately',
    }),
];
const EN_SEEDS = [
    ...EN_TRANSLATED,
    ...KO_SEEDS.filter(
        ko => !EN_TRANSLATED.some(en => en.slug === ko.slug)
    ).map(ko => ({ ...ko, isFallback: true })),
];

async function searchSeeds(query: string, locale: 'ko' | 'en' = 'ko') {
    loadGuideCatalog.mockImplementation((requested: string) =>
        Promise.resolve({ entries: requested === 'ko' ? KO_SEEDS : EN_SEEDS })
    );
    return { result: await getGuideTool({ query }, ctx(locale), rt) };
}

describe('이름이 맞는 글만 답으로 쓴다', () => {
    it.each([
        'PER',
        'PER이 뭐야',
        'EPS가 뭐야?',
        'rate',
        'gold',
        'separately',
        '금',
        '과열을 재는',
        // 두 이름을 함께 적은 제목("상승 / 하락 삼법형")의 반쪽은 이름이 아니다.
        '상승 패턴',
        '상승 캔들',
        'rising pattern',
        // 이 이름으로 불리는 글이 없다: 다른 이름의 일부("양봉 음봉", "돌파 매매", "ATR trailing stop")일 뿐이다.
        '양봉',
        '돌파',
        'trailing stop',
    ])('"%s"에 엉뚱한 글을 돌려주지 않는다', async query => {
        for (const locale of ['ko', 'en'] as const) {
            const { result } = await searchSeeds(query, locale);
            expect(result).toMatchObject({ found: false });
        }
    });

    it.each([
        ['%B', '볼린저 %B와 밴드폭'],
        ['자금 흐름', 'MFI(자금 흐름 지수)'],
        ['RSI', 'RSI'],
        ['H&S', '헤드앤숄더'],
        ['bollinger band', '볼린저 밴드'],
        ['what is a bollinger band', '볼린저 밴드'],
        ['pivot point', '피봇 포인트'],
        ['smart money concept', '스마트 머니 컨셉(SMC)'],
        ['three white soldier', '적삼병 / 흑삼병'],
        ['head and shoulder', '헤드앤숄더'],
        ['moving averages', '이동평균선(MA)'],
        ['갭', '갭 분석'],
        ['갭이 뭐야', '갭 분석'],
        ['갭 뜻', '갭 분석'],
        ['갭 상승', '갭 분석'],
        ['이동평균선', '이동평균선(MA)'],
        ['상승채널', '상승 채널'],
        ['상승장악형', '상승 장악형'],
        ['갭상승', '갭 분석'],
        ['갭하락', '갭 분석'],
        ['도지캔들', '도지형 / 팽이형'],
        ['gaps', '갭 분석'],
        ['이동 평균선', '이동평균선(MA)'],
        ['RSI 보는 법', 'RSI 보는 법'],
    ])('ko "%s" → %s', async (query, title) => {
        const { result } = await searchSeeds(query);
        expect(result).toMatchObject({ found: true, best: { title } });
    });

    it.each([
        ['smart money concept', 'Smart Money Concepts (SMC)'],
        ['three white soldier', 'Three White Soldiers / Three Black Crows'],
        ['head and shoulder', 'Head and Shoulders'],
        ['moving averages', 'Moving Average (MA)'],
        // 번역이 없는 한국어 글의 제목("이동평균선 설정하는 법")이 개념 글을 가리지 않는다.
        ['이동평균선이란', 'Moving Average (MA)'],
        ['도지형', 'Doji / Spinning Top'],
        ['피보나치', 'Fibonacci Retracement and Extension'],
        // 줄인 말("RSI")이 영어 글과 같아도 원문 그대로인 한국어 글이 먼저다.
        ['RSI 보는 법', 'RSI 보는 법'],
        ['gaps', 'Gap Analysis'],
    ])('en "%s" → %s', async (query, title) => {
        const { result } = await searchSeeds(query, 'en');
        expect(result).toMatchObject({ found: true, best: { title } });
    });

    it.each([
        ['ko', '변동성'],
        ['ko', '변동성이 뭐야'],
        ['ko', 'volatility'],
        ['en', 'what is volatility'],
    ] as const)(
        '%s "%s"는 다른 이름의 일부만 겹치는 MACD-V가 아니라 화면 용어로 답한다',
        async (locale, query) => {
            const { result } = await searchSeeds(query, locale);
            expect(result).toMatchObject({
                kind: 'glossary',
                best: { title: '변동성' },
            });
        }
    );

    it('제목에 정말 그 말이 든 글이 있으면 글과 화면 용어를 함께 준다', async () => {
        loadGuideCatalog.mockResolvedValue({
            entries: [entry({ slug: 'ewma-volatility', title: 'EWMA 변동성' })],
        });
        expect(
            await getGuideTool({ query: '변동성' }, ctx(), rt)
        ).toMatchObject({
            best: { title: 'EWMA 변동성' },
            screenTerm: { title: '변동성' },
        });
    });

    it('이름이 같은 글 뒤에는 제목에 그 말이 든 글을 최대 두 건 붙인다', async () => {
        const { result } = await searchSeeds('이동평균선');
        expect(result).toMatchObject({
            others: [{ title: '이동평균선 설정하는 법' }],
        });
    });

    it('제목이 맞은 글은 화면 용어와 함께 싣는다("눌림목")', async () => {
        const { result } = await searchSeeds('눌림목');
        expect(result).toMatchObject({
            best: { title: '눌림목 확인하는 법' },
            screenTerm: { title: '눌림목' },
        });
    });

    it('이름이 같은 다른 언어의 글이 요청 로케일의 제목 일부 일치보다 먼저다', async () => {
        loadGuideCatalog.mockImplementation((locale: string) =>
            Promise.resolve({
                entries:
                    locale === 'ko'
                        ? [
                              entry({ slug: 'a', title: '박스 매매' }),
                              entry({ slug: 'b', title: '횡보' }),
                          ]
                        : [
                              entry({ slug: 'a', title: 'Box' }),
                              entry({ slug: 'b', title: '박스' }),
                          ],
            })
        );
        expect(await getGuideTool({ query: '박스' }, ctx(), rt)).toMatchObject({
            best: { title: '횡보' },
        });
    });

    it('"무효화 기준"은 화면 용어만 돌려준다', async () => {
        const { result } = await searchSeeds('무효화 기준');
        expect(result).toMatchObject({
            kind: 'glossary',
            best: { title: '흐름이 깨지는 가격', url: null },
        });
    });
});

describe('guideQueryForms', () => {
    const texts = (query: string, partial: boolean) =>
        guideQueryForms(query)
            .filter(form => form.partial === partial)
            .map(form => form.text);

    it('부분 일치는 원문과 주제어에만 허용한다', () => {
        expect(texts('이중 바닥이 뭐야?', true)).toEqual([
            '이중 바닥이 뭐야?',
            '이중 바닥',
        ]);
        expect(texts('이중 바닥이 뭐야?', false)).toContain('이중바닥');
    });

    it.each([
        ['엘리어트 파동 (Elliott Wave)', ['엘리어트 파동', 'Elliott Wave']],
        ['헤드앤숄더 패턴', ['헤드앤숄더']],
        ['MACD indicator', ['MACD']],
        ['차트 화면에 보이는 청산점', ['청산점']],
    ])('%s에서 정확히 견줄 이름 %j을 만든다', (query, names) => {
        expect(texts(query, false)).toEqual(expect.arrayContaining(names));
    });

    it.each(['RSI ( )', '헤드앤숄더 ( 패턴)'])(
        '괄호 안이 비거나 갈래 이름뿐이어도(%j) 빈 말을 만들지 않는다',
        query => {
            expect(texts(query, false)).not.toContain('');
        }
    );

    it('바꿀 것이 없는 질의는 원문 하나다', () => {
        expect(guideQueryForms('RSI')).toEqual([
            { text: 'RSI', partial: true },
        ]);
    });
});

describe('짧게 떼어 낸 말의 부분 일치', () => {
    it('갈래 이름만 남은 말로 엉뚱한 글을 고르지 않는다', async () => {
        loadGuideCatalog.mockResolvedValue({
            entries: [entry({ summary: '과열을 재는 지표' })],
        });
        expect(
            await getGuideTool({ query: '차트 지표' }, ctx(), rt)
        ).toMatchObject({ found: false });
    });
});

describe('cutAtParagraph', () => {
    it('상한 이하면 그대로 돌려준다', () => {
        expect(cutAtParagraph('짧은 글', 100)).toEqual({
            text: '짧은 글',
            truncated: false,
        });
    });

    it('첫 문단이 상한보다 길면 문자 수로 자른다', () => {
        const result = cutAtParagraph('가'.repeat(50), 10);
        expect(result.text).toBe('가'.repeat(10));
        expect(result.truncated).toBe(true);
    });

    it('서로게이트 쌍 중간에서 끊지 않는다', () => {
        const result = cutAtParagraph('😀'.repeat(10), 3);
        expect(result.text).toBe('😀');
    });
});

describe('howtoTopic', () => {
    it.each([
        ['거래량 보는 법', '거래량'],
        ['골든크로스 확인하는 법', '골든크로스'],
        ['골든크로스를 확인하는법', '골든크로스'],
        ['RSI 어떻게 보는 법', 'RSI'],
        ['how to read RSI', 'RSI'],
        ['CPI 뜻', 'CPI'],
        ['CPI의 의미', 'CPI'],
        ['CPI가 뭐야', 'CPI'],
        ['CPI가 뭐야?', 'CPI'],
        ['소비자물가지수란', '소비자물가지수'],
        ['what is CPI', 'CPI'],
        ['what does CPI mean', 'CPI'],
        ['CPI meaning', 'CPI'],
    ])('%s → %s', (query, topic) => {
        expect(howtoTopic(query)).toBe(topic);
    });

    it('꼬리가 없거나 주제어가 비면 null', () => {
        expect(howtoTopic('이중바닥')).toBeNull();
        expect(howtoTopic('보는 법')).toBeNull();
        expect(howtoTopic('뜻')).toBeNull();
    });
});
