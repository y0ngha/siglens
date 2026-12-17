import { and, eq, gte, inArray } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';
import { DrizzleSeoSnapshotRepository } from '@/entities/seo-snapshot/api';
import { seoAnalysisSnapshots } from '@/shared/db/schema';
import type { SiglensDatabase } from '@/shared/db/types';

const generatedAt = new Date('2026-07-24T00:00:00.000Z');
const updatedAt = new Date('2026-07-24T00:00:01.000Z');

/**
 * `findBySymbol`은 **컬럼을 명시해서** 읽으므로 `id` 같은 DB 내부 컬럼은
 * 결과에 오지 않는다 — bare `select()`는 스키마에 컬럼이 추가되는 순간
 * 마이그레이션 전 배포에서 통째로 실패하기 때문이다.
 */
const snapshotRow = {
    symbol: 'AAPL',
    tab: 'technical',
    content: { summary: 'bullish' },
    model: 'deepseek-v4.1-flash',
    generatedAt,
    updatedAt,
    locale: 'ko',
};

const UPSERT_INPUT = {
    symbol: 'aapl',
    tab: 'technical' as const,
    locale: 'ko' as const,
    content: { summary: 'bullish' },
    plain: null,
    model: 'deepseek-v4.1-flash',
    generatedAt,
};

function makeUpsertDb(): {
    db: SiglensDatabase;
    values: ReturnType<typeof vi.fn>;
    onConflictDoUpdate: ReturnType<typeof vi.fn>;
} {
    const onConflictDoUpdate = vi.fn().mockResolvedValue(undefined);
    const values = vi.fn(() => ({ onConflictDoUpdate }));
    const insert = vi.fn(() => ({ values }));

    return {
        db: { insert } as unknown as SiglensDatabase,
        values,
        onConflictDoUpdate,
    };
}

function makeFindBySymbolDb(rows: unknown[]): {
    db: SiglensDatabase;
    where: ReturnType<typeof vi.fn>;
} {
    const where = vi.fn().mockResolvedValue(rows);
    const from = vi.fn(() => ({ where }));
    const select = vi.fn(() => ({ from }));
    return {
        db: { select } as unknown as SiglensDatabase,
        where,
    };
}

describe('DrizzleSeoSnapshotRepository.upsert', () => {
    it('uppercases the symbol and calls onConflictDoUpdate targeting (symbol, tab, locale)', async () => {
        const { db, values, onConflictDoUpdate } = makeUpsertDb();
        const repo = new DrizzleSeoSnapshotRepository(db);

        await repo.upsert(UPSERT_INPUT);

        const [insertedValues] = values.mock.calls[0] ?? [];
        expect(insertedValues).toMatchObject({
            symbol: 'AAPL',
            tab: 'technical',
            content: { summary: 'bullish' },
            model: 'deepseek-v4.1-flash',
            generatedAt,
        });
        expect(
            (insertedValues as { updatedAt: Date }).updatedAt
        ).toBeInstanceOf(Date);

        const [conflictArgs] = onConflictDoUpdate.mock.calls[0] ?? [];
        const { target, set } = conflictArgs as {
            target: unknown[];
            set: {
                content: unknown;
                model: string;
                generatedAt: Date;
                updatedAt: Date;
            };
        };
        // 스위치와 무관하게 3열이다 — 2열로 돌아가면 0030을 적용할 수 있는
        // 시점이 사라진다(스위치 ON = 비-ko 쓰기 시작 = 구 unique와 23505 충돌).
        expect(target).toEqual([
            seoAnalysisSnapshots.symbol,
            seoAnalysisSnapshots.tab,
            seoAnalysisSnapshots.locale,
        ]);
        expect(set.content).toEqual({ summary: 'bullish' });
        expect(set.model).toBe('deepseek-v4.1-flash');
        expect(set.generatedAt).toBe(generatedAt);
        expect(set.updatedAt).toBeInstanceOf(Date);
    });
});

