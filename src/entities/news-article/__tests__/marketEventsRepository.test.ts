import { describe, expect, it, vi } from 'vitest';
import { createSqlCaptureDb } from '@/__tests__/utils/drizzleSqlCapture';
import {
    findMarketEventsForPrompt,
    findPromptMarketEvents,
} from '@/entities/news-article/marketEventsRepository';
import type { SiglensDatabase } from '@/shared/db/types';

interface Row {
    publishedAt: Date;
    category: unknown;
    sentiment: unknown;
    impact: unknown;
    headline: string;
    analyzedAt: Date | null;
}

/**
 * `select().from().where().orderBy()` 체인을 흉내내는 최소 스텁.
 * `orderBy`가 최종 결과를 돌려주는 지점이라 거기서 행을 낸다.
 */
function makeDb(rows: Row[] | { reject: Error }): {
    db: SiglensDatabase;
    select: ReturnType<typeof vi.fn>;
    where: ReturnType<typeof vi.fn>;
} {
    const orderBy = vi.fn(() =>
        'reject' in rows ? Promise.reject(rows.reject) : Promise.resolve(rows)
    );
    const where = vi.fn(() => ({ orderBy }));
    const from = vi.fn(() => ({ where }));
    const select = vi.fn(() => ({ from }));

    return { db: { select } as unknown as SiglensDatabase, select, where };
}

const AT = new Date('2026-09-04T14:30:00Z');
const INPUT = {
    symbol: 'NVDA',
    from: new Date('2026-09-04T13:30:00Z'),
    to: new Date('2026-09-04T20:00:00Z'),
};

function row(overrides: Partial<Row> = {}): Row {
    return {
        publishedAt: AT,
        category: 'earnings',
        sentiment: 'bullish',
        impact: 'high',
        headline: ' Nvidia beats estimates ',
        analyzedAt: null,
        ...overrides,
    };
}

describe('findMarketEventsForPrompt', () => {
    it('행을 core의 MarketEvent 모양으로 투영한다', async () => {
        const { db } = makeDb([row()]);

        const events = await findMarketEventsForPrompt(db, INPUT);

        expect(events).toEqual([
            {
                publishedAt: AT,
                category: 'earnings',
                sentiment: 'bullish',
                impact: 'high',
                headline: 'Nvidia beats estimates',
            },
        ]);
    });

    it('제목이 공백뿐이면 headline을 싣지 않는다', async () => {
        const { db } = makeDb([row({ headline: '  ' })]);

        const [event] = await findMarketEventsForPrompt(db, INPUT);

        expect(event).not.toHaveProperty('headline');
    });

    it('본문과 요약 컬럼을 읽지 않는다 — 분류와 원제목만 select 한다', async () => {
        // `SELECT *` 였다면 body_en / summary_ko 가 딸려 와 요청마다 수십 KB를
        // 낭비한다. 프롬프트에 실리는 것은 분류와 원제목 한 줄이다.
        const { db, select } = makeDb([row()]);

        await findMarketEventsForPrompt(db, INPUT);

        const projection = select.mock.calls[0]?.[0] as Record<string, unknown>;
        expect(Object.keys(projection).toSorted()).toEqual([
            'analyzedAt',
            'category',
            'headline',
            'impact',
            'publishedAt',
            'sentiment',
        ]);
    });

    it('영향도와 발행 구간으로만 거르고 최신순으로 읽는다', async () => {
        const { db, captured } = createSqlCaptureDb([]);

        await findMarketEventsForPrompt(db, INPUT);

        expect(captured).toEqual([
            {
                sql: 'select "published_at", "category", "sentiment", "price_impact", "title_en", "analyzed_at" from "news" where ("news"."symbol" = $1 and "news"."published_at" >= $2 and "news"."published_at" <= $3 and "news"."price_impact" in ($4, $5)) order by "news"."published_at" desc',
                params: [
                    'NVDA',
                    INPUT.from.toISOString(),
                    INPUT.to.toISOString(),
                    'high',
                    'medium',
                ],
            },
        ]);
    });

    it('core 유니온에 없는 분류값을 가진 행은 버린다', async () => {
        // 몇 달 전 파이프라인이 쓴 값이 캐스트만으로 통과하면 프롬프트에
        // 사실처럼 주입된다.
        const { db } = makeDb([
            row({ category: 'sideways' }),
            row({ sentiment: 'very-bullish' }),
            row({ impact: 'extreme' }),
            row(),
        ]);

        const events = await findMarketEventsForPrompt(db, INPUT);

        expect(events).toHaveLength(1);
        expect(events[0].category).toBe('earnings');
    });

    it('null 분류값을 가진 행도 버린다', async () => {
        const { db } = makeDb([
            row({ category: null }),
            row({ sentiment: null }),
            row({ impact: null }),
        ]);

        expect(await findMarketEventsForPrompt(db, INPUT)).toEqual([]);
    });

    it('조회가 실패해도 던지지 않고 빈 배열을 돌려준다', async () => {
        // 뉴스를 못 읽는다고 분석이 실패하면 안 된다. 이벤트가 없으면 core가
        // 섹션을 생략하고 캐시 키도 이 기능 도입 전과 같아진다.
        const { db } = makeDb({ reject: new Error('db down') });
        const consoleError = vi
            .spyOn(console, 'error')
            .mockImplementation(() => {});

        await expect(findMarketEventsForPrompt(db, INPUT)).resolves.toEqual([]);
        expect(consoleError).toHaveBeenCalledWith(
            '[marketEventsRepository] read failed:',
            expect.any(Error)
        );

        consoleError.mockRestore();
    });
});

