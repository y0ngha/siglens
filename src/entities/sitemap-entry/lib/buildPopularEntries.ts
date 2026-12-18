import { US_EQUITY_SESSION } from '@y0ngha/siglens-core';
import { KR_EQUITY_SESSION } from '@/shared/api/market/sessionSpecFor';
import { isKrEquitySymbol } from '@/shared/config/marketProfile/registry';
import { POPULAR_TICKERS } from '@/shared/config/popular-tickers';
import { MS_PER_HOUR } from '@/shared/config/time';
import { lastClosedSessionCloseUtc } from '@/shared/lib/marketSessionDate';
import { SITE_URL } from '@/shared/lib/seo';
import type { SitemapEntry } from '../model';
import { floorToHour } from './floorToHour';
// 게이트 정의(탭 목록·옵션 타입)는 `proseGate.ts`가 소유한다 — 크립토 빌더와
// `server.ts`도 거기서 직접 가져온다.
import {
    makeProseGate,
    makeSnapshotTimeLookup,
    type BuildPopularEntriesOptions,
} from './proseGate';
import { withSymbolAlternates } from './withSymbolAlternates';

/**
 * POPULAR_TICKERS의 색인 대상 sub-route(차트/뉴스/공포탐욕)에 대한 sitemap 엔트리를
 * 반환한다.
 *
 * **종목당 세 탭이 기본이다** (2026-10-01 SEO 감사). 펀더멘털(2026-11-07)·재무제표(2026-12-18)는 데이터 판정
 * 스탬프가 `true`인 종목만 더한다(아래 엔트리 주석). 그 밖의 종합·옵션·의회거래 탭은 페이지가 항상 noindex다
 * (`ALWAYS_NOINDEX_TAB_ROBOTS`) — 프리웜이 그 탭의 산문을 더는 굽지 않고, 종목당 산문
 * 페이지 5~7개가 "AI 생성 프로그래매틱 금융 사이트" 판정의 분모였다. 내위치 탭도 항상
 * noindex다(2026-09-11). noindex URL을 sitemap에 실으면 크롤 예산만 태우고 GSC 오류가
 * 된다. 탭을 다시 열 때는 페이지의 noindex를 걷어내고 여기에 엔트리를 되돌린다.
 *
 * 뉴스는 **렌더 가능한 스냅샷 산문이 있는 종목만** 싣는다({@link BuildPopularEntriesOptions}) —
 * 산문이 없으면 페이지가 noindex(`no-prose`)다(대상 탭은 `lib/proseGate.ts`의
 * `PROSE_GATED_SITEMAP_TABS`). 차트·공포탐욕 탭은 스냅샷 산문이 없는 탭이라 게이트 대상이 아니다(차트는 2026-12-17 technical
 * 프리웜 중단 뒤로 가격 사실 요약으로 색인 — 큐레이션 종목이면 항상 싣는다).
 *
 * 차트 탭(`/{ticker}`)의 `lastmod`는 직전 마감 세션의 마감 순간이다. 기반값은 `lastClosedSessionCloseUtc` — **마지막으로 마감된 정규
 * 세션의 마감 순간**이다. 국내 상장 종목은 KRX 세션(15:30 KST), 나머지는 NYSE 세션(16:00 ET,
 * 반장은 13:00)으로 각각 계산한다. 한 벌만 쓰면 한국 종목 lastmod가 미국 마감 시각으로
 * 나가고, NYSE 휴장일(KRX는 개장)에는 하루 전으로 되감겨 실제보다 오래된 신호를 준다.
 * 공유 헬퍼는 주말 되감기와 DST를 모두 처리하고, bars EOD 캐시 키가 쓰는 것과 같은
 * "마지막 마감 세션" 정의를 공유한다. 공포탐욕 탭도 같은 일봉으로 계산되므로 같은
 * 값을 쓴다(그 탭은 스냅샷 산문이 없어 세션 마감 그대로다).
 *
 * 예전(2026-10-04 2차 정직화)에는 차트 탭 lastmod가 technical 스냅샷의 `generatedAt`과
 * 겨뤘다. 2026-12-17에 technical 프리웜을 멈추면서 그 산문이 사라져 세션 마감만 남았다.
 *
 * `/{ticker}/news`는 **그 종목 뉴스 스냅샷의 `generatedAt`**이다. 예전에는 `now − 1h`
 * (정시 내림)였는데, 실측(2026-10-04, 주말) 365개 전부가 같은 값이었고 페이지에 실제로
 * 렌더되는 뉴스 스냅샷은 중앙값 32시간 전에 구워진 것이었다 — 거짓 신선도 신호다.
 * 스냅샷 시각을 못 읽었을 때(로더 실패 = 맵 없음)만 예전 폴백(`now`를 정시로 내림한
 * 1시간 전, `floorToHour`)을 쓴다 — 그렇지 않으면 매 호출마다 값이 달라져
 * `maxLastModified`의 index lastmod가 끝없이 "방금 바뀜"이 된다.
 */
