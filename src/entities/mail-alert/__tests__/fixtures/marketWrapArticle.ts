import {
    FIXTURE_NARRATIVE,
    FIXTURE_SOURCES,
    buildUsCloseSnapshot,
} from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import {
    toArticleRecord,
    type MarketArticleDbRow,
} from '@/entities/market-article/lib/mapArticleRow';
import type {
    CalendarRow,
    MarketArticleRecord,
    UsCloseSnapshot,
    UsCloseSnapshotV1,
} from '@/entities/market-article/model';

/**
 * 마감 글 픽스처. 저장소가 돌려주는 모양 그대로다 — DB 행(타임스탬프는 `Date`, jsonb는 JSON 왕복을 거친 값)을
 * 시장 글 entity의 실제 매핑(`toArticleRecord`)에 통과시킨다. 손으로 만든 레코드는 매핑이 하는 일(파싱, ISO 변환)을
 * 건너뛴다.
 */
const roundTrip = (value: unknown): unknown =>
    JSON.parse(JSON.stringify(value));

/** 2026-12-10(목) ET 08:30 = 13:30Z = 22:30 KST 발표. */
export function nextSessionCalendarRow(
    overrides: Partial<CalendarRow> = {}
): CalendarRow {
    return {
        date: '2026-12-10T13:30:00.000Z',
        event: 'Initial Jobless Claims',
        nameKo: '신규 실업수당 청구 건수',
        impact: 'Medium',
        actual: null,
        estimate: 224,
        previous: 220,
        unit: 'K',
        interpretationKo: null,
        ...overrides,
    };
}

export function marketWrapDbRow(
    overrides: Partial<MarketArticleDbRow> = {},
    snapshot: UsCloseSnapshot = buildUsCloseSnapshot()
): MarketArticleDbRow {
    return {
        id: '7d9f3c52-3b8f-4a4e-8c0e-2f6a1b9d4e10',
        kind: 'close',
        market: 'us',
        slug: snapshot.sessionDate,
        sessionDate: snapshot.sessionDate,
        locale: 'ko',
        title: '12월 9일 미국 증시 마감: S&P 500 보합, 나스닥 0.16% 상승',
        summary: FIXTURE_NARRATIVE.summary,
        narrative: roundTrip(FIXTURE_NARRATIVE),
        data: roundTrip(snapshot),
        sources: roundTrip(FIXTURE_SOURCES),
        status: 'published',
        verification: roundTrip({
            attempts: [{ check: { ok: true, problems: [] }, review: null }],
            seo: { indexable: true, reasons: [], similarity: 0.18 },
            alerted: false,
        }),
        model: 'deepseek-v4.1-pro',
        promptVersion: 'market-wrap-1',
        indexable: true,
        attempts: 1,
        publishedAt: new Date('2026-12-09T21:41:07.123Z'),
        createdAt: new Date('2026-12-09T21:40:00.000Z'),
        updatedAt: new Date('2026-12-09T21:41:07.500Z'),
        ...overrides,
    };
}

/** 발행된 글(서술 있음). */
export function publishedArticle(
    overrides: Partial<MarketArticleDbRow> = {},
    snapshot?: UsCloseSnapshot
): MarketArticleRecord {
    return toArticleRecord(marketWrapDbRow(overrides, snapshot));
}

/** 표만 있는 글(`data_only`): 서술·요약·발행 시각이 없다. */
export function dataOnlyArticle(
    snapshot?: UsCloseSnapshot
): MarketArticleRecord {
    return toArticleRecord(
        marketWrapDbRow(
            {
                status: 'data_only',
                summary: null,
                narrative: null,
                indexable: false,
                publishedAt: null,
            },
            snapshot
        )
    );
}

/** 다음 거래일 일정이 있는 스냅샷. */
export function snapshotWithSchedule(
    economic: CalendarRow[]
): UsCloseSnapshotV1 {
    const base = buildUsCloseSnapshot();
    return {
        ...base,
        nextSession: { ...base.nextSession, economic },
    };
}
