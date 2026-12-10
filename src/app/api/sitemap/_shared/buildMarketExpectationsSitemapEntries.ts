import { MARKET_EXPECTATIONS_PATH } from '@/entities/market-expectations/lib/expectationsPath';
import { staticSitemapEntry } from '@/entities/sitemap-entry/lib/staticSitemapEntry';
import type { SitemapEntry } from '@/entities/sitemap-entry/model';

/**
 * 시장 기대(`/market/expectations`)의 sitemap 엔트리. `lastModified`는 화면 값의 가장 늦은 `asOf`다(요청 시각이 아니다).
 * 페이지가 색인 대상일 때만(= 호출부가 날짜를 줄 때만) 한 줄이다 — noindex 화면을 sitemap이 권하면 안 된다. 값이
 * 한 시간마다 새로 받아지는 화면이라 `hourly`다.
 */
export function buildMarketExpectationsEntries(
    lastModified: Date | undefined
): SitemapEntry[] {
    return lastModified === undefined
        ? []
        : [
              staticSitemapEntry(
                  MARKET_EXPECTATIONS_PATH,
                  lastModified,
                  'hourly',
                  0.7
              ),
          ];
}
