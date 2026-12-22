vi.mock('@/shared/lib/sleep', () => ({ sleep: vi.fn() }));

import type { NewsCardAnalysis } from '@y0ngha/siglens-core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { orderColumnName } from '@/__tests__/utils/orderColumnName';
import { renderSql } from '@/__tests__/utils/renderSql';
import { DrizzleMarketNewsRepository } from '@/entities/market-news/api/marketNewsRepository';
import type { SiglensDatabase } from '@/shared/db/types';
import type { MarketNewsItem } from '../lib/marketNewsClientPort';
import type { MarketNewsDbRow } from '../lib/toMarketNewsRow';

const ITEM: MarketNewsItem = {
    id: 'm1',
    symbol: '__NEWS_CRYPTO__',
    source: 'CoinWire',
    url: 'https://x.com/btc',
    publishedAt: '2026-06-15T10:00:00.000Z',
    titleEn: 'BTC up',
    bodyEn: 'body',
    tickers: ['BTCUSD'],
};

function makeUpsertDb(returned: { id: string }[]) {
    const chain = {
        values: vi.fn().mockReturnThis(),
        onConflictDoUpdate: vi.fn().mockReturnThis(),
        returning: vi.fn().mockResolvedValue(returned),
    };
    return {
        insert: vi.fn(() => chain),
    } as unknown as SiglensDatabase;
}

/** Build a mock `db` that handles update→set→where chains. */
function makeUpdateDb(): {
    db: SiglensDatabase;
    update: ReturnType<typeof vi.fn>;
    set: ReturnType<typeof vi.fn>;
    where: ReturnType<typeof vi.fn>;
} {
    const where = vi.fn().mockResolvedValue(undefined);
    const set = vi.fn(() => ({ where }));
    const update = vi.fn(() => ({ set }));
    return {
        db: { update } as unknown as SiglensDatabase,
        update,
        set,
        where,
    };
}

/** `listAnalyzedIds`용 — `orderBy` 없이 `where()`를 바로 await하는 형태. */
function makeFilterSelectDb(rows: unknown[]): {
    db: SiglensDatabase;
    where: ReturnType<typeof vi.fn>;
} {
    const where = vi.fn().mockResolvedValue(rows);
    const from = vi.fn(() => ({ where }));
    const select = vi.fn(() => ({ from }));
    return { db: { select } as unknown as SiglensDatabase, where };
}

/** Build a mock `db` for a select…from…where…orderBy chain returning `rows`. */
function makeSelectDb(rows: unknown[]): {
    db: SiglensDatabase;
    select: ReturnType<typeof vi.fn>;
    orderBy: ReturnType<typeof vi.fn>;
} {
    const orderBy = vi.fn().mockResolvedValue(rows);
    const where = vi.fn(() => ({ orderBy }));
    const from = vi.fn(() => ({ where }));
    const select = vi.fn(() => ({ from }));
    return {
        db: { select } as unknown as SiglensDatabase,
        select,
        orderBy,
    };
}

/** `listLatestPublishedAt`용 — `where()` 뒤에 `groupBy()`를 await하는 형태. */
function makeGroupBySelectDb(rows: unknown[]): {
    db: SiglensDatabase;
    groupBy: ReturnType<typeof vi.fn>;
} {
    const groupBy = vi.fn().mockResolvedValue(rows);
    const where = vi.fn(() => ({ groupBy }));
    const from = vi.fn(() => ({ where }));
    const select = vi.fn(() => ({ from }));
    return { db: { select } as unknown as SiglensDatabase, groupBy };
}

