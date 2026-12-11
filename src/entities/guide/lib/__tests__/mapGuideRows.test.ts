import { mapGuideRows, type GuideRow } from '../mapGuideRows';

function row(overrides: Partial<GuideRow> = {}): GuideRow {
    return {
        slug: 'rsi',
        category: 'indicators',
        sortOrder: 270,
        related: ['macd'],
        about: [],
        signals: [],
        demoFrom: null,
        origin: 'seed',
        locale: 'ko',
        title: 'RSI',
        aliases: ['상대강도지수'],
        summary: '요약',
        seoTitle: 'RSI 뜻',
        seoDescription: '설명',
        demoCaption: null,
        bodyMd: '## 본문',
        faq: [{ q: '질문', a: '답' }],
        generation: null,
        generatedAt: null,
        auditPassedAt: null,
        entryUpdatedAt: new Date('2026-10-01T00:00:00Z'),
        contentUpdatedAt: new Date('2026-10-02T00:00:00Z'),
        ...overrides,
    };
}

describe('mapGuideRows: indexable', () => {
    const indexableOf = (overrides: Partial<GuideRow>) =>
        mapGuideRows([row(overrides)], 'ko').entries[0]?.indexable;

    it('시드 글은 generation과 무관하게 색인 대상이다', () => {
        expect(
            indexableOf({
                origin: 'seed',
                generation: { seo: { reasons: ['too_similar'] } },
            })
        ).toBe(true);
    });

    it('생성 해설은 SEO 이유가 없거나 점검 기록이 없으면 색인 대상이다', () => {
        expect([
            indexableOf({
                origin: 'generated',
                generation: { seo: { reasons: [] } },
            }),
            indexableOf({ origin: 'generated', generation: { model: 'm' } }),
            indexableOf({ origin: 'generated', generation: null }),
        ]).toEqual([true, true, true]);
    });

    it('생성 해설은 SEO 이유가 하나라도 있으면 색인 대상이 아니다', () => {
        expect(
            indexableOf({
                origin: 'generated',
                generation: { seo: { reasons: ['title_length'] } },
            })
        ).toBe(false);
    });
});

describe('mapGuideRows: origin·publishedAt', () => {
    const entryOf = (overrides: Partial<GuideRow>) =>
        mapGuideRows([row(overrides)], 'ko').entries[0];

    it('생성 해설의 발행 시각은 감사 통과 시각이고, 없으면 만든 시각이다', () => {
        const passed = entryOf({
            origin: 'generated',
            generatedAt: new Date('2026-12-01T00:00:00Z'),
            auditPassedAt: new Date('2026-12-02T03:00:00Z'),
        });
        const unaudited = entryOf({
            origin: 'generated',
            generatedAt: new Date('2026-12-01T00:00:00Z'),
        });

        expect([passed?.origin, passed?.publishedAt]).toEqual([
            'generated',
            '2026-12-02T03:00:00.000Z',
        ]);
        expect(unaudited?.publishedAt).toBe('2026-12-01T00:00:00.000Z');
    });

    it('시드 글은 발행 시각을 모른다', () => {
        const seed = entryOf({
            origin: 'seed',
            generatedAt: new Date('2026-12-01T00:00:00Z'),
        });

        expect([seed?.origin, seed?.publishedAt]).toEqual(['seed', null]);
    });
});