describe('findPromptMarketEvents', () => {
    const FROM = new Date('2026-07-01T00:00:00Z');
    const TO = new Date('2026-09-04T20:30:00Z');
    const NOW = new Date('2026-09-06T15:00:00Z');
    const KEYED_INPUT = {
        symbol: 'NVDA',
        from: FROM,
        to: TO,
        classifiedBy: TO,
    };
    const after = new Date(TO.getTime() + 1);
    const before = new Date(TO.getTime() - 1);
    /** 두 컷의 양쪽에 놓인 행. DB가 주는 순서(발행 최신순)다. */
    const ROWS = [
        row({
            publishedAt: new Date('2026-09-06T14:00:00Z'),
            analyzedAt: new Date('2026-09-06T14:05:00Z'),
            headline: 'weekend',
        }),
        row({ publishedAt: after, analyzedAt: null, headline: 'just after' }),
        row({ publishedAt: TO, analyzedAt: TO, headline: 'at both cuts' }),
        row({
            publishedAt: before,
            analyzedAt: after,
            headline: 'late classified',
        }),
        row({
            publishedAt: before,
            analyzedAt: null,
            headline: 'no classified time',
        }),
        row({ publishedAt: before, category: 'sideways', headline: 'bad row' }),
        row({ publishedAt: FROM, analyzedAt: before, headline: 'oldest' }),
    ];
    const headlines = (
        events: readonly { headline?: string }[]
    ): (string | undefined)[] => events.map(event => event.headline);

    it('키 묶음은 발행과 분류를 창 시작에서 자른 조회 결과와 행·순서가 같다', async () => {
        // SQL `published_at <= to and (analyzed_at is null or analyzed_at <= classifiedBy)`를 그대로 옮긴 기준.
        const reference = ROWS.filter(
            ({ publishedAt, analyzedAt }) =>
                publishedAt <= TO && (analyzedAt === null || analyzedAt <= TO)
        );
        const expected = await findMarketEventsForPrompt(
            makeDb(reference).db,
            KEYED_INPUT
        );

        const { marketEvents } = await findPromptMarketEvents(
            makeDb(ROWS).db,
            KEYED_INPUT,
            NOW
        );

        expect(marketEvents).toEqual(expected);
        expect(headlines(marketEvents)).toEqual([
            'at both cuts',
            'no classified time',
            'oldest',
        ]);
    });

    it('나머지는 전부 최신 묶음이다 — 창 뒤 발행(주말 포함)과 창 뒤 분류', async () => {
        const { freshMarketEvents } = await findPromptMarketEvents(
            makeDb(ROWS).db,
            KEYED_INPUT,
            NOW
        );

        expect(headlines(freshMarketEvents)).toEqual([
            'weekend',
            'just after',
            'late classified',
        ]);
    });

    it('조회 하한부터 지금까지 한 번만 읽는다', async () => {
        const { db, captured } = createSqlCaptureDb([]);

        await findPromptMarketEvents(db, KEYED_INPUT, NOW);

        expect(captured).toHaveLength(1);
        expect(captured[0]?.params).toEqual([
            'NVDA',
            FROM.toISOString(),
            NOW.toISOString(),
            'high',
            'medium',
        ]);
    });

    it('조회가 실패하면 두 묶음 모두 비어 있다', async () => {
        const consoleError = vi
            .spyOn(console, 'error')
            .mockImplementation(() => {});

        await expect(
            findPromptMarketEvents(
                makeDb({ reject: new Error('db down') }).db,
                KEYED_INPUT,
                NOW
            )
        ).resolves.toEqual({ marketEvents: [], freshMarketEvents: [] });

        consoleError.mockRestore();
    });
});
