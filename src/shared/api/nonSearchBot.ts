import { isBot } from '@/shared/api/isBot';
import { claimedCrawler } from '@/shared/api/verifiedCrawler';

/**
 * 검색엔진이 아닌 봇의 요청인가 — 새 LLM 생성을 일으키지 않게 할 대상이다.
 *
 * 봇 UA(`isBot`)이면서 검색 크롤러(Googlebot·Google-InspectionTool·Bingbot·Yeti·Daumoa,
 * `VERIFIABLE_CRAWLERS`)를 **주장하지 않는** 요청이다. 메타 AI 색인 봇(meta-webindexer)·Applebot·
 * Baiduspider·AI 검색·인용 크롤러, 그리고 curl 같은 스크립트 클라이언트가 여기에 든다.
 * `AdsBot-Google`·`Mediapartners-Google`·`GoogleOther` 같은 검색 색인이 아닌 Google 계열 UA도
 * 의도적으로 여기에 든다 — 색인에 쓰이지 않으니 새 생성을 일으킬 이유가 없다.
 *
 * 검색 크롤러를 주장하는 UA는 DNS 검증 결과와 무관하게 여기서 빠진다(종전대로 생성한다). 검증은
 * 요청당 최대 500ms가 걸리고 장애 때 미검증으로 떨어지는데, 진짜 Googlebot이 그 순간 생성을 못 받으면
 * 색인되는 DOM에 대기 화면이 남는다. 위조 UA는 각 경로의 생성 한도가 막는다 — 이 함수가 새로 여는
 * 경로는 없다.
 *
 * 왜 필요한가(2026-12 운영 점검): 큐레이션 종목 페이지는 첫 렌더에서 분석 캐시가 비어 있으면
 * 브라우저가 생성을 요청한다(`useAiAutoRunAllowed`). JS를 렌더하는 봇도 똑같이 생성을 일으켰고,
 * 12월 9일 분석 스트림 호출의 약 3분의 2가 meta-webindexer, 사람은 30건 남짓이었다. 이 봇들이
 * 색인하는 본문은 서버 HTML의 SEO 스냅샷과 DB·캐시에 이미 있는 결과라 새 생성이 없어도 같다.
 *
 * 호출부:
 * - `src/app/api/analysis/stream/_lib/nonSearchBotCacheOnly.ts` — 분석 스트림을 캐시 전용으로 바꾼다
 * - `src/entities/news-article/actions/ensureNewsCardsAnalyzedAction.ts` — 뉴스 카드 LLM 분석을 건너뛴다
 */
export function isNonSearchBotRequest(headers: Headers): boolean {
    if (!isBot(headers)) return false;
    return claimedCrawler(headers.get('user-agent')) === null;
}