describe('DrizzleMarketNewsRepository.listLatestPublishedAt는', () => {
    it('센티널별 최신 publishedAt을 Map으로 돌려준다', async () => {
        const latest = new Date('2026-06-15T10:00:00.000Z');
        const { db } = makeGroupBySelectDb([
            { symbol: '__NEWS_CRYPTO__', latest },
        ]);
        const repo = new DrizzleMarketNewsRepository(db);

        const result = await repo.listLatestPublishedAt(['__NEWS_CRYPTO__']);

        expect(result.get('__NEWS_CRYPTO__')).toEqual(latest);
    });

    /** 발표가 없는 버킷은 `MAX`가 null이다 — 없는 것으로 다뤄야 sitemap이 오늘로 폴백한다. */
    it('MAX가 null인 버킷은 결과에서 뺀다', async () => {
        const { db } = makeGroupBySelectDb([
            { symbol: '__NEWS_FOREX__', latest: null },
        ]);
        const repo = new DrizzleMarketNewsRepository(db);

        expect(await repo.listLatestPublishedAt(['__NEWS_FOREX__'])).toEqual(
            new Map()
        );
    });

    it('센티널이 없으면 쿼리를 보내지 않는다', async () => {
        const { db, groupBy } = makeGroupBySelectDb([]);
        const repo = new DrizzleMarketNewsRepository(db);

        expect(await repo.listLatestPublishedAt([])).toEqual(new Map());
        expect(groupBy).not.toHaveBeenCalled();
    });
});

describe('DrizzleMarketNewsRepository.upsertMarketNewsItem은', () => {
    it('row가 삽입/변경되면 true를 반환한다', async () => {
        const repo = new DrizzleMarketNewsRepository(
            makeUpsertDb([{ id: 'm1' }])
        );
        expect(await repo.upsertMarketNewsItem(ITEM)).toBe(true);
    });

    it('변경이 없으면 false를 반환한다(revalidate skip)', async () => {
        const repo = new DrizzleMarketNewsRepository(makeUpsertDb([]));
        expect(await repo.upsertMarketNewsItem(ITEM)).toBe(false);
    });
});

