import {
    FIXTURE_NARRATIVE,
    FIXTURE_SOURCES,
    buildUsCloseSnapshot,
} from '@/entities/market-article/__tests__/fixtures/usCloseSnapshot';
import type { marketArticles } from '@/shared/db/schema';

/**
 * `/market/daily/us/[date]` 크롤러 e2e(`market-daily.spec.ts`)가 읽는 발행된 장 마감 글 한 건.
 *
 * 날짜는 고정이다(픽스처의 세션 날짜). 글 페이지는 날짜 창에 묶이지 않고(사이트맵의 60일 창은 이 스펙이 보지 않는다)
 * 과거 날짜가 늘 열려서, 실행 날짜에 맞춰 옮길 필요가 없다. 행은 운영의 발행 경로(`publishMarketArticle`)가 쓰는 것과
 * 같은 모양이라 `indexable`이 참이고 검증 기록에 SEO 점검 통과가 남는다. 실제 저장 형태가 읽기 경로(`toArticleRecord`)를
 * 통과하는지는 `src/__tests__/marketDailyE2eSeed.test.ts`가 본다.
 */
export const MARKET_DAILY_E2E_SESSION_DATE = '2026-12-09';

export const MARKET_DAILY_E2E_TITLE =
    '12월 9일 미국 증시 마감: S&P 500 보합, 나스닥 0.16% 상승';

export const MARKET_DAILY_E2E_NARRATIVE = FIXTURE_NARRATIVE;

export function buildMarketDailySeedRow(): typeof marketArticles.$inferInsert {
    return {
        kind: 'close',
        market: 'us',
        slug: MARKET_DAILY_E2E_SESSION_DATE,
        sessionDate: MARKET_DAILY_E2E_SESSION_DATE,
        locale: 'ko',
        title: MARKET_DAILY_E2E_TITLE,
        summary: FIXTURE_NARRATIVE.summary,
        narrative: FIXTURE_NARRATIVE,
        data: buildUsCloseSnapshot({
            sessionDate: MARKET_DAILY_E2E_SESSION_DATE,
        }),
        sources: FIXTURE_SOURCES,
        status: 'published',
        verification: {
            attempts: [{ check: { ok: true, problems: [] }, review: null }],
            seo: { indexable: true, reasons: [], similarity: null },
        },
        model: 'e2e-fixture',
        promptVersion: 'e2e-fixture',
        indexable: true,
        attempts: 1,
        publishedAt: new Date('2026-12-09T21:41:07.123Z'),
    };
}
