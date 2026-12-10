import {
    FIXTURE_NARRATIVE,
    FIXTURE_SOURCES,
    buildUsCloseSnapshot,
} from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import {
    FIXTURE_PREOPEN_NARRATIVE,
    FIXTURE_PREOPEN_SOURCES,
    buildUsPreopenSnapshot,
} from '@/entities/market-article/__tests__/fixtures/usPreopenSnapshot';
import {
    toArticleListItem,
    toArticleRecord,
    toPreopenArticleRecord,
    type MarketArticleDbRow,
} from '@/entities/market-article/lib/mapArticleRow';
import type {
    MarketArticleListItem,
    MarketArticleRecord,
    PreopenArticleRecord,
    UsCloseSnapshot,
    UsPreopenSnapshot,
} from '@/entities/market-article/model';

/**
 * 시장 글 테스트 픽스처. **손으로 만든 `MarketArticleRecord`가 아니라 DB 행 모양에서 시작해 엔티티의 매핑
 * (`toArticleRecord`·`toArticleListItem`)을 통과시킨다** — 저장소가 읽는 그대로의 타입(타임스탬프는 ISO 문자열, jsonb는
 * JSON 왕복을 거친 값)이라, 매핑을 건너뛴 객체로는 안 보이는 모양 차이(널 가능 필드, 반올림 전 실수)를 화면 테스트가 본다.
 * 시세 숫자는 `usCloseSnapshot` 픽스처의 운영 형태(반올림 전 부동소수)를 그대로 쓴다.
 */

/** jsonb가 저장·조회를 거친 것처럼 JSON을 왕복시킨다. */
const roundTrip = (value: unknown): unknown =>
    JSON.parse(JSON.stringify(value));

export const ARTICLE_TITLE =
    '12월 9일 미국 증시 마감: S&P 500 보합, 나스닥 0.16% 상승';

export function articleDbRow(
    overrides: Partial<MarketArticleDbRow> = {},
    snapshot: UsCloseSnapshot = buildUsCloseSnapshot()
): MarketArticleDbRow {
    return {
        id: '7d9f3c52-3b8f-4a4e-8c0e-2f6a1b9d4e10',
        kind: 'close',
        market: 'us',
        slug: '2026-12-09',
        sessionDate: '2026-12-09',
        locale: 'ko',
        title: ARTICLE_TITLE,
        summary: FIXTURE_NARRATIVE.summary,
        narrative: roundTrip(FIXTURE_NARRATIVE),
        data: roundTrip(snapshot),
        sources: roundTrip(FIXTURE_SOURCES),
        status: 'published',
        verification: roundTrip({
            attempts: [{ check: { ok: true, problems: [] }, review: null }],
            seo: { indexable: true, reasons: [], similarity: 0.18 },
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

export function marketArticleRecord(
    overrides: Partial<MarketArticleDbRow> = {},
    snapshot?: UsCloseSnapshot
): MarketArticleRecord {
    return toArticleRecord(articleDbRow(overrides, snapshot));
}

/** 표만 있는 글(`data_only`): 서술·요약·발행 시각이 없고 색인 대상이 아니다. */
export function dataOnlyArticleRecord(
    overrides: Partial<MarketArticleDbRow> = {}
): MarketArticleRecord {
    return marketArticleRecord({
        status: 'data_only',
        narrative: null,
        summary: null,
        model: null,
        promptVersion: null,
        indexable: false,
        publishedAt: null,
        ...overrides,
    });
}

export function marketArticleListItem(
    overrides: Partial<MarketArticleDbRow> = {}
): MarketArticleListItem {
    return toArticleListItem(articleDbRow(overrides));
}

export const PREOPEN_ARTICLE_TITLE =
    '12월 10일 미국 증시 개장 전: S&P 500 선물 0.30% 상승';

/** 장 시작 전 글의 DB 행. 같은 날짜의 마감 글과 `slug`가 같고 `kind`만 다르다. */
export function preopenArticleDbRow(
    overrides: Partial<MarketArticleDbRow> = {},
    snapshot: UsPreopenSnapshot = buildUsPreopenSnapshot()
): MarketArticleDbRow {
    return articleDbRow(
        {
            id: '0b1d7c52-3b8f-4a4e-8c0e-2f6a1b9d4e11',
            kind: 'preopen',
            slug: '2026-12-10',
            sessionDate: '2026-12-10',
            title: PREOPEN_ARTICLE_TITLE,
            summary: FIXTURE_PREOPEN_NARRATIVE.summary,
            narrative: roundTrip(FIXTURE_PREOPEN_NARRATIVE),
            data: roundTrip(snapshot),
            sources: roundTrip(FIXTURE_PREOPEN_SOURCES),
            publishedAt: new Date('2026-12-10T13:21:07.123Z'),
            createdAt: new Date('2026-12-10T13:20:00.000Z'),
            updatedAt: new Date('2026-12-10T13:21:07.500Z'),
            ...overrides,
        },
        buildUsCloseSnapshot()
    );
}

export function preopenArticleRecord(
    overrides: Partial<MarketArticleDbRow> = {},
    snapshot?: UsPreopenSnapshot
): PreopenArticleRecord {
    return toPreopenArticleRecord(preopenArticleDbRow(overrides, snapshot));
}

/** 표만 있는 장 시작 전 글(`data_only`): 서술이 없고 색인 대상이 아니다. */
export function dataOnlyPreopenRecord(
    overrides: Partial<MarketArticleDbRow> = {}
): PreopenArticleRecord {
    return preopenArticleRecord({
        status: 'data_only',
        narrative: null,
        summary: null,
        model: null,
        promptVersion: null,
        indexable: false,
        publishedAt: null,
        ...overrides,
    });
}