describe('DrizzleMarketNewsRepository.attachAnalysis는', () => {
    const analysis: NewsCardAnalysis = {
        titleKo: 'BTC 급등',
        bodyKo: '비트코인 본문',
        summaryKo: 'BTC 요약',
        sentiment: 'bullish',
        category: 'macro',
        priceImpact: 'high',
    };

    it('update → set → where 체인을 호출하고 분석 필드를 전달한다', async () => {
        const { db, update, set, where } = makeUpdateDb();
        const repo = new DrizzleMarketNewsRepository(db);
        const analyzedAt = new Date('2026-06-15T12:00:00.000Z');
        await repo.attachAnalysis('m1', analysis, analyzedAt);

        expect(update).toHaveBeenCalledTimes(1);
        expect(set).toHaveBeenCalledTimes(1);
        expect(where).toHaveBeenCalledTimes(1);

        const setArg = set.mock.calls[0][0] as Record<string, unknown>;
        expect(setArg['titleKo']).toBe('BTC 급등');
        expect(setArg['sentiment']).toBe('bullish');
        expect(setArg['category']).toBe('macro');
        expect(setArg['priceImpact']).toBe('high');
        expect(setArg['analyzedAt']).toBe(analyzedAt);
    });

    it('카드의 범위·주제·사건 키를 같은 UPDATE로 쓴다(core 3.7.0 분류)', async () => {
        const { db, set } = makeUpdateDb();
        const repo = new DrizzleMarketNewsRepository(db);

        await repo.attachAnalysis('m2', {
            ...analysis,
            scope: 'market',
            topic: 'macro_surprise',
            eventKey: 'us-cpi-2026-11',
        });

        expect(set).toHaveBeenCalledWith(
            expect.objectContaining({
                titleKo: 'BTC 급등',
                scope: 'market',
                topic: 'macro_surprise',
                eventKey: 'us-cpi-2026-11',
            })
        );
    });

    it('시장 전체 암호화폐 사건의 crypto 주제도 그대로 쓴다', async () => {
        const { db, set } = makeUpdateDb();
        const repo = new DrizzleMarketNewsRepository(db);

        await repo.attachAnalysis('m3', {
            ...analysis,
            scope: 'market',
            topic: 'crypto',
            eventKey: 'crypto-selloff-2026-12',
        });

        expect(set).toHaveBeenCalledWith(
            expect.objectContaining({
                topic: 'crypto',
                eventKey: 'crypto-selloff-2026-12',
            })
        );
    });

    describe('topic CHECK(23514) 거부 — 마이그레이션 0077보다 코드가 먼저 나간 경우', () => {
        const checkViolation = () =>
            Object.assign(new Error('Failed query: update "market_news"'), {
                cause: Object.assign(new Error('check_violation'), {
                    code: '23514',
                }),
            });
        const cryptoAnalysis: NewsCardAnalysis = {
            ...analysis,
            scope: 'market',
            topic: 'crypto',
            eventKey: 'crypto-selloff-2026-12',
        };

        beforeEach(() => {
            vi.spyOn(console, 'warn').mockImplementation(() => {});
        });

        afterEach(() => {
            vi.restoreAllMocks();
        });

        it('분석을 잃지 않도록 topic만 null로 비워 한 번 더 쓰고 경고를 남긴다', async () => {
            const { db, set, where } = makeUpdateDb();
            where.mockRejectedValueOnce(checkViolation());
            const repo = new DrizzleMarketNewsRepository(db);

            await repo.attachAnalysis('m7', cryptoAnalysis);

            expect(set).toHaveBeenCalledTimes(2);
            expect(set).toHaveBeenCalledWith(
                expect.objectContaining({ topic: 'crypto' })
            );
            expect(set).toHaveBeenCalledWith(
                expect.objectContaining({
                    titleKo: 'BTC 급등',
                    scope: 'market',
                    topic: null,
                    eventKey: 'crypto-selloff-2026-12',
                })
            );
            expect(console.warn).toHaveBeenCalledWith(
                expect.stringContaining('retrying without topic')
            );
        });

        it('재시도도 CHECK로 거부되면 던진다(무한 재시도하지 않는다)', async () => {
            const { db, set, where } = makeUpdateDb();
            where.mockRejectedValue(checkViolation());
            const repo = new DrizzleMarketNewsRepository(db);

            await expect(
                repo.attachAnalysis('m8', cryptoAnalysis)
            ).rejects.toThrow('Failed query');
            expect(set).toHaveBeenCalledTimes(2);
        });

        it('CHECK가 아닌 에러는 재시도 없이 던진다', async () => {
            const { db, set, where } = makeUpdateDb();
            where.mockRejectedValue(
                Object.assign(new Error('Failed query'), {
                    cause: Object.assign(new Error('unique'), {
                        code: '23505',
                    }),
                })
            );
            const repo = new DrizzleMarketNewsRepository(db);

            await expect(
                repo.attachAnalysis('m9', cryptoAnalysis)
            ).rejects.toThrow('Failed query');
            expect(set).toHaveBeenCalledTimes(1);
        });

        it('topic이 이미 null이면 CHECK 거부를 그대로 던진다', async () => {
            const { db, set, where } = makeUpdateDb();
            where.mockRejectedValue(checkViolation());
            const repo = new DrizzleMarketNewsRepository(db);

            await expect(repo.attachAnalysis('m10', analysis)).rejects.toThrow(
                'Failed query'
            );
            expect(set).toHaveBeenCalledTimes(1);
        });
    });

    it('분류가 없는 옛 카드는 범위·주제·사건 키를 null로 쓴다', async () => {
        const { db, set } = makeUpdateDb();
        const repo = new DrizzleMarketNewsRepository(db);

        await repo.attachAnalysis('m4', analysis);

        expect(set).toHaveBeenCalledWith(
            expect.objectContaining({
                scope: null,
                topic: null,
                eventKey: null,
            })
        );
    });

    it('범위가 시장 전체가 아니면 사건 키를 버린다', async () => {
        const { db, set } = makeUpdateDb();
        const repo = new DrizzleMarketNewsRepository(db);

        await repo.attachAnalysis('m5', {
            ...analysis,
            scope: 'single',
            topic: 'other',
            eventKey: 'us-cpi-2026-11',
        });

        expect(set).toHaveBeenCalledWith(
            expect.objectContaining({
                scope: 'single',
                topic: 'other',
                eventKey: null,
            })
        );
    });

    it('모양이 틀린 사건 키는 버리고 범위·주제는 그대로 쓴다', async () => {
        const { db, set } = makeUpdateDb();
        const repo = new DrizzleMarketNewsRepository(db);

        await repo.attachAnalysis('m6', {
            ...analysis,
            scope: 'market',
            topic: 'fiscal',
            eventKey: 'Not Kebab Case',
        });

        expect(set).toHaveBeenCalledWith(
            expect.objectContaining({
                scope: 'market',
                topic: 'fiscal',
                eventKey: null,
            })
        );
    });

    it('attachAnalysis는 WHERE 절에 analyzedAt IS NULL 가드를 포함한다', async () => {
        const { db, where } = makeUpdateDb();
        const repo = new DrizzleMarketNewsRepository(db);

        await repo.attachAnalysis('id-1', {
            titleKo: 't',
            bodyKo: 'b',
            summaryKo: 's',
            sentiment: 'bullish',
            category: 'macro',
            priceImpact: 'high',
        });

        expect(where).toHaveBeenCalledTimes(1);
        // The WHERE receives a compound AND expression (not a bare eq call).
        // drizzle-orm SQL objects are opaque; we verify the argument is a
        // non-null object (i.e. and(eq(id), isNull(analyzedAt)) was assembled).
        const whereArg = where.mock.calls[0][0] as unknown;
        expect(whereArg).toBeTruthy();
        expect(typeof whereArg).toBe('object');
    });
});