describe('DrizzleSeoSnapshotRepository.findBySymbol', () => {
    it('queries with the uppercased symbol and returns rows', async () => {
        const rows = [snapshotRow, { ...snapshotRow, tab: 'overall' }];
        const { db, where } = makeFindBySymbolDb(rows);
        const repo = new DrizzleSeoSnapshotRepository(db);

        const result = await repo.findBySymbol('aapl', 'ko');

        expect(result).toEqual(rows);
        expect(where.mock.calls[0]?.[0]).toEqual(
            eq(seoAnalysisSnapshots.symbol, 'AAPL')
        );
    });

    it('reader mode drops languages the reader cannot read (ko reader, ja-only row)', async () => {
        const { db } = makeFindBySymbolDb([{ ...snapshotRow, locale: 'ja' }]);
        const repo = new DrizzleSeoSnapshotRepository(db);

        await expect(repo.findBySymbol('AAPL', 'ko')).resolves.toEqual([]);
    });

    it('anyLocale picks the freshest row per tab in any language — a newer ja row beats an older ko row for a ko asker', async () => {
        const older = new Date('2026-09-10T00:00:00.000Z');
        const newer = new Date('2026-09-12T00:00:00.000Z');
        const rows = [
            {
                ...snapshotRow,
                locale: 'ko',
                generatedAt: older,
                content: { v: 'ko-old' },
            },
            {
                ...snapshotRow,
                locale: 'ja',
                generatedAt: newer,
                content: { v: 'ja-new' },
            },
            {
                ...snapshotRow,
                tab: 'news',
                locale: 'zh',
                generatedAt: older,
                content: { v: 'zh-only' },
            },
        ];
        const repo = new DrizzleSeoSnapshotRepository(
            makeFindBySymbolDb(rows).db
        );

        const ko = await repo.findBySymbol('AAPL', 'ko', { anyLocale: true });
        expect(ko).toHaveLength(2);
        expect(ko.find(s => s.tab === 'technical')?.content).toEqual({
            v: 'ja-new',
        });
        // A zh-only tab is still returned to a ko asker.
        expect(ko.find(s => s.tab === 'news')?.content).toEqual({
            v: 'zh-only',
        });
    });

    it('anyLocale breaks an exact generatedAt tie by requested language, then Korean', async () => {
        const rows = [
            { ...snapshotRow, locale: 'zh', content: { v: 'zh' } },
            { ...snapshotRow, locale: 'ko', content: { v: 'ko' } },
            { ...snapshotRow, locale: 'en', content: { v: 'en' } },
        ];
        const repo = new DrizzleSeoSnapshotRepository(
            makeFindBySymbolDb(rows).db
        );

        expect(
            (await repo.findBySymbol('AAPL', 'en', { anyLocale: true }))[0]
                ?.content
        ).toEqual({ v: 'en' });
        expect(
            (await repo.findBySymbol('AAPL', 'ja', { anyLocale: true }))[0]
                ?.content
        ).toEqual({ v: 'ko' });
    });

    it('returns an empty array when no snapshots exist', async () => {
        const { db } = makeFindBySymbolDb([]);
        const repo = new DrizzleSeoSnapshotRepository(db);

        await expect(repo.findBySymbol('AAPL', 'ko')).resolves.toEqual([]);
    });
});

describe('DrizzleSeoSnapshotRepository.findGeneratedAtMap', () => {
    it('returns an empty Map for empty input without querying the db', async () => {
        const { db, where } = makeFindBySymbolDb([]);
        const repo = new DrizzleSeoSnapshotRepository(db);

        const result = await repo.findGeneratedAtMap([]);

        expect(result).toEqual(new Map());
        expect(where).not.toHaveBeenCalled();
    });

    it('returns a Map keyed by `${symbol}:${tab}` to generatedAt, querying with uppercased symbols', async () => {
        const rows = [
            { symbol: 'AAPL', tab: 'technical', generatedAt },
            { symbol: 'MSFT', tab: 'overall', generatedAt: updatedAt },
        ];
        const { db, where } = makeFindBySymbolDb(rows);
        const repo = new DrizzleSeoSnapshotRepository(db);

        const result = await repo.findGeneratedAtMap(['aapl', 'msft']);

        expect(result).toEqual(
            new Map([
                ['AAPL:technical', generatedAt],
                ['MSFT:overall', updatedAt],
            ])
        );
        expect(where.mock.calls[0]?.[0]).toEqual(
            inArray(seoAnalysisSnapshots.symbol, ['AAPL', 'MSFT'])
        );
    });
});