describe('mapGuideRows', () => {
    it('about·signals·demoFrom을 싣고, SignalType이 아닌 signals 값은 버린다', () => {
        const rows = [
            row({
                slug: 'rsi-how-to-read',
                category: 'howto',
                about: ['rsi'],
                signals: ['rsi_oversold', 'bogus'],
                demoFrom: 'rsi',
            }),
        ];
        const [entry] = mapGuideRows(rows, 'ko').entries;
        expect(entry!.about).toEqual(['rsi']);
        expect(entry!.signals).toEqual(['rsi_oversold']);
        expect(entry!.demoFrom).toBe('rsi');
    });

    it('howto가 카탈로그 맨 앞에 온다', () => {
        const rows = [
            row({ slug: 'rsi', category: 'indicators' }),
            row({ slug: 'rsi-how-to-read', category: 'howto' }),
        ];
        expect(mapGuideRows(rows, 'ko').entries.map(e => e.slug)).toEqual([
            'rsi-how-to-read',
            'rsi',
        ]);
    });

    it('요청 로케일 행이 있으면 그것을 쓰고 폴백이 아니다', () => {
        const catalog = mapGuideRows(
            [
                row({ locale: 'ko', title: '알에스아이' }),
                row({ locale: 'en', title: 'RSI guide' }),
            ],
            'en'
        );
        expect(catalog.entries).toHaveLength(1);
        expect(catalog.entries[0]).toMatchObject({
            title: 'RSI guide',
            isFallback: false,
        });
    });

    it('번역 행이 없으면 ko로 채우고 폴백으로 표시한다', () => {
        const catalog = mapGuideRows([row({ locale: 'ko' })], 'ja');
        expect(catalog.entries[0]).toMatchObject({
            title: 'RSI',
            isFallback: true,
        });
    });

    it('ko 요청은 폴백이 아니다', () => {
        const catalog = mapGuideRows([row()], 'ko');
        expect(catalog.entries[0]!.isFallback).toBe(false);
    });

    it('요청도 ko도 아닌 로케일 행은 무시한다', () => {
        const catalog = mapGuideRows([row({ locale: 'zh' })], 'en');
        expect(catalog.entries).toEqual([]);
    });

    it('알 수 없는 카테고리 행은 버린다', () => {
        const catalog = mapGuideRows([row({ category: 'unknown' })], 'ko');
        expect(catalog.entries).toEqual([]);
    });

    it('updatedAt은 항목과 본문 중 늦은 쪽을 ISO로 낸다', () => {
        const catalog = mapGuideRows([row()], 'ko');
        expect(catalog.entries[0]!.updatedAt).toBe('2026-10-02T00:00:00.000Z');
    });

    it('항목이 더 늦게 바뀌었으면 항목 시각을 쓴다', () => {
        const catalog = mapGuideRows(
            [row({ entryUpdatedAt: new Date('2026-11-01T00:00:00Z') })],
            'ko'
        );
        expect(catalog.entries[0]!.updatedAt).toBe('2026-11-01T00:00:00.000Z');
    });

    it('모양이 틀린 faq 원소는 건너뛴다', () => {
        const catalog = mapGuideRows(
            [row({ faq: [{ q: '질문', a: '답' }, { q: 1 }, null, 'x'] })],
            'ko'
        );
        expect(catalog.entries[0]!.faq).toEqual([{ q: '질문', a: '답' }]);
    });

    it('faq가 배열이 아니면 빈 배열이다', () => {
        const catalog = mapGuideRows([row({ faq: { q: 'x' } })], 'ko');
        expect(catalog.entries[0]!.faq).toEqual([]);
    });

    it('카테고리 순서 → order → slug 순으로 정렬한다', () => {
        const catalog = mapGuideRows(
            [
                row({
                    slug: 'z-strategy',
                    category: 'strategies',
                    sortOrder: 1,
                }),
                row({ slug: 'b-ind', category: 'indicators', sortOrder: 20 }),
                row({ slug: 'a-ind', category: 'indicators', sortOrder: 20 }),
                row({ slug: 'doji', category: 'candlesticks', sortOrder: 99 }),
            ],
            'ko'
        );
        expect(catalog.entries.map(e => e.slug)).toEqual([
            'doji',
            'a-ind',
            'b-ind',
            'z-strategy',
        ]);
    });

    describe('출처 판정', () => {
        it('모르는 origin 값은 버린다', () => {
            const catalog = mapGuideRows(
                [row({ slug: 'x', origin: 'imported' }), row()],
                'ko'
            );

            expect(catalog.entries.map(e => e.slug)).toEqual(['rsi']);
        });

        it('macro 분류는 시드 분류들 뒤에 정렬된다', () => {
            const catalog = mapGuideRows(
                [
                    row({
                        slug: 'cpi',
                        category: 'macro',
                        origin: 'generated',
                        sortOrder: 1,
                    }),
                    row({
                        slug: 'rsi',
                        category: 'strategies',
                        sortOrder: 999,
                    }),
                ],
                'ko'
            );

            expect(catalog.entries.map(e => e.slug)).toEqual(['rsi', 'cpi']);
        });
    });
});