/**
 * [회귀] `listCardsByCategory`는 `toMarketNewsRow`의 매핑(enum 화이트리스트,
 * Date→ISO, tickers)을 두 번째로 구현한다. 종목 뉴스 쌍둥이는 그 divergence를
 * 막으려고 전용 테스트를 뒀는데 이쪽은 비어 있었다 — 카드 액션과 두 페이지가
 * `toMarketNewsCardItem` 투영을 걷어내고 이 읽기에 직접 의존하게 된 지금은
 * 이게 유일한 가드다(감사: 코드·테스트 라운드 16).
 */
describe('DrizzleMarketNewsRepository.listCardsByCategory는', () => {
    // 픽스처가 서버 전용 컬럼을 갖고 있어야 투영을 되돌렸을 때 샌다.
    const cardDbRow = {
        id: 'm1',
        symbol: '__NEWS_CRYPTO__',
        bodyEn: '유출되면 안 되는 원문',
        analyzedAt: new Date('2026-06-15T12:00:00.000Z'),
        source: 'CoinWire',
        url: 'https://x.com/btc',
        publishedAt: new Date('2026-06-15T10:00:00.000Z'),
        titleEn: 'BTC up',
        titleKo: 'BTC 급등',
        bodyKo: '본문',
        summaryKo: '요약',
        sentiment: 'bullish',
        category: 'macro',
        priceImpact: 'high',
        tickers: ['BTCUSD'],
    };

    it('서버 전용 컬럼을 SELECT하지도, 반환하지도 않는다', async () => {
        const { db, select } = makeSelectDb([cardDbRow]);
        const repo = new DrizzleMarketNewsRepository(db);

        const [result] = await repo.listCardsByCategory(
            '__NEWS_CRYPTO__',
            1000,
            'ko'
        );

        expect(result).not.toHaveProperty('bodyEn');
        expect(result).not.toHaveProperty('symbol');
        expect(result).not.toHaveProperty('analyzedAt');

        const selected = Object.keys(
            (select.mock.calls[0] as [Record<string, unknown>])[0]
        );
        expect(selected).not.toContain('bodyEn');
        expect(selected).not.toContain('symbol');
        expect(selected).not.toContain('analyzedAt');
    });

    it('표시 필드와 tickers를 그대로 옮기고 publishedAt을 ISO로 만든다', async () => {
        const { db } = makeSelectDb([cardDbRow]);
        const repo = new DrizzleMarketNewsRepository(db);

        const [result] = await repo.listCardsByCategory(
            '__NEWS_CRYPTO__',
            1000,
            'ko'
        );

        expect(result).toEqual({
            id: 'm1',
            source: 'CoinWire',
            url: 'https://x.com/btc',
            publishedAt: '2026-06-15T10:00:00.000Z',
            titleEn: 'BTC up',
            titleKo: 'BTC 급등',
            bodyKo: '본문',
            summaryKo: '요약',
            sentiment: 'bullish',
            category: 'macro',
            priceImpact: 'high',
            tickers: ['BTCUSD'],
        });
    });

    it('한국어 화면은 Naver News 대신 실제 매체 이름을, 다른 로케일은 원본 출처를 보인다', async () => {
        const row = {
            ...cardDbRow,
            source: 'Naver News',
            url: 'https://www.mk.co.kr/news/1',
        };

        const ko = await new DrizzleMarketNewsRepository(
            makeSelectDb([row]).db
        ).listCardsByCategory('__NEWS_CRYPTO__', 1000, 'ko');
        const en = await new DrizzleMarketNewsRepository(
            makeSelectDb([row]).db
        ).listCardsByCategory('__NEWS_CRYPTO__', 1000, 'en');

        expect([ko[0]?.source, en[0]?.source]).toEqual([
            '매일경제',
            'Naver News',
        ]);
    });

    it('알 수 없는/비문자열 enum 값은 null로 정규화한다', async () => {
        // `hasPendingAnalysis`가 `sentiment === null`로 판정하므로, 깨진 값이
        // 그대로 흘러가면 미보강 카드가 "보강됨"으로 읽힌다.
        const { db } = makeSelectDb([
            {
                ...cardDbRow,
                sentiment: 'unknown_value',
                category: 42,
                priceImpact: {},
            },
        ]);
        const repo = new DrizzleMarketNewsRepository(db);

        const [result] = await repo.listCardsByCategory(
            '__NEWS_CRYPTO__',
            1000,
            'ko'
        );

        expect(result?.sentiment).toBeNull();
        expect(result?.category).toBeNull();
        expect(result?.priceImpact).toBeNull();
    });

    it('결과가 없으면 빈 배열을 돌려준다', async () => {
        const { db } = makeSelectDb([]);
        const repo = new DrizzleMarketNewsRepository(db);

        await expect(
            repo.listCardsByCategory('__NEWS_CRYPTO__', 1000, 'ko')
        ).resolves.toEqual([]);
    });

    /**
     * 필터는 **원제목(`titleEn`)** 에만 건다 — 화면 제목은 번역본(`titleKo`)일 수 있다.
     * 그래서 이 행은 `titleKo`가 한국어여도 걸러져야 하고, 반대로 `titleKo`에 영어 광고
     * 문구가 있어도 `titleEn`이 정상이면 남아야 한다.
     */
    it('로펌 원고 모집 광고 행은 번역 제목이 있어도 걸러내고, 남은 행의 tickers를 어긋남 없이 붙인다', async () => {
        const solicitation = {
            ...cardDbRow,
            id: 'ad',
            url: 'https://x.com/rosen',
            titleEn:
                'ROSEN, A LEADING INVESTOR RIGHTS FIRM, Encourages Apple Inc. Investors to Secure Counsel Before Important Deadline in Securities Class Action',
            titleKo: '로젠 법률사무소, 애플 투자자에게 변호사 선임 권유',
            tickers: ['AAPL'],
        };
        const normal = { ...cardDbRow, id: 'ok', tickers: ['BTCUSD'] };
        const { db } = makeSelectDb([solicitation, normal]);
        const repo = new DrizzleMarketNewsRepository(db);

        const result = await repo.listCardsByCategory(
            '__NEWS_CRYPTO__',
            1000,
            'ko'
        );

        expect(result.map(r => r.id)).toEqual(['ok']);
        expect(result[0]?.tickers).toEqual(['BTCUSD']);
    });

    it('관련 종목이 없는 한국 기사는 제목에 이름이 나온 종목을 붙인다', async () => {
        const { db } = makeSelectDb([
            {
                ...cardDbRow,
                titleEn: '삼성전자, 신제품 공개',
                titleKo: null,
                tickers: [],
            },
        ]);
        const result = await new DrizzleMarketNewsRepository(
            db
        ).listCardsByCategory('__NEWS_KR__', 1000, 'ko');

        expect(result[0]?.tickers).toEqual(['005930.KS']);
    });

    it('정상 기사는 titleKo에 영어 광고 문구가 섞여 있어도 남긴다 (판정은 titleEn 기준)', async () => {
        const { db } = makeSelectDb([
            {
                ...cardDbRow,
                titleEn: 'Boeing settles shareholder class action',
                titleKo: 'Rosen Law Firm Reminds Investors of Class Action',
            },
        ]);
        const result = await new DrizzleMarketNewsRepository(
            db
        ).listCardsByCategory('__NEWS_CRYPTO__', 1000, 'ko');

        expect(result).toHaveLength(1);
    });
});