export function buildPopularEntries(
    now: Date,
    options: BuildPopularEntriesOptions = {}
): SitemapEntry[] {
    const hasProse = makeProseGate(options);
    const snapshotTimeOf = makeSnapshotTimeLookup(options);
    const usClose = lastClosedSessionCloseUtc(US_EQUITY_SESSION, now);
    const krClose = lastClosedSessionCloseUtc(KR_EQUITY_SESSION, now);
    const oneHourAgo = floorToHour(new Date(now.getTime() - MS_PER_HOUR));

    return withSymbolAlternates(
        POPULAR_TICKERS.flatMap((ticker): SitemapEntry[] => {
            const todayClose = isKrEquitySymbol(ticker) ? krClose : usClose;
            return [
                // 차트 탭은 산문 게이트 대상이 아니다 — 가격 사실 요약으로 색인한다(2026-12-17).
                // 스냅샷 산문이 없으므로 lastmod는 세션 마감이 사실이다.
                {
                    url: `${SITE_URL}/${ticker}`,
                    lastModified: todayClose,
                    changeFrequency: 'daily',
                    priority: 0.8,
                },
                ...(hasProse(ticker, 'news')
                    ? [
                          {
                              url: `${SITE_URL}/${ticker}/news`,
                              lastModified:
                                  snapshotTimeOf(ticker, 'news') ?? oneHourAgo,
                              // ternary 안의 inline array literal은 outer flatMap의
                              // SitemapEntry[] annotation이 닿지 않아 'hourly'가 string
                              // 으로 widening된다 — `as const`로 좁힌다.
                              changeFrequency: 'hourly' as const,
                              priority: 0.78,
                          },
                      ]
                    : []),
                // 공포탐욕 탭은 2026-10-01부터 색인한다(`[symbol]/fear-greed/page.tsx`
                // generateMetadata 주석). 페이지는 **점수를 낼 수 있을 때만** index다
                // (`hasFearGreedScore` — 2026-10-04부터 봉 유무가 아니라 점수 표본 기준).
                //
                // ⚠️ 알려진 예외: 이 빌더는 봉을 읽지 않으므로(종목 수 × 봉 조회) 점수
                // 표본이 모자란 종목도 여기 실린다. 2026-10-04 기준 `TOSCF`·`SLROF` 두
                // 종목이 그 상태라 sitemap에 noindex URL 2개가 있다. 표본이 쌓이면
                // 스스로 풀리므로 회귀로 보고 고치지 말 것 — 늘어나면 그때 빌더 입력에
                // 점수 가능 여부를 싣는다(2026-10-04 설계).
                {
                    url: `${SITE_URL}/${ticker}/fear-greed`,
                    lastModified: todayClose,
                    changeFrequency: 'daily',
                    priority: 0.75,
                },
                // 펀더멘털 탭은 사실 블록이 3개 이상일 때만 index다(2026-11-07,
                // `[symbol]/fundamental/page.tsx` generateMetadata). 빌더는 사실 입력을 읽지 않고,
                // 페이지가 렌더 때 남긴 판정(`fundamentalIndexable`)이 `true`인 종목만 싣는다.
                // lastmod는 세션 마감 — 사실 중 다음 실적 D-n이 매일 바뀐다.
                ...(options.fundamentalIndexable?.get(ticker) === true
                    ? [
                          {
                              url: `${SITE_URL}/${ticker}/fundamental`,
                              lastModified: todayClose,
                              changeFrequency: 'daily' as const,
                              priority: 0.7,
                          },
                      ]
                    : []),
                // 재무제표 탭은 실제 재무제표가 그려질 때만 index다(2026-12-18,
                // `[symbol]/financials/page.tsx` generateMetadata). 펀더멘털과 같이 크론이 남긴
                // 판정(`financialsIndexable`)이 `true`인 종목만 싣는다. lastmod는 생략한다 — 빌더가
                // 공시 시각을 모르고, 세션 마감을 쓰면 분기에 한 번 바뀌는 표에 매일 "바뀜"을 주장한다.
                ...(options.financialsIndexable?.get(ticker) === true
                    ? [
                          {
                              url: `${SITE_URL}/${ticker}/financials`,
                              changeFrequency: 'monthly' as const,
                              priority: 0.65,
                          },
                      ]
                    : []),
            ];
        })
    );
}
