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
                    how: expect.stringContaining('손절가'),
                },
                others: [],
            });
            expect(recordMiss).not.toHaveBeenCalled();
        });

        it('이름이 정확히 같은 가이드 글이 있으면 그 글이 먼저다', async () => {
            loadGuideCatalog.mockResolvedValue({
                entries: [entry({ slug: 'pullback', title: '눌림목' })],
            });
            const result = await getGuideTool({ query: '눌림목' }, ctx(), rt);
            expect(result).toMatchObject({ best: { title: '눌림목' } });
            expect(result).not.toHaveProperty('kind');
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