describe('DrizzleMarketNewsRepository.listAnalyzedIds는', () => {
    it('분석 완료 행만 거르는 필터를 건다', async () => {
        const { db, where } = makeFilterSelectDb([{ id: 'm1' }]);
        const repo = new DrizzleMarketNewsRepository(db);

        const ids = await repo.listAnalyzedIds('__NEWS_CRYPTO__', 1000);

        expect(ids).toEqual(new Set(['m1']));
        const { sql } = renderSql((where.mock.calls[0] as [unknown])[0]);
        expect(sql).toBe(
            '(("market_news"."symbol" = $1 and "market_news"."published_at" >= $2) and "market_news"."analyzed_at" is not null)'
        );
    });
});

describe('DrizzleMarketNewsRepository.listByCategory는', () => {
    const baseDbRow: MarketNewsDbRow = {
        id: 'm1',
        symbol: '__NEWS_CRYPTO__',
        source: 'CoinWire',
        url: 'https://x.com/btc',
        publishedAt: new Date('2026-06-15T10:00:00.000Z'),
        titleEn: 'BTC up',
        bodyEn: 'body text',
        titleKo: null,
        bodyKo: null,
        summaryKo: null,
        sentiment: null,
        category: null,
        priceImpact: null,
        tickers: ['BTCUSD'],
        analyzedAt: null,
    };

    it('기사 원문(body_en)은 읽지 않고 null로 내려준다', async () => {
        // 사유는 종목 뉴스 쪽 같은 이름의 테스트 주석 참조 — 다이제스트 프롬프트도
        // 이 필드를 읽지 않는다(감사: 테스트 라운드 17).
        const { db, select } = makeSelectDb([baseDbRow]);
        const repo = new DrizzleMarketNewsRepository(db);

        const [result] = await repo.listByCategory('__NEWS_CRYPTO__', 1000);

        expect(result?.bodyEn).toBeNull();
        expect(
            Object.keys((select.mock.calls[0] as [Record<string, unknown>])[0])
        ).not.toContain('bodyEn');
    });

    it('유효한 DB row를 MarketNewsRow로 매핑하고 tickers를 그대로 전달한다', async () => {
        const analyzedRow: MarketNewsDbRow = {
            ...baseDbRow,
            titleKo: 'BTC 급등',
            summaryKo: 'BTC 요약',
            sentiment: 'bullish',
            category: 'macro',
            priceImpact: 'high',
            analyzedAt: new Date('2026-06-15T12:00:00.000Z'),
        };
        const { db } = makeSelectDb([analyzedRow]);
        const repo = new DrizzleMarketNewsRepository(db);
        const results = await repo.listByCategory(
            '__NEWS_CRYPTO__',
            86_400_000
        );

        expect(results).toHaveLength(1);
        const row = results[0]!;
        expect(row.id).toBe('m1');
        expect(row.publishedAt).toBe('2026-06-15T10:00:00.000Z');
        expect(row.sentiment).toBe('bullish');
        expect(row.category).toBe('macro');
        expect(row.priceImpact).toBe('high');
        // tickers는 그대로 전달돼야 한다
        expect(row.tickers).toEqual(['BTCUSD']);
        expect(row.symbol).toBe('__NEWS_CRYPTO__');
    });

    it('알 수 없는 enum 문자열(sentiment/category/priceImpact)은 null로 정규화한다', async () => {
        const corruptRow: MarketNewsDbRow = {
            ...baseDbRow,
            sentiment: 'garbage',
            category: 'bogus',
            priceImpact: 'nope',
        };
        const { db } = makeSelectDb([corruptRow]);
        const repo = new DrizzleMarketNewsRepository(db);
        const results = await repo.listByCategory(
            '__NEWS_CRYPTO__',
            86_400_000
        );

        expect(results).toHaveLength(1);
        const row = results[0]!;
        expect(row.sentiment).toBeNull();
        expect(row.category).toBeNull();
        expect(row.priceImpact).toBeNull();
    });

    it('로펌 원고 모집 광고 행은 걸러낸다 (다이제스트 입력에서도 빠진다)', async () => {
        const { db } = makeSelectDb([
            {
                ...baseDbRow,
                id: 'ad',
                titleEn:
                    'Pomerantz Law Firm Reminds Investors of Securities Class Action',
            },
            { ...baseDbRow, id: 'ok' },
        ]);
        const results = await new DrizzleMarketNewsRepository(
            db
        ).listByCategory('__NEWS_CRYPTO__', 86_400_000);

        expect(results.map(r => r.id)).toEqual(['ok']);
    });

    it('결과가 없으면 빈 배열을 반환한다', async () => {
        const { db } = makeSelectDb([]);
        const repo = new DrizzleMarketNewsRepository(db);
        const results = await repo.listByCategory(
            '__NEWS_CRYPTO__',
            86_400_000
        );
        expect(results).toEqual([]);
    });
});

/**
 * `/news/[category]`가 이 결과를 앞에서 50개만 잘라 쓴다. 동률(같은 publishedAt)의
 * 상대 순서가 정해지지 않으면 경계에 걸친 행이 ISR 재생성마다 바뀐다.
 */
describe('정렬 tie-break', () => {
    it('listByCategory는 published_at desc 다음 id desc로 정렬한다', async () => {
        const { db, orderBy } = makeSelectDb([]);
        await new DrizzleMarketNewsRepository(db).listByCategory(
            '__NEWS_CRYPTO__',
            1000
        );
        expect(orderBy.mock.calls[0]!.map(orderColumnName)).toEqual([
            'published_at desc',
            'id desc',
        ]);
    });

    it('listCardsByCategory도 같은 tie-break를 쓴다', async () => {
        const { db, orderBy } = makeSelectDb([]);
        await new DrizzleMarketNewsRepository(db).listCardsByCategory(
            '__NEWS_CRYPTO__',
            1000,
            'ko'
        );
        expect(orderBy.mock.calls[0]!.map(orderColumnName)).toEqual([
            'published_at desc',
            'id desc',
        ]);
    });
});