describe('DrizzleSeoSnapshotRepository.listFreshSymbolTabs', () => {
    function repoReturning(rows: unknown[]) {
        const where = vi.fn().mockResolvedValue(rows);
        const from = vi.fn(() => ({ where }));
        const select = vi.fn((_fields: Record<string, unknown>) => ({ from }));
        const repo = new DrizzleSeoSnapshotRepository({
            select,
        } as unknown as SiglensDatabase);
        return { repo, select, where };
    }

    it('탭·독자 로케일 폴백·신선도로 거르고 본문 전체 없이 산문 원천 필드 투영만 읽는다', async () => {
        const generatedAt = new Date('2026-09-20T03:00:00.000Z');
        const { repo, select, where } = repoReturning([
            {
                symbol: 'AAPL',
                tab: 'news',
                locale: 'ko',
                generatedAt,
                prose: { currentDriverKo: '뉴스 동인 문단' },
            },
        ]);
        const since = new Date('2026-09-10T00:00:00.000Z');

        const result = await repo.listFreshSymbolTabs(
            ['technical', 'news'],
            'ko',
            since
        );

        expect(result).toEqual([
            { symbol: 'AAPL', tab: 'news', generatedAt, hasProse: true },
        ]);
        // 본문(JSONB) 전체가 아니라 `prose` 투영만 끌어온다 — sitemap 한 번에 수십 MB가 된다.
        // 호출 순서에 기대지 않고 판별 인자(`prose` 키)로 찾는다.
        const selected = select.mock.calls.find(
            ([fields]) => 'prose' in fields
        )![0];
        expect(Object.keys(selected).toSorted()).toEqual([
            'generatedAt',
            'locale',
            'prose',
            'symbol',
            'tab',
        ]);
        expect(selected).not.toHaveProperty('content');
        // 투영 SQL은 PROSE_SOURCE_FIELDS의 필드만 jsonb_build_object로 뽑는다.
        const { sql: projectionSql } = new PgDialect().sqlToQuery(
            selected.prose as never
        );
        expect(projectionSql).toBe(
            'case "seo_analysis_snapshots"."tab" when $1 then jsonb_build_object(\'summary\', "seo_analysis_snapshots"."content" -> \'summary\', \'patternSummaries\', "seo_analysis_snapshots"."content" -> \'patternSummaries\', \'strategyResults\', "seo_analysis_snapshots"."content" -> \'strategyResults\') when $2 then jsonb_build_object(\'currentDriverKo\', "seo_analysis_snapshots"."content" -> \'currentDriverKo\', \'keyEventsKo\', "seo_analysis_snapshots"."content" -> \'keyEventsKo\', \'upcomingEventsKo\', "seo_analysis_snapshots"."content" -> \'upcomingEventsKo\') else null end'
        );
        expect(where.mock.calls[0]?.[0]).toEqual(
            and(
                inArray(seoAnalysisSnapshots.tab, ['technical', 'news']),
                inArray(seoAnalysisSnapshots.locale, ['ko', 'en']),
                gte(seoAnalysisSnapshots.generatedAt, since)
            )
        );
    });

    it('투영된 산문이 렌더 가능하지 않으면 hasProse=false다 — 행 존재만으로 "산문 있음"이 되지 않는다', async () => {
        const generatedAt = new Date('2026-09-20T03:00:00.000Z');
        const { repo } = repoReturning([
            {
                symbol: 'AAPL',
                tab: 'technical',
                locale: 'ko',
                generatedAt,
                prose: { summary: null, patternSummaries: null },
            },
            {
                symbol: 'MSFT',
                tab: 'news',
                locale: 'ko',
                generatedAt,
                prose: { currentDriverKo: '  ', keyEventsKo: [] },
            },
            {
                symbol: 'NVDA',
                tab: 'technical',
                locale: 'ko',
                generatedAt,
                prose: null,
            },
            {
                symbol: 'TSLA',
                tab: 'technical',
                locale: 'ko',
                generatedAt,
                // 드라이버가 jsonb 식 결과를 문자열로 줘도 같은 판정이다.
                prose: JSON.stringify({ summary: '요약 문단입니다.' }),
            },
        ]);

        const result = await repo.listFreshSymbolTabs(
            ['technical', 'news'],
            'ko',
            new Date(0)
        );

        const hasProseOf = (symbol: string) =>
            result.find(r => r.symbol === symbol)?.hasProse;
        expect(hasProseOf('AAPL')).toBe(false);
        expect(hasProseOf('MSFT')).toBe(false);
        expect(hasProseOf('NVDA')).toBe(false);
        expect(hasProseOf('TSLA')).toBe(true);
    });

    it('같은 (symbol, tab)의 로케일별 행은 폴백 순서가 앞선 한 행으로 합친다 — 페이지가 렌더하는 행의 시각이다', async () => {
        const koAt = new Date('2026-09-20T03:00:00.000Z');
        const enAt = new Date('2026-09-21T03:00:00.000Z');
        // en 행이 더 최근이어도 ko 요청의 폴백 체인은 ko가 먼저다.
        const { repo } = repoReturning([
            {
                symbol: 'AAPL',
                tab: 'news',
                locale: 'en',
                generatedAt: enAt,
                prose: null,
            },
            {
                symbol: 'AAPL',
                tab: 'news',
                locale: 'ko',
                generatedAt: koAt,
                prose: null,
            },
            {
                symbol: 'MSFT',
                tab: 'news',
                locale: 'en',
                generatedAt: enAt,
                prose: null,
            },
        ]);

        const result = await repo.listFreshSymbolTabs(
            ['news'],
            'ko',
            new Date(0)
        );

        expect(result).toHaveLength(2);
        expect(result).toContainEqual({
            symbol: 'AAPL',
            tab: 'news',
            generatedAt: koAt,
            hasProse: false,
        });
        // ko 행이 없는 종목은 en 폴백 행의 시각을 쓴다.
        expect(result).toContainEqual({
            symbol: 'MSFT',
            tab: 'news',
            generatedAt: enAt,
            hasProse: false,
        });
    });

    it('같은 symbol의 서로 다른 탭은 각자 한 행이다', async () => {
        const { repo } = repoReturning([
            {
                symbol: 'AAPL',
                tab: 'news',
                locale: 'ko',
                generatedAt: new Date('2026-09-20T03:00:00.000Z'),
            },
            {
                symbol: 'AAPL',
                tab: 'technical',
                locale: 'ko',
                generatedAt: new Date('2026-09-20T23:00:00.000Z'),
            },
        ]);

        const result = await repo.listFreshSymbolTabs(
            ['technical', 'news'],
            'ko',
            new Date(0)
        );

        expect(result.map(r => `${r.symbol}:${r.tab}`).toSorted()).toEqual([
            'AAPL:news',
            'AAPL:technical',
        ]);
    });
});
